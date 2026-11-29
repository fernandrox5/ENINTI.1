// T-29 · RF-10: solicitudes de los clientes (mockups 090 y 091). Emergencias primero.
// Se toman, se responden (lo ve el cliente), se agenda la mantención y se resuelven o cierran.
// Una emergencia se atiende aunque la instalación no tenga suscripción.
import { Router } from 'express';
import { pool } from '../../config/db.js';
import { ErrorHttp } from '../../utils/validar.js';

const router = Router();
const TIPOS = ['mantencion', 'emergencia', 'consulta'];
const PRIORIDADES = ['baja', 'media', 'alta', 'critica'];
const CANALES = ['plataforma', 'whatsapp', 'telefono', 'email', 'presencial'];
export const PRIORIDAD_POR_TIPO = { emergencia: 'alta', mantencion: 'media', consulta: 'baja' };

router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : next(new ErrorHttp(404, 'Solicitud no encontrada'))));

const COLUMNAS = `s.id, s.tipo, s.prioridad, s.descripcion, s.canal, s.estado, s.respuesta, s.atendida_at, s.created_at, s.updated_at,
  c.id AS cliente_id, c.nombre AS cliente, c.telefono AS cliente_telefono, c.email AS cliente_email,
  i.id AS instalacion_id, i.codigo AS instalacion_codigo, i.nombre AS instalacion, i.tipo_sistema, i.potencia_kwp,
  p.nombre AS atendida_por,
  v.suscripcion_id, v.codigo AS suscripcion, v.periodos_adeudados, v.dias_restantes,
  (SELECT row_to_json(x) FROM (SELECT m.id, m.estado, m.fecha_programada, m.fecha_realizada FROM mantenciones m
     WHERE m.solicitud_id = s.id ORDER BY m.id DESC LIMIT 1) x) AS mantencion`;
const DESDE = `FROM solicitudes s
  JOIN clientes c ON c.id = s.cliente_id
  LEFT JOIN instalaciones i ON i.id = s.instalacion_id
  LEFT JOIN perfiles p ON p.id = s.atendida_por
  LEFT JOIN v_suscripciones_estado v ON v.instalacion_id = s.instalacion_id AND v.estado = 'vigente'`;
// Emergencias primero, luego por prioridad y antigüedad
const ORDEN = `(s.tipo = 'emergencia') DESC, array_position(ARRAY['critica','alta','media','baja']::text[], s.prioridad::text), s.created_at`;

// Vistas de la lista (chips de la pantalla), sin repetir solicitudes entre ellas:
//   por_atender  · abiertas sin respuesta ni visita agendada (mantenciones y emergencias)
//   en_curso     · abiertas que ya tienen respuesta o visita
//   cotizaciones · pedidos de cotización abiertos
//   resueltas    · resueltas o cerradas
//   pendientes   · todas las abiertas (vista anterior, se mantiene) · atendidas = resueltas
const CON_AVANCE = `(s.respuesta IS NOT NULL OR EXISTS (SELECT 1 FROM mantenciones m WHERE m.solicitud_id = s.id AND m.estado <> 'cancelada'))`;
const ABIERTA = "s.estado IN ('nueva', 'en_proceso')";
const VISTAS = {
  por_atender: `${ABIERTA} AND s.tipo <> 'consulta' AND NOT ${CON_AVANCE}`,
  en_curso: `${ABIERTA} AND s.tipo <> 'consulta' AND ${CON_AVANCE}`,
  cotizaciones: `${ABIERTA} AND s.tipo = 'consulta'`,
  resueltas: "s.estado IN ('resuelta', 'cerrada')",
  pendientes: ABIERTA,
  // Pestañas de la pantalla: sin responder (nadie contestó ni agendó), respondidas (abiertas con respuesta o visita)
  sin_responder: `${ABIERTA} AND NOT ${CON_AVANCE}`,
  respondidas: `${ABIERTA} AND ${CON_AVANCE}`,
};
const CANALES_F = ['plataforma', 'whatsapp', 'telefono', 'email', 'presencial'];
const RECIBIDA = { hoy: "s.created_at >= date_trunc('day', now())", semana: "s.created_at >= now() - interval '7 days'", mes: "s.created_at >= now() - interval '30 days'" };

