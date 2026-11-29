// T-22 · RF-03: clientes — listado con filtros, alta, edición, ficha y acceso al portal (mockups 047 a 054)
import { Router } from 'express';
import { pool } from '../../config/db.js';
import { ErrorHttp, correoLibre, correoReal, rutLibre, rutValido, telefonoValido } from '../../utils/validar.js';
import { invitarCliente } from '../../services/invitaciones.js';
import { supabase } from '../../config/supabase.js';

const router = Router();
const POR_PAGINA = 20;

// Los ids son numéricos: cualquier otro valor responde 404
router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : next(new ErrorHttp(404, 'Cliente no encontrado'))));

// Estado resumido de las suscripciones de cada cliente (columna "Suscripciones" del 047)
const RESUMEN = `
  WITH v AS (
    SELECT v.cliente_id,
           sum(v.monto_adeudado)::int                                           AS deuda,
           max(v.periodos_adeudados)::int                                       AS max_adeudados,
           count(*) FILTER (WHERE v.periodos_adeudados > 0)::int                AS con_deuda,
           sum(v.pagos_por_validar)::int                                        AS por_validar,
           count(*) FILTER (WHERE v.estado = 'vigente')::int                    AS vigentes,
           min(v.dias_restantes) FILTER (WHERE v.estado = 'vigente')            AS dias_min
    FROM v_suscripciones_estado v GROUP BY v.cliente_id
  ), g AS (
    SELECT DISTINCT ON (cliente_id) cliente_id, tipo, fecha FROM gestiones ORDER BY cliente_id, fecha DESC
  )`;

// Valida los datos del cliente: RUT real y obligatorio (acepta K), correo que existe y no repetido, teléfono chileno
async function datosCliente(b, id = null) {
  if (!b.nombre?.trim() || b.nombre.trim().length < 3) throw new ErrorHttp(400, 'Escribe el nombre completo o la razón social');
  const { rows: [antes] } = id ? await pool.query('SELECT rut FROM clientes WHERE id = $1', [id]) : { rows: [] };
  const rut = rutValido(b.rut, { actual: antes?.rut });
  const email = await correoReal(b.email);
  const telefono = telefonoValido(b.telefono);
  await rutLibre(rut, 'clientes', id);
  await correoLibre(email, { clienteId: id });
  return [rut, b.nombre.trim(), b.es_empresa === true, email, telefono, b.direccion?.trim() || null,
    b.localidad_id || null, b.origen?.trim() || null, b.notas?.trim() || null];
}

// Si cambia el correo de un cliente que ya tiene cuenta:
// - cuenta activa: su correo de ingreso pasa a ser el nuevo
// - invitación sin usar: la ficha se desvincula y la próxima invitación crea la cuenta con el correo nuevo
async function cambioDeCorreo(id, nuevo) {
  const { rows: [a] } = await pool.query(
    `SELECT c.perfil_id, u.email, u.email_confirmed_at FROM clientes c LEFT JOIN auth.users u ON u.id = c.perfil_id WHERE c.id = $1`, [id]);
  if (!a?.perfil_id || (a.email || '').toLowerCase() === (nuevo || '').toLowerCase()) return;
  if (!a.email_confirmed_at || !nuevo) {
    await pool.query('UPDATE clientes SET perfil_id = NULL WHERE id = $1', [id]);
    return;
  }
  const { rows: [otra] } = await pool.query('SELECT 1 FROM auth.users WHERE lower(email) = $1 AND id <> $2', [nuevo, a.perfil_id]);
  if (otra) throw new ErrorHttp(409, 'Ya hay una cuenta de acceso con ese correo. Escríbenos para revisarlo.');
  const { error } = await supabase.auth.admin.updateUserById(a.perfil_id, { email: nuevo, email_confirm: true });
  if (error) throw new ErrorHttp(400, 'No se pudo cambiar el correo de ingreso del cliente. Intenta de nuevo.');
  await pool.query('UPDATE perfiles SET email = $1 WHERE id = $2', [nuevo, a.perfil_id]);
}

function duplicado(err) {
  if (err.code !== '23505') return err;
  return new ErrorHttp(409, err.constraint === 'clientes_email_uk' ? 'Ya existe un cliente con ese correo' : 'Ya existe un cliente con ese RUT');
}

router.get('/localidades', async (req, res) => {
  const { rows } = await pool.query('SELECT id, nombre, comuna FROM localidades ORDER BY id');
  res.json(rows);
});

