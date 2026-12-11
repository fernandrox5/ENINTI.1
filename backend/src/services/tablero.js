// Tablero de reportes (pantalla Reportes y su Excel): los mismos números en los dos lugares.
//   Periodo: el mes en curso, el trimestre (3 meses) o 12 meses, siempre hasta hoy, comparado con el
//   periodo anterior del mismo largo.
//   Esperado: las cuotas que tocaba cobrar en el mes (misma regla del proceso de cobros: inicio + n meses,
//   antes del cierre o término y hasta hoy). Cobrado: el dinero recibido en el mes (fecha de pago), igual que
//   en Inicio y Pagos. Cuotas pagadas: de las cuotas del mes, cuánto quedó pagado (para la meta).
import { pool } from '../config/db.js';
import { PERIODOS, pagosPendientes } from './cobros.js';

export const MESES_PERIODO = { mes: 1, trimestre: 3, anio: 12 };
const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (m) => `${MES_LARGO[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export async function datosTablero(periodo = 'mes') {
  const n = MESES_PERIODO[periodo] ?? 1;
  const { rows: [f] } = await pool.query(
    `SELECT fn_hoy()::text AS hoy,
            (date_trunc('month', fn_hoy()) - make_interval(months => $1 - 1))::date::text AS desde,
            (date_trunc('month', fn_hoy()) - make_interval(months => 2 * $1 - 1))::date::text AS desde_anterior`, [n]);

  // 24 meses de historia (12 se muestran y el resto sirve para comparar 12 meses contra los 12 anteriores)
  const { rows: serie } = await pool.query(
    `WITH m AS (
       SELECT mes::date, least((mes + interval '1 month' - interval '1 day')::date, fn_hoy()) AS fin
       FROM generate_series(date_trunc('month', fn_hoy()) - interval '23 months', date_trunc('month', fn_hoy()), interval '1 month') mes
     ),
     cobro AS (
       SELECT date_trunc('month', g.inicio)::date AS mes, s.monto_pactado AS monto,
              EXISTS (SELECT 1 FROM pagos p WHERE p.suscripcion_id = s.id AND p.estado = 'pagado'
                        AND p.periodo = date_trunc('month', g.inicio)::date) AS pagado
       FROM suscripciones s CROSS JOIN LATERAL (${PERIODOS}) g
       WHERE g.inicio < coalesce(s.fecha_cierre, s.fecha_termino) AND g.inicio <= fn_hoy()
     ),
     vig AS (
       SELECT s.*, i.cliente_id FROM suscripciones s JOIN instalaciones i ON i.id = s.instalacion_id
       WHERE coalesce(s.fecha_cierre, s.fecha_termino) > s.fecha_inicio
     )
     SELECT to_char(m.mes, 'YYYY-MM') AS mes,
            (SELECT coalesce(sum(c.monto), 0) FROM cobro c WHERE c.mes = m.mes)::int AS esperado,
            (SELECT coalesce(sum(c.monto), 0) FROM cobro c WHERE c.mes = m.mes AND c.pagado)::int AS cuotas_pagadas,
            (SELECT coalesce(sum(p.monto), 0) FROM pagos p WHERE p.estado = 'pagado'
               AND p.fecha_pago >= (m.mes::timestamp AT TIME ZONE 'America/Santiago')
               AND p.fecha_pago < ((m.mes + interval '1 month')::timestamp AT TIME ZONE 'America/Santiago'))::int AS cobrado,
            (SELECT coalesce(sum(v.monto_pactado / fn_meses_periodo(v.frecuencia_pago)), 0) FROM vig v
               WHERE v.fecha_inicio <= m.fin AND coalesce(v.fecha_cierre, v.fecha_termino) > m.fin)::int AS ingreso_mensual,
            (SELECT count(DISTINCT v.cliente_id) FROM vig v WHERE v.fecha_inicio <= m.fin AND coalesce(v.fecha_cierre, v.fecha_termino) > m.fin)::int AS clientes,
            (SELECT count(*) FROM vig v WHERE v.fecha_inicio < m.mes AND coalesce(v.fecha_cierre, v.fecha_termino) >= m.mes)::int AS activos_inicio,
            (SELECT count(*) FROM suscripciones s WHERE s.estado = 'cerrada' AND date_trunc('month', s.fecha_cierre) = m.mes
               AND s.fecha_cierre > s.fecha_inicio AND s.fecha_cierre <= fn_hoy())::int AS bajas,
            (SELECT round(avg(x.calificacion_cliente), 2)::float FROM mantenciones x WHERE x.estado = 'realizada'
               AND x.calificacion_cliente IS NOT NULL AND date_trunc('month', x.fecha_realizada) = m.mes) AS nota,
            (SELECT count(*) FROM mantenciones x WHERE x.estado = 'realizada' AND x.calificacion_cliente IS NOT NULL
               AND date_trunc('month', x.fecha_realizada) = m.mes)::int AS opiniones
     FROM m ORDER BY m.mes`);

  const rango = serie.slice(-n);
  const previo = serie.slice(-2 * n, -n);
  const suma = (filas, k) => filas.reduce((a, r) => a + r[k], 0);
  const nota = (filas) => {
    const total = suma(filas, 'opiniones');
    return total ? Math.round((filas.reduce((a, r) => a + (r.nota ?? 0) * r.opiniones, 0) / total) * 10) / 10 : null;
  };
  const ultimo = rango[rango.length - 1];
  const ultimoPrevio = previo[previo.length - 1];
  const doce = serie.slice(-12);

  const [medios, tecnicos, vencen, manual, equipos, sinPlan, plan] = await Promise.all([
    pool.query(
      `SELECT medio_pago AS medio, count(*)::int AS n, coalesce(sum(monto), 0)::int AS monto FROM pagos
       WHERE estado = 'pagado' AND fecha_pago >= ($1::date::timestamp AT TIME ZONE 'America/Santiago')
       GROUP BY medio_pago ORDER BY n DESC, monto DESC`, [f.desde]),
    pool.query(
      `SELECT t.nombre, count(m.id)::int AS visitas,
              count(m.id) FILTER (WHERE m.fecha_programada IS NULL OR m.fecha_realizada <= m.fecha_programada)::int AS a_tiempo,
              round(avg(m.calificacion_cliente), 1)::float AS nota
       FROM tecnicos t JOIN mantenciones m ON m.tecnico_id = t.id AND m.estado = 'realizada' AND m.fecha_realizada >= $1
       GROUP BY t.id, t.nombre ORDER BY visitas DESC, t.nombre`, [f.desde]),
    pool.query(
      `SELECT v.cliente_nombre AS cliente, coalesce(v.instalacion_nombre, v.instalacion_codigo) AS instalacion, v.dias_restantes,
              (s.monto_pactado / fn_meses_periodo(s.frecuencia_pago))::int AS monto
       FROM v_por_vencer v JOIN suscripciones s ON s.id = v.suscripcion_id
       WHERE v.dias_restantes <= 30 AND NOT EXISTS (SELECT 1 FROM suscripciones x WHERE x.suscripcion_anterior_id = v.suscripcion_id)
       ORDER BY v.dias_restantes`),
    pool.query(
      `SELECT count(*)::int AS vigentes,
              count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM tarjetas t WHERE t.cliente_id = i.cliente_id AND t.estado = 'activa'))::int AS sin_tarjeta
       FROM suscripciones s JOIN instalaciones i ON i.id = s.instalacion_id WHERE s.estado = 'vigente'`),
    pool.query(
      `SELECT e.tipo, count(*)::int AS n FROM equipos e JOIN instalaciones i ON i.id = e.instalacion_id
       WHERE e.activo AND i.activa AND e.vida_util_anios IS NOT NULL AND e.fecha_instalacion IS NOT NULL
         AND (e.fecha_instalacion + make_interval(years => e.vida_util_anios))::date <= fn_hoy() + 180
       GROUP BY e.tipo ORDER BY n DESC`),
    pool.query('SELECT count(*)::int AS n FROM v_instalaciones_sin_suscripcion'),
    pool.query(
      `SELECT (monto_clp / fn_meses_periodo(frecuencia_pago))::int AS mensual FROM tipos_suscripcion
       WHERE activo ORDER BY monto_clp / fn_meses_periodo(frecuencia_pago) LIMIT 1`),
  ]);

  // Ingreso en riesgo: pagos pendientes (regla única: en plazo o atrasados, con todo lo que deben)
  // y planes que vencen en 30 días sin renovar
  const pendientes = await pagosPendientes();
  const riesgo = [
    ...pendientes.map((r) => ({ cliente: r.cliente, instalacion: r.instalacion, tipo: 'pago', monto: r.deuda,
      motivo: r.atrasado ? `Pago atrasado · debe ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'}` : `Pago pendiente · quedan ${r.quedan_dias} ${r.quedan_dias === 1 ? 'día' : 'días'}` })),
    ...vencen.rows.map((r) => ({ cliente: r.cliente, instalacion: r.instalacion, tipo: 'vence', monto: r.monto,
      motivo: r.dias_restantes <= 0 ? 'Vence hoy' : `Vence en ${r.dias_restantes} ${r.dias_restantes === 1 ? 'día' : 'días'}` })),
  ];

  const esperado = suma(rango, 'esperado');
  const cobrado = suma(rango, 'cobrado');
  return {
    periodo, hoy: f.hoy, desde: f.desde,
    nombre: n === 1 ? nombreMes(ultimo.mes) : `${nombreMes(rango[0].mes)} a ${nombreMes(ultimo.mes)}`,
    comparado: n === 1 ? nombreMes(ultimoPrevio.mes) : `${nombreMes(previo[0].mes)} a ${nombreMes(ultimoPrevio.mes)}`,
    kpis: {
      ingreso_mensual: { valor: ultimo.ingreso_mensual, anterior: ultimoPrevio.ingreso_mensual },
      cobrado: { valor: cobrado, esperado, cuotas_pagadas: suma(rango, 'cuotas_pagadas'), anterior: suma(previo, 'cobrado') },
      clientes: { valor: ultimo.clientes, anterior: ultimoPrevio.clientes },
      cancelaciones: { valor: suma(rango, 'bajas'), activos_inicio: rango[0].activos_inicio, anterior: suma(previo, 'bajas') },
      nota: { valor: nota(rango), opiniones: suma(rango, 'opiniones'), anterior: nota(previo) },
    },
    // Últimos 12 meses (para el gráfico y las tendencias de los indicadores)
    meses: doce.map((r) => ({ ...r, etiqueta: MES[Number(r.mes.slice(5, 7)) - 1] })),
    medios: medios.rows,
    tecnicos: tecnicos.rows,
    riesgo,
    hallazgos: {
      vigentes: manual.rows[0].vigentes, sin_tarjeta: manual.rows[0].sin_tarjeta,
      equipos: equipos.rows, sin_plan: sinPlan.rows[0].n, plan_mensual: plan.rows[0]?.mensual ?? null,
    },
  };
}
