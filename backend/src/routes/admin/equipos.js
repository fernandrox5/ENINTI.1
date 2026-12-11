// Módulo Equipos: todos los equipos de todas las instalaciones con su desgaste por tiempo.
//   % de vida usada = (hoy − fecha de instalación) ÷ (vida útil en años), de 0 a 100
//   Estado: operativo · revisar (le queda menos de 1 año) · cambiar (vida útil cumplida) · retirado · sin_datos
//   Filtros (varios valores separados por coma): ?q= · ?estado= · ?tipo= · ?localidades= · ?garantia=vigente|vencida|sin_dato
//   GET /excel descarga lo mismo que se está viendo (mismos filtros).
import { Router } from 'express';
import ExcelJS from 'exceljs';
import { pool } from '../../config/db.js';

const router = Router();
const POR_PAGINA = 30;
const TIPOS = ['panel', 'inversor', 'bateria', 'estructura', 'medidor', 'otro'];
const ESTADOS = ['operativo', 'revisar', 'cambiar', 'retirado', 'sin_datos'];
const NOMBRE_TIPO = { panel: 'Paneles', inversor: 'Inversor', bateria: 'Batería', estructura: 'Estructura', medidor: 'Medidor', otro: 'Otro' };
const NOMBRE_ESTADO = { operativo: 'Operativo', revisar: 'Revisar pronto', cambiar: 'Cambiar', retirado: 'Retirado', sin_datos: 'Sin datos' };

// Fin de vida, % usado y estado de cada equipo (una sola fórmula para la lista, los totales y el Excel)
const BASE = `
  WITH e AS (
    SELECT e.*, i.nombre AS instalacion, i.codigo AS instalacion_codigo, i.localidad_id, l.nombre AS localidad,
           c.id AS cliente_id, c.nombre AS cliente, c.rut AS cliente_rut,
           CASE WHEN e.fecha_instalacion IS NOT NULL AND e.vida_util_anios IS NOT NULL
                THEN (e.fecha_instalacion + make_interval(years => e.vida_util_anios))::date END AS fin_vida
    FROM equipos e
    JOIN instalaciones i ON i.id = e.instalacion_id AND i.activa
    JOIN clientes c ON c.id = i.cliente_id
    LEFT JOIN localidades l ON l.id = i.localidad_id
  ), x AS (
    SELECT e.*,
           CASE WHEN e.fin_vida IS NULL THEN NULL
                ELSE least(100, greatest(0, round(100.0 * (fn_hoy() - e.fecha_instalacion) / nullif(e.fin_vida - e.fecha_instalacion, 0))))::int END AS pct,
           CASE WHEN NOT e.activo THEN 'retirado'
                WHEN e.fin_vida IS NULL THEN 'sin_datos'
                WHEN e.fin_vida <= fn_hoy() THEN 'cambiar'
                WHEN e.fin_vida <= fn_hoy() + 365 THEN 'revisar'
                ELSE 'operativo' END AS estado_vida,
           CASE WHEN e.garantia_hasta IS NULL THEN 'sin_dato' WHEN e.garantia_hasta >= fn_hoy() THEN 'vigente' ELSE 'vencida' END AS garantia
    FROM e
  )`;

function filtros(q) {
  const cond = ['TRUE'];
  const params = [];
  const texto = String(q.q || '').trim();
  if (texto) {
    params.push(`%${texto}%`, `%${texto.replace(/[.\s]/g, '')}%`);
    const a = `$${params.length - 1}`, b = `$${params.length}`;
    cond.push(`(x.marca ILIKE ${a} OR x.modelo ILIKE ${a} OR x.numero_serie ILIKE ${a} OR x.instalacion ILIKE ${a}
      OR x.instalacion_codigo ILIKE ${a} OR x.cliente ILIKE ${a} OR x.cliente_rut ILIKE ${b})`);
  }
  const lista = (k, validos) => String(q[k] || '').split(',').filter((v) => validos.includes(v));
  const estados = lista('estado', ESTADOS);
  if (estados.length) { params.push(estados); cond.push(`x.estado_vida = ANY($${params.length}::text[])`); }
  else cond.push("x.estado_vida <> 'retirado'"); // por defecto no se muestran los retirados
  const tipos = lista('tipo', TIPOS);
  if (tipos.length) { params.push(tipos); cond.push(`x.tipo::text = ANY($${params.length}::text[])`); }
  const garantias = lista('garantia', ['vigente', 'vencida', 'sin_dato']);
  if (garantias.length) { params.push(garantias); cond.push(`x.garantia = ANY($${params.length}::text[])`); }
  const ids = String(q.localidades || '').split(',').filter((v) => /^\d+$/.test(v)).map(Number);
  if (ids.length) { params.push(ids); cond.push(`x.localidad_id = ANY($${params.length}::smallint[])`); }
  return { donde: cond.join(' AND '), params };
}