// Listado: ?q= nombre/RUT/correo/instalación · ?pagina=
//   Filtros de la pantalla (varios valores separados por coma): ?localidades=1,2 · ?plan=con_plan,sin_plan,recuperar
//   · ?pago=al_dia,deuda,por_vencer,por_validar · ?portal=activo,invitado,sin_acceso · ?estado=activos|inactivos|todos
//   Se mantiene ?filtro= y ?localidad= (versión anterior)
// Por recuperar: cliente activo sin plan vigente que sí tuvo uno antes
const TUVO_PLAN = 'EXISTS (SELECT 1 FROM suscripciones s JOIN instalaciones i ON i.id = s.instalacion_id WHERE i.cliente_id = c.id)';

router.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const filtro = ['activos', 'con_plan', 'sin_plan', 'recuperar', 'deuda', 'inactivos', 'todos'].includes(req.query.filtro) ? req.query.filtro : 'activos';
  const pagina = Math.max(1, Number(req.query.pagina) || 1);
  const condiciones = ['TRUE'];
  const params = [];
  if (q) {
    params.push(`%${q}%`, `%${q.replace(/[.\s]/g, '')}%`);
    condiciones.push(`(c.nombre ILIKE $${params.length - 1} OR c.email ILIKE $${params.length - 1} OR c.rut ILIKE $${params.length}
      OR EXISTS (SELECT 1 FROM instalaciones i WHERE i.cliente_id = c.id AND (i.nombre ILIKE $${params.length - 1} OR i.codigo ILIKE $${params.length - 1})))`);
  }
  const lista = (k, validos) => String(req.query[k] || '').split(',').filter((v) => validos.includes(v));
  const ids = String(req.query.localidades || '').split(',').filter((v) => /^\d+$/.test(v)).map(Number);
  if (ids.length) { params.push(ids); condiciones.push(`c.localidad_id = ANY($${params.length}::smallint[])`); }
  const PLAN = { con_plan: 'COALESCE(v.vigentes, 0) > 0', sin_plan: `COALESCE(v.vigentes, 0) = 0 AND NOT ${TUVO_PLAN}`, recuperar: `COALESCE(v.vigentes, 0) = 0 AND ${TUVO_PLAN}` };
  const PAGO = { al_dia: 'COALESCE(v.vigentes, 0) > 0 AND COALESCE(v.con_deuda, 0) = 0', deuda: 'COALESCE(v.con_deuda, 0) > 0',
    por_vencer: 'COALESCE(v.vigentes, 0) > 0 AND v.dias_min BETWEEN 0 AND 30', por_validar: 'COALESCE(v.por_validar, 0) > 0' };
  const PORTAL = { activo: 'c.perfil_id IS NOT NULL AND u.email_confirmed_at IS NOT NULL', invitado: 'c.perfil_id IS NOT NULL AND u.email_confirmed_at IS NULL', sin_acceso: 'c.perfil_id IS NULL' };
  const alguno = (sel, mapa) => { if (sel.length) condiciones.push(`(${sel.map((k) => `(${mapa[k]})`).join(' OR ')})`); };
  alguno(lista('plan', Object.keys(PLAN)), PLAN);
  alguno(lista('pago', Object.keys(PAGO)), PAGO);
  alguno(lista('portal', Object.keys(PORTAL)), PORTAL);
  const estado = ['activos', 'inactivos', 'todos'].includes(req.query.estado) ? req.query.estado : null;
  if (estado === 'activos') condiciones.push('c.activo');
  if (estado === 'inactivos') condiciones.push('NOT c.activo');
  if (req.query.localidad) { params.push(req.query.localidad); condiciones.push(`c.localidad_id = $${params.length}`); }
  if (filtro === 'activos' && !estado) condiciones.push('c.activo');
  if (filtro === 'inactivos') condiciones.push('NOT c.activo');
  if (filtro === 'deuda') condiciones.push('COALESCE(v.deuda, 0) > 0');
  if (filtro === 'con_plan') condiciones.push('c.activo AND COALESCE(v.vigentes, 0) > 0');
  if (filtro === 'sin_plan') condiciones.push(`c.activo AND COALESCE(v.vigentes, 0) = 0 AND NOT ${TUVO_PLAN}`);
  if (filtro === 'recuperar') condiciones.push(`c.activo AND COALESCE(v.vigentes, 0) = 0 AND ${TUVO_PLAN}`);

  const base = `${RESUMEN}
    SELECT c.id, c.nombre, c.rut, c.telefono, c.activo, l.nombre AS localidad,
           (COALESCE(v.vigentes, 0) = 0 AND ${TUVO_PLAN}) AS por_recuperar,
           CASE WHEN c.perfil_id IS NULL THEN 'sin_acceso' WHEN u.email_confirmed_at IS NULL THEN 'invitado' ELSE 'activo' END AS portal,
           (SELECT count(*)::int FROM instalaciones i WHERE i.cliente_id = c.id) AS instalaciones,
           (SELECT string_agg(coalesce(i.nombre, i.codigo), ', ' ORDER BY i.id) FROM instalaciones i WHERE i.cliente_id = c.id AND i.activa) AS instalaciones_nombres,
           (SELECT string_agg(DISTINCT t.nombre, ', ') FROM suscripciones s JOIN instalaciones i ON i.id = s.instalacion_id
              JOIN tipos_suscripcion t ON t.id = s.tipo_suscripcion_id WHERE i.cliente_id = c.id AND s.estado = 'vigente') AS planes,
           COALESCE(v.deuda, 0) AS deuda, COALESCE(v.max_adeudados, 0) AS max_adeudados, COALESCE(v.con_deuda, 0) AS con_deuda,
           COALESCE(v.por_validar, 0) AS por_validar, COALESCE(v.vigentes, 0) AS vigentes, v.dias_min,
           g.tipo AS gestion_tipo, g.fecha AS gestion_fecha
    FROM clientes c
    LEFT JOIN localidades l ON l.id = c.localidad_id
    LEFT JOIN auth.users u ON u.id = c.perfil_id
    LEFT JOIN v ON v.cliente_id = c.id
    LEFT JOIN g ON g.cliente_id = c.id
    WHERE ${condiciones.join(' AND ')}`;
  const { rows: [{ total }] } = await pool.query(`SELECT count(*)::int AS total FROM (${base}) t`, params);
  const { rows } = await pool.query(`${base} ORDER BY c.nombre LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`, params);
  const { rows: [conteo] } = await pool.query(
    `${RESUMEN} SELECT count(*) FILTER (WHERE c.activo)::int AS activos, count(*) FILTER (WHERE NOT c.activo)::int AS inactivos,
            count(*) FILTER (WHERE COALESCE(v.deuda, 0) > 0)::int AS deuda, count(*)::int AS todos,
            count(*) FILTER (WHERE c.activo AND COALESCE(v.vigentes, 0) > 0)::int AS con_plan,
            count(*) FILTER (WHERE c.activo AND COALESCE(v.vigentes, 0) = 0 AND NOT ${TUVO_PLAN})::int AS sin_plan,
            count(*) FILTER (WHERE c.activo AND COALESCE(v.vigentes, 0) = 0 AND ${TUVO_PLAN})::int AS recuperar
     FROM clientes c LEFT JOIN v ON v.cliente_id = c.id`
  );
  res.json({ clientes: rows, total, pagina, por_pagina: POR_PAGINA, conteo });
});