router.get('/', async (req, res) => {
  const vista = req.query.vista === 'atendidas' ? 'resueltas' : Object.hasOwn(VISTAS, req.query.vista) ? req.query.vista : 'pendientes';
  // Buscador y filtros: ?q= cliente, instalación o RUT · ?tipo=emergencia,mantencion,consulta · ?canal=plataforma,whatsapp · ?recibida=hoy|semana|mes
  const condiciones = [VISTAS[vista]];
  const params = [];
  const q = String(req.query.q || '').trim();
  if (q) {
    params.push(`%${q}%`, `%${q.replace(/[.\s]/g, '')}%`);
    condiciones.push(`(c.nombre ILIKE $${params.length - 1} OR i.nombre ILIKE $${params.length - 1} OR i.codigo ILIKE $${params.length - 1} OR c.rut ILIKE $${params.length})`);
  }
  const tipos = String(req.query.tipo || '').split(',').filter((t) => TIPOS.includes(t));
  if (tipos.length) { params.push(tipos); condiciones.push(`s.tipo::text = ANY($${params.length}::text[])`); }
  const canales = String(req.query.canal || '').split(',').filter((t) => CANALES_F.includes(t));
  if (canales.length) { params.push(canales); condiciones.push(`s.canal = ANY($${params.length}::text[])`); }
  if (RECIBIDA[req.query.recibida]) condiciones.push(RECIBIDA[req.query.recibida]);
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS} ${DESDE} WHERE ${condiciones.join(' AND ')}
     ORDER BY ${vista === 'resueltas' ? 's.updated_at DESC' : ORDEN} LIMIT 100`, params);
  const { rows: [conteo] } = await pool.query(
    `SELECT count(*) FILTER (WHERE ${ABIERTA})::int AS pendientes,
            count(*) FILTER (WHERE ${ABIERTA} AND s.tipo = 'emergencia')::int AS emergencias,
            count(*) FILTER (WHERE ${VISTAS.por_atender})::int AS por_atender,
            count(*) FILTER (WHERE ${VISTAS.en_curso})::int AS en_curso,
            count(*) FILTER (WHERE ${VISTAS.cotizaciones})::int AS cotizaciones,
            count(*) FILTER (WHERE ${VISTAS.sin_responder})::int AS sin_responder,
            count(*) FILTER (WHERE ${VISTAS.respondidas})::int AS respondidas
     FROM solicitudes s`);
  res.json({ solicitudes: rows, conteo });
});

// Detalle con lo que hay que saber para atenderla: plan, última visita y el equipo principal
router.get('/:id', async (req, res) => {
  const { rows: [s] } = await pool.query(
    `SELECT ${COLUMNAS},
       (SELECT row_to_json(x) FROM (SELECT m.fecha_realizada AS fecha, t.nombre AS tecnico FROM mantenciones m
          LEFT JOIN tecnicos t ON t.id = m.tecnico_id
          WHERE m.instalacion_id = s.instalacion_id AND m.estado = 'realizada' ORDER BY m.fecha_realizada DESC, m.id DESC LIMIT 1) x) AS ultima_visita,
       (SELECT row_to_json(x) FROM (SELECT e.tipo, e.cantidad, e.marca, e.modelo, e.potencia_unitaria_w, e.capacidad_kwh, e.fecha_instalacion FROM equipos e
          WHERE e.instalacion_id = s.instalacion_id AND e.activo
          ORDER BY array_position(ARRAY['inversor','bateria','panel','medidor','estructura','otro']::text[], e.tipo::text), e.id LIMIT 1) x) AS equipo
     ${DESDE} WHERE s.id = $1`, [req.params.id]);
  if (!s) throw new ErrorHttp(404, 'Solicitud no encontrada');
  res.json(s);
});

// Anotar una solicitud que llegó por teléfono, WhatsApp, correo o en persona (091)
router.post('/', async (req, res) => {
  const b = req.body;
  if (!TIPOS.includes(b.tipo)) throw new ErrorHttp(400, 'Elige el tipo de solicitud');
  const canal = CANALES.includes(b.canal) ? b.canal : 'telefono';
  const prioridad = PRIORIDADES.includes(b.prioridad) ? b.prioridad : PRIORIDAD_POR_TIPO[b.tipo];
  const descripcion = String(b.descripcion || '').trim();
  if (descripcion.length < 5) throw new ErrorHttp(400, 'Describe la solicitud');
  const { rows: [c] } = await pool.query('SELECT id FROM clientes WHERE id = $1', [Number(b.cliente_id) || 0]);
  if (!c) throw new ErrorHttp(400, 'Elige el cliente');
  let instalacion = null;
  if (b.instalacion_id) {
    const { rows: [i] } = await pool.query('SELECT id FROM instalaciones WHERE id = $1 AND cliente_id = $2', [Number(b.instalacion_id) || 0, c.id]);
    if (!i) throw new ErrorHttp(400, 'La instalación no es de ese cliente');
    instalacion = i.id;
  }
  const { rows: [s] } = await pool.query(
    `INSERT INTO solicitudes (cliente_id, instalacion_id, tipo, prioridad, descripcion, canal, estado, atendida_por, atendida_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'en_proceso', $7, now()) RETURNING id`,
    [c.id, instalacion, b.tipo, prioridad, descripcion, canal, req.usuario.id]);
  res.status(201).json({ id: s.id });
});

// Tomar: pasa a "en proceso" a cargo de quien la toma
router.post('/:id/tomar', async (req, res) => {
  const { rowCount } = await pool.query(
    "UPDATE solicitudes SET estado = 'en_proceso', atendida_por = $2, atendida_at = coalesce(atendida_at, now()) WHERE id = $1 AND estado IN ('nueva', 'en_proceso')",
    [req.params.id, req.usuario.id]);
  if (!rowCount) throw new ErrorHttp(409, 'La solicitud ya está resuelta o cerrada');
  res.json({ ok: true });
});

// Responder (lo ve el cliente en su portal); ?estado=resuelta|cerrada la termina en el mismo paso
router.post('/:id/responder', async (req, res) => {
  const respuesta = String(req.body.respuesta || '').trim();
  const final = ['resuelta', 'cerrada'].includes(req.body.estado) ? req.body.estado : null;
  if (!respuesta && !final) throw new ErrorHttp(400, 'Escribe la respuesta');
  if (req.body.prioridad && !PRIORIDADES.includes(req.body.prioridad)) throw new ErrorHttp(400, 'Prioridad no válida');
  const { rowCount } = await pool.query(
    `UPDATE solicitudes SET respuesta = coalesce(nullif($2, ''), respuesta),
            estado = coalesce($3::estado_solicitud, CASE WHEN estado = 'nueva' THEN 'en_proceso'::estado_solicitud ELSE estado END),
            prioridad = coalesce($4::prioridad, prioridad), atendida_por = $5, atendida_at = coalesce(atendida_at, now())
     WHERE id = $1`, [req.params.id, respuesta, final, req.body.prioridad || null, req.usuario.id]);
  if (!rowCount) throw new ErrorHttp(404, 'Solicitud no encontrada');
  res.json({ ok: true });
});

// Reabrir una resuelta o cerrada
router.post('/:id/reabrir', async (req, res) => {
  const { rowCount } = await pool.query("UPDATE solicitudes SET estado = 'en_proceso' WHERE id = $1 AND estado IN ('resuelta', 'cerrada')", [req.params.id]);
  if (!rowCount) throw new ErrorHttp(409, 'La solicitud ya está abierta');
  res.json({ ok: true });
});

export default router;