// Los que más urgen primero: vida cumplida, luego los que vencen antes
const ORDEN = `array_position(ARRAY['cambiar','revisar','operativo','sin_datos','retirado'], x.estado_vida), x.fin_vida NULLS LAST, x.cliente, x.id`;
const COLUMNAS = `x.id, x.tipo, x.marca, x.modelo, x.cantidad, x.numero_serie, x.potencia_unitaria_w, x.capacidad_kwh, x.fecha_instalacion,
  x.garantia_hasta, x.vida_util_anios, x.fin_vida, x.pct, x.estado_vida AS estado, x.garantia, x.activo,
  x.instalacion_id, x.instalacion, x.instalacion_codigo, x.localidad, x.cliente_id, x.cliente`;

router.get('/', async (req, res) => {
  const { donde, params } = filtros(req.query);
  const pagina = Math.max(1, Number(req.query.pagina) || 1);
  const [lista, total, resumen] = await Promise.all([
    pool.query(`${BASE} SELECT ${COLUMNAS} FROM x WHERE ${donde} ORDER BY ${ORDEN} LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`, params),
    pool.query(`${BASE} SELECT count(*)::int AS n FROM x WHERE ${donde}`, params),
    pool.query(`${BASE} SELECT x.estado_vida AS estado, count(*)::int AS n, coalesce(sum(x.cantidad), 0)::int AS unidades FROM x GROUP BY 1`),
  ]);
  res.json({
    equipos: lista.rows, total: total.rows[0].n, pagina, por_pagina: POR_PAGINA,
    resumen: Object.fromEntries(ESTADOS.map((e) => [e, resumen.rows.find((r) => r.estado === e)?.n ?? 0])),
  });
});

router.get('/excel', async (req, res) => {
  const { donde, params } = filtros(req.query);
  const { rows } = await pool.query(`${BASE} SELECT ${COLUMNAS} FROM x WHERE ${donde} ORDER BY ${ORDEN} LIMIT 5000`, params);
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Syntia';
  const h = libro.addWorksheet('Equipos', { views: [{ state: 'frozen', ySplit: 1 }] });
  h.columns = [
    { header: 'Cliente', key: 'cliente', width: 26 }, { header: 'Instalación', key: 'instalacion', width: 24 }, { header: 'Comuna', key: 'localidad', width: 14 },
    { header: 'Equipo', key: 'tipo', width: 12 }, { header: 'Marca', key: 'marca', width: 16 }, { header: 'Modelo', key: 'modelo', width: 20 },
    { header: 'N° de serie', key: 'numero_serie', width: 16 }, { header: 'Cantidad', key: 'cantidad', width: 10 },
    { header: 'Instalado', key: 'fecha_instalacion', width: 13, style: { numFmt: 'dd-mm-yyyy' } },
    { header: 'Garantía hasta', key: 'garantia_hasta', width: 15, style: { numFmt: 'dd-mm-yyyy' } },
    { header: 'Vida útil (años)', key: 'vida_util_anios', width: 15 },
    { header: 'Fin de vida útil', key: 'fin_vida', width: 15, style: { numFmt: 'dd-mm-yyyy' } },
    { header: 'Vida usada', key: 'pct', width: 12, style: { numFmt: '0%' } },
    { header: 'Estado', key: 'estado', width: 15 },
  ];
  const fecha = (v) => (v ? new Date(`${String(v).slice(0, 10)}T12:00:00Z`) : null);
  rows.forEach((r) => h.addRow({
    ...r, tipo: NOMBRE_TIPO[r.tipo] ?? r.tipo, estado: NOMBRE_ESTADO[r.estado] ?? r.estado, pct: r.pct === null ? null : r.pct / 100,
    instalacion: r.instalacion || r.instalacion_codigo, fecha_instalacion: fecha(r.fecha_instalacion), garantia_hasta: fecha(r.garantia_hasta), fin_vida: fecha(r.fin_vida),
  }));
  h.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E6B3A' } }; });
  h.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: h.columns.length } };
  if (rows.length) {
    h.addConditionalFormatting({ ref: `M2:M${rows.length + 1}`, rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FFC98500' } }] });
  }
  const { rows: [{ hoy }] } = await pool.query('SELECT fn_hoy()::text AS hoy');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Syntia_Equipos_${hoy}.xlsx"`);
  res.send(Buffer.from(await libro.xlsx.writeBuffer()));
});

export default router;