// Ficha completa con todas sus pestañas (los volúmenes por cliente son chicos)
router.get('/:id', async (req, res) => {
  const id = req.params.id;
  const { rows: [cliente] } = await pool.query(
    `SELECT c.*, l.nombre AS localidad, p.email AS correo_acceso, u.last_sign_in_at AS ultimo_ingreso,
            u.email_confirmed_at AS acceso_activado, u.invited_at AS invitado_en
     FROM clientes c
     LEFT JOIN localidades l ON l.id = c.localidad_id
     LEFT JOIN perfiles p ON p.id = c.perfil_id
     LEFT JOIN auth.users u ON u.id = c.perfil_id
     WHERE c.id = $1`,
    [id]
  );
  if (!cliente) throw new ErrorHttp(404, 'Cliente no encontrado');

  const [instalaciones, suscripciones, pagos, solicitudes, gestiones, resumen] = await Promise.all([
    pool.query(
      `SELECT i.id, i.codigo, i.nombre, i.direccion, i.tipo_sistema, i.potencia_kwp, i.activa, l.nombre AS localidad,
              v.suscripcion_id, v.codigo AS suscripcion_codigo, v.estado, v.dias_restantes, v.periodos_adeudados, v.pagos_por_validar
       FROM instalaciones i
       LEFT JOIN localidades l ON l.id = i.localidad_id
       LEFT JOIN v_suscripciones_estado v ON v.instalacion_id = i.id AND v.estado = 'vigente'
       WHERE i.cliente_id = $1 ORDER BY i.codigo`, [id]),
    pool.query(
      `SELECT v.suscripcion_id AS id, v.codigo, v.estado, v.instalacion_id, v.instalacion_nombre, v.instalacion_codigo,
              v.tipo_nombre, v.fecha_inicio, v.fecha_termino, v.fecha_cierre, v.motivo_cierre, v.dias_restantes,
              v.periodos_adeudados, v.monto_adeudado
       FROM v_suscripciones_estado v WHERE v.cliente_id = $1
       ORDER BY (v.estado = 'vigente') DESC, v.fecha_inicio DESC`, [id]),
    pool.query(
      `SELECT p.id, p.periodo, p.monto, p.medio_pago, p.estado, (p.fecha_pago AT TIME ZONE 'America/Santiago')::date AS fecha_pago,
              p.created_at, i.nombre AS instalacion, i.codigo AS instalacion_codigo, s.codigo AS suscripcion_codigo
       FROM pagos p JOIN suscripciones s ON s.id = p.suscripcion_id JOIN instalaciones i ON i.id = s.instalacion_id
       WHERE i.cliente_id = $1 ORDER BY p.periodo DESC, p.id DESC`, [id]),
    pool.query(
      `SELECT so.id, so.tipo, so.prioridad, so.estado, so.canal, so.descripcion, so.created_at, i.nombre AS instalacion
       FROM solicitudes so LEFT JOIN instalaciones i ON i.id = so.instalacion_id
       WHERE so.cliente_id = $1 ORDER BY so.created_at DESC`, [id]),
    pool.query(
      `SELECT g.id, g.tipo, g.motivo, g.resultado, g.fecha, p.nombre AS realizada_por
       FROM gestiones g LEFT JOIN perfiles p ON p.id = g.realizada_por
       WHERE g.cliente_id = $1 ORDER BY g.fecha DESC`, [id]),
    pool.query(
      `SELECT COALESCE(sum(monto_adeudado), 0)::int AS deuda, COALESCE(sum(total_pagado), 0)::int AS total_pagado
       FROM v_suscripciones_estado WHERE cliente_id = $1`, [id]),
  ]);
  const ultimoPago = pagos.rows.find((p) => p.estado === 'pagado' || p.estado === 'pendiente') ?? null;
  res.json({
    ...cliente,
    resumen: { ...resumen.rows[0], ultimo_pago: ultimoPago },
    instalaciones: instalaciones.rows,
    suscripciones: suscripciones.rows,
    pagos: pagos.rows,
    solicitudes: solicitudes.rows,
    gestiones: gestiones.rows,
  });
});

