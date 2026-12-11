// T-36 · Inicio del administrador (mockup 046): lo que pide atención hoy. Indicadores, visitas de
// hoy, pagos pendientes (corre el plazo de 7 días) y solicitudes nuevas.
import { Router } from 'express';
import { pool } from '../../config/db.js';
import { pagosPendientes } from '../../services/cobros.js';
import { aRecuperar, porVencer, ultimasGestiones } from './seguimiento.js';

const router = Router();

router.get('/', async (req, res) => {
  const [indicadores, hoy, solicitudes, pendientes] = await Promise.all([
    pool.query(
      `SELECT (SELECT count(*) FROM suscripciones WHERE estado = 'vigente')::int AS vigentes,
              (SELECT coalesce(sum(monto_pactado / fn_meses_periodo(frecuencia_pago)), 0) FROM suscripciones WHERE estado = 'vigente')::int AS ingreso_mensual,
              (SELECT coalesce(sum(monto), 0) FROM pagos WHERE estado = 'pagado'
                 AND fecha_pago >= (date_trunc('month', fn_hoy())::timestamp AT TIME ZONE 'America/Santiago')
                 AND fecha_pago < ((date_trunc('month', fn_hoy()) + interval '1 month')::timestamp AT TIME ZONE 'America/Santiago'))::int AS cobrado_mes,
              (SELECT count(*) FROM v_instalaciones_sin_suscripcion)::int AS sin_plan,
              (SELECT count(*) FROM mantenciones WHERE estado = 'programada' AND fecha_programada BETWEEN fn_hoy() AND fn_hoy() + 6)::int AS semana,
              (SELECT count(*) FROM mantenciones WHERE estado = 'programada' AND fecha_programada BETWEEN fn_hoy() AND fn_hoy() + 6 AND tecnico_id IS NULL)::int AS semana_sin_tecnico,
              (SELECT count(*) FROM mantenciones WHERE estado = 'programada' AND fecha_programada < fn_hoy())::int AS atrasadas,
              (SELECT count(*) FROM solicitudes WHERE estado = 'nueva')::int AS solicitudes_nuevas,
              (SELECT count(*) FROM solicitudes s WHERE s.estado IN ('nueva', 'en_proceso') AND s.tipo = 'emergencia'
                 AND NOT EXISTS (SELECT 1 FROM mantenciones m WHERE m.solicitud_id = s.id AND m.estado <> 'cancelada'))::int AS emergencias,
              (SELECT count(*) FROM pagos WHERE estado = 'pendiente')::int AS por_validar`),
    pool.query(
      `SELECT m.id, m.tipo, m.hora_inicio, coalesce(i.nombre, i.codigo) AS instalacion, c.nombre AS cliente, t.nombre AS tecnico
       FROM mantenciones m JOIN instalaciones i ON i.id = m.instalacion_id JOIN clientes c ON c.id = i.cliente_id
       LEFT JOIN tecnicos t ON t.id = m.tecnico_id
       WHERE m.estado = 'programada' AND m.fecha_programada = fn_hoy() ORDER BY m.hora_inicio NULLS LAST`),
    pool.query(
      `SELECT s.id, s.tipo, s.created_at, c.nombre AS cliente, coalesce(i.nombre, i.codigo) AS instalacion
       FROM solicitudes s JOIN clientes c ON c.id = s.cliente_id LEFT JOIN instalaciones i ON i.id = s.instalacion_id
       WHERE s.estado = 'nueva' ORDER BY (s.tipo = 'emergencia') DESC, s.created_at LIMIT 5`),
    pagosPendientes(),
  ]);
  // Pago pendiente (regla única en services/cobros.js): dentro del plazo o atrasado, con todo lo que debe
  const pagos = pendientes
    .sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || a.quedan_dias - b.quedan_dias)
    .map((r) => ({ suscripcion_id: r.id, cliente_id: r.cliente_id, cliente: r.cliente, telefono: r.telefono, instalacion: r.instalacion,
      monto: r.deuda, meses: r.meses, atrasado: r.atrasado, quedan_dias: r.quedan_dias }));
  const por_cobrar = pagos.reduce((a, r) => a + r.monto, 0);
  const atrasados = pagos.filter((r) => r.atrasado).length;
  // Pasado el plazo sin pagar: el proceso diario de cobros las cierra por falta de pago
  const por_cerrar = pagos.filter((r) => r.atrasado);
  const { rows: [p] } = await pool.query('SELECT nombre FROM perfiles WHERE id = $1', [req.usuario.id]);

  // Para llamar hoy: a quién conviene escribir y por qué
  const [vencer, recuperar] = await Promise.all([porVencer(), aRecuperar()]);
  const llamar = [
    ...pagos.map((r) => ({ clave: `pago-${r.suscripcion_id}`, motivo: 'pago', cliente_id: r.cliente_id, cliente: r.cliente, telefono: r.telefono, instalacion: r.instalacion,
      suscripcion_id: r.suscripcion_id, dias: r.quedan_dias, atrasado: r.atrasado, monto: r.monto, meses: r.meses,
      detalle: r.atrasado ? `Pago atrasado · debe ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'}` : r.quedan_dias === 0 ? 'Pago pendiente · último día' : `Pago pendiente · quedan ${r.quedan_dias} ${r.quedan_dias === 1 ? 'día' : 'días'}` })),
    ...vencer.filter((v) => !v.renovada && v.dias_restantes <= 15).map((v) => ({ clave: `vence-${v.suscripcion_id}`, motivo: 'vence', cliente_id: v.cliente_id, cliente: v.cliente, telefono: v.telefono,
      instalacion: v.instalacion, suscripcion_id: v.suscripcion_id, dias: v.dias_restantes, detalle: v.dias_restantes <= 0 ? 'Su suscripción vence hoy' : `Su suscripción vence en ${v.dias_restantes} ${v.dias_restantes === 1 ? 'día' : 'días'}` })),
    ...recuperar.filter((r) => r.situacion !== 'nunca suscrita' && r.dias_sin_cobertura !== null && r.dias_sin_cobertura <= 7).map((r) => ({ clave: `cerrada-${r.instalacion_id}`, motivo: 'cerrada',
      cliente_id: r.cliente_id, cliente: r.cliente, telefono: r.telefono, instalacion: r.instalacion, suscripcion_id: null, dias: r.dias_sin_cobertura,
      detalle: r.ultimo_motivo_cierre === 'Falta de pago' ? 'Suscripción cerrada por falta de pago' : r.ultimo_motivo_cierre ? `No renovó · ${r.ultimo_motivo_cierre.toLowerCase()}` : 'No renovó su suscripción' })),
  ];
  const gestiones = await ultimasGestiones([...new Set(llamar.map((x) => x.cliente_id))]);
  const para_llamar = llamar.map((x) => ({ ...x, ultima_gestion: gestiones[x.cliente_id] ?? null }));

  // Detalle para "Para hacer hoy", próximas visitas y la tarjeta de ENINTI (totales y nota de los clientes)
  const VISITA = `m.id, m.tipo, m.fecha_programada, m.hora_inicio, coalesce(i.nombre, i.codigo) AS instalacion, c.nombre AS cliente, t.nombre AS tecnico
     FROM mantenciones m JOIN instalaciones i ON i.id = m.instalacion_id JOIN clientes c ON c.id = i.cliente_id
     LEFT JOIN tecnicos t ON t.id = m.tecnico_id`;
  const [emergencias, atrasadas, sinTecnico, proximas, empresa, notas] = await Promise.all([
    pool.query(
      `SELECT s.id, s.created_at, c.nombre AS cliente, coalesce(i.nombre, i.codigo) AS instalacion
       FROM solicitudes s JOIN clientes c ON c.id = s.cliente_id LEFT JOIN instalaciones i ON i.id = s.instalacion_id
       WHERE s.estado IN ('nueva', 'en_proceso') AND s.tipo = 'emergencia'
         AND NOT EXISTS (SELECT 1 FROM mantenciones m WHERE m.solicitud_id = s.id AND m.estado <> 'cancelada')
       ORDER BY s.created_at LIMIT 5`),
    pool.query(`SELECT ${VISITA} WHERE m.estado = 'programada' AND m.fecha_programada < fn_hoy() ORDER BY m.fecha_programada LIMIT 5`),
    pool.query(`SELECT ${VISITA} WHERE m.estado = 'programada' AND m.tecnico_id IS NULL AND m.fecha_programada BETWEEN fn_hoy() AND fn_hoy() + 6
                ORDER BY m.fecha_programada LIMIT 5`),
    pool.query(`SELECT ${VISITA} WHERE m.estado = 'programada' AND m.fecha_programada >= fn_hoy()
                ORDER BY m.fecha_programada, m.hora_inicio NULLS LAST LIMIT 6`),
    pool.query(
      `SELECT (SELECT count(*) FROM instalaciones WHERE activa)::int AS instalaciones,
              (SELECT count(*) FROM clientes WHERE activo)::int AS clientes`),
    pool.query(
      `SELECT round(avg(calificacion_cliente)::numeric, 1)::float AS promedio, count(*)::int AS total,
              count(*) FILTER (WHERE calificacion_cliente = 5)::int AS excelente,
              count(*) FILTER (WHERE calificacion_cliente = 4)::int AS bueno,
              count(*) FILTER (WHERE calificacion_cliente <= 3)::int AS regular
       FROM mantenciones WHERE calificacion_cliente IS NOT NULL`),
  ]);
  res.json({
    nombre: p?.nombre ?? '', ...indicadores.rows[0], pagos_pendientes: pagos, por_cobrar, atrasados, por_cerrar, para_llamar, hoy: hoy.rows, solicitudes: solicitudes.rows,
    emergencias_lista: emergencias.rows, atrasadas_lista: atrasadas.rows, sin_tecnico_lista: sinTecnico.rows, proximas: proximas.rows,
    empresa: { ...empresa.rows[0], notas: notas.rows[0] },
  });
});

export default router;