router.post('/', async (req, res) => {
  try {
    const { rows: [c] } = await pool.query(
      `INSERT INTO clientes (rut, nombre, es_empresa, email, telefono, direccion, localidad_id, origen, notas)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      await datosCliente(req.body)
    );
    res.status(201).json(c);
  } catch (err) {
    throw duplicado(err);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const datos = await datosCliente(req.body, Number(req.params.id));
    await cambioDeCorreo(Number(req.params.id), datos[3]);
    const { rowCount } = await pool.query(
      `UPDATE clientes SET rut = $1, nombre = $2, es_empresa = $3, email = $4, telefono = $5, direccion = $6,
              localidad_id = $7, origen = $8, notas = $9
       WHERE id = $10`,
      [...datos, req.params.id]
    );
    if (!rowCount) throw new ErrorHttp(404, 'Cliente no encontrado');
    res.json({ ok: true });
  } catch (err) {
    throw duplicado(err);
  }
});

// Nada se borra: el cliente se desactiva (o reactiva). Desactivarlo no cierra sus suscripciones.
router.post('/:id/activo', async (req, res) => {
  const activo = req.body?.activo === true;
  const { rowCount } = await pool.query('UPDATE clientes SET activo = $1 WHERE id = $2', [activo, req.params.id]);
  if (!rowCount) throw new ErrorHttp(404, 'Cliente no encontrado');
  res.json({ activo });
});

// Enviar o reenviar la invitación al portal (el cliente activa su cuenta y crea su contraseña)
router.post('/:id/invitar', async (req, res) => {
  res.json(await invitarCliente(req, req.params.id));
});

// Registrar gestión (llamada, WhatsApp, correo, visita) para retener o recuperar al cliente
router.post('/:id/gestiones', async (req, res) => {
  const { tipo, motivo, resultado, suscripcion_id, fecha } = req.body;
  if (!['llamada', 'whatsapp', 'email', 'visita', 'otro'].includes(tipo)) throw new ErrorHttp(400, 'Elige el tipo de gestión');
  if (!motivo?.trim()) throw new ErrorHttp(400, 'Indica el motivo');
  const { rows: [g] } = await pool.query(
    `INSERT INTO gestiones (cliente_id, suscripcion_id, tipo, motivo, resultado, fecha, realizada_por)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, now()), $7) RETURNING id`,
    [req.params.id, suscripcion_id || null, tipo, motivo.trim(), resultado?.trim() || null, fecha || null, req.usuario.id]
  );
  res.status(201).json(g);
});

export default router;
