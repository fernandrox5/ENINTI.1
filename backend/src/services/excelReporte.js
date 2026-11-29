// Excel del reporte: una hoja "Resumen" armada como tablero (los mismos números de la pantalla Reportes)
// y una hoja por tema con la tabla completa, con filtros, lista para ordenar o hacer gráficos.
import ExcelJS from 'exceljs';
import { pool } from '../config/db.js';
import { datosTablero } from './tablero.js';

const NEGRO = 'FF1E1E1E', AMARILLO = 'FFF7C325', AMBAR = 'FFC98500', CREMA = 'FFFFF6DA', BEIGE = 'FFD9D2BD';
const VERDE = 'FF1E6B3A', VERDE_CLARO = 'FFE8F2EC', ROJO = 'FFB3261E', NARANJO = 'FFA86A00', GRIS = 'FF555555';
const PESOS = '"$"#,##0';
const MEDIO = { tarjeta: 'Tarjeta', transferencia: 'Transferencia', efectivo: 'Efectivo', deposito: 'Depósito', otro: 'Otro' };
const TIPO_EQUIPO = { panel: 'Paneles', inversor: 'Inversores', bateria: 'Baterías', estructura: 'Estructuras', medidor: 'Medidores', otro: 'Otros' };
const EQUIPO_UNO = { panel: 'panel', inversor: 'inversor', bateria: 'batería', estructura: 'estructura', medidor: 'medidor', otro: 'otro equipo' };
const ESTADO_PAGO = { pendiente: 'Pendiente', pagado: 'Pagado', rechazado: 'Rechazado', anulado: 'Anulado' };
const TIPO_MANT = { preventiva: 'Preventiva', correctiva: 'Correctiva', emergencia: 'Emergencia', instalacion: 'Instalación' };
const ESTADO_MANT = { programada: 'Agendada', realizada: 'Realizada', cancelada: 'Cancelada' };

const fecha = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  const [a, m, d] = String(v).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
const miles = (n) => Math.round(n).toLocaleString('es-CL');

// Tabla de una hoja: encabezado verde, filtros, primera fila fija y formato por columna
function hojaTabla(libro, nombre, columnas, filas) {
  const h = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
  h.columns = columnas.map((c) => ({ header: c.t, key: c.k, width: c.w ?? 16, style: c.f ? { numFmt: c.f } : {} }));
  filas.forEach((f) => h.addRow(f));
  const cab = h.getRow(1);
  cab.height = 22;
  cab.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    c.alignment = { vertical: 'middle' };
  });
  h.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  return h;
}

export async function excelReporte(periodo) {
  const d = await datosTablero(periodo);
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Syntia';
  libro.created = new Date();

  // ---------- Resumen ----------
  const r = libro.addWorksheet('Resumen', { views: [{ showGridLines: true }], properties: { defaultRowHeight: 20 } });
  r.columns = Array.from({ length: 10 }, () => ({ width: 15 }));
  const relleno = (celda, argb) => { celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }; };

  // Banda del título
  r.mergeCells('A1:G2');
  r.mergeCells('H1:J2');
  const titulo = r.getCell('A1');
  titulo.value = `ENINTI · Resumen de ${d.nombre}`;
  titulo.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  titulo.alignment = { vertical: 'middle', indent: 1 };
  const generado = r.getCell('H1');
  const hoy = d.hoy.split('-').reverse().join('-');
  generado.value = `Generado por Syntia · ${hoy}`;
  generado.font = { size: 10, color: { argb: AMARILLO } };
  generado.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
  relleno(titulo, NEGRO);
  relleno(generado, NEGRO);

  // Indicadores (2 columnas cada uno, filas 4 a 7)
  const k = d.kpis;
  const pct = k.cobrado.esperado ? Math.round((k.cobrado.valor / k.cobrado.esperado) * 100) : null;
  const tasa = k.cancelaciones.activos_inicio ? (k.cancelaciones.valor / k.cancelaciones.activos_inicio) * 100 : null;
  const nuevos = k.clientes.valor - k.clientes.anterior;
  const mes = periodo === 'mes';
  const enPeriodo = mes ? 'en el mes' : 'en el periodo';
  const vs = mes ? d.comparado.replace(/ \d{4}/, '') : 'el periodo anterior';
  const variacionPesos = (valor, anterior) => {
    if (valor === anterior) return { d: `Igual que ${vs}`, gris: true };
    const cambio = anterior ? `${Math.abs(Math.round(((valor - anterior) / anterior) * 100))}%` : `$${miles(Math.abs(valor - anterior))}`;
    return { d: `${valor > anterior ? '▲' : '▼'} ${cambio} vs ${vs}`, malo: valor < anterior };
  };
  const difNota = k.nota.valor !== null && k.nota.anterior !== null ? k.nota.valor - k.nota.anterior : null;
  const opiniones = `${k.nota.opiniones} ${k.nota.opiniones === 1 ? 'opinión' : 'opiniones'}`;
  const kpis = [
    { t: 'Ingreso mensual', v: k.ingreso_mensual.valor, f: PESOS, ...variacionPesos(k.ingreso_mensual.valor, k.ingreso_mensual.anterior) },
    { t: mes ? 'Cobrado del mes' : 'Cobrado', v: k.cobrado.valor, f: PESOS, d: pct === null ? 'Sin cobros que tocaran' : `${pct}% de lo esperado`, malo: pct !== null && pct < 100, gris: pct === null },
    { t: 'Clientes con plan', v: k.clientes.valor, d: nuevos === 0 ? `Igual que ${vs}` : nuevos > 0 ? `▲ ${nuevos} ${nuevos === 1 ? 'nuevo' : 'nuevos'}` : `▼ ${-nuevos} menos`, malo: nuevos < 0, gris: nuevos === 0 },
    { t: 'Cancelaciones', v: k.cancelaciones.valor, d: k.cancelaciones.valor === 0 ? `Ninguna ${enPeriodo}` : tasa === null ? 'Sin planes al inicio' : `${tasa.toFixed(1).replace('.', ',')}% de los planes`, gris: true },
    { t: 'Nota de visitas', v: k.nota.valor ?? '—', f: '0.0', gris: difNota === null || Math.abs(difNota) < 0.05, malo: difNota !== null && difNota < 0,
      d: k.nota.valor === null ? 'Sin opiniones aún' : difNota === null || Math.abs(difNota) < 0.05 ? opiniones : `${difNota > 0 ? '▲' : '▼'} ${Math.abs(difNota).toFixed(1).replace('.', ',')} · ${opiniones}` },
  ];
  kpis.forEach((x, i) => {
    const c1 = 1 + i * 2, c2 = c1 + 1;
    r.mergeCells(4, c1, 4, c2);
    r.mergeCells(5, c1, 6, c2);
    r.mergeCells(7, c1, 7, c2);
    const t = r.getCell(4, c1), v = r.getCell(5, c1), de = r.getCell(7, c1);
    t.value = x.t.toUpperCase();
    t.font = { size: 9, color: { argb: GRIS } };
    v.value = x.v;
    if (x.f && typeof x.v === 'number') v.numFmt = x.f;
    v.font = { bold: true, size: 20 };
    v.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    de.value = x.d;
    de.font = { size: 9, color: { argb: x.gris ? GRIS : x.malo ? ROJO : VERDE } };
    [t, de].forEach((c) => { c.alignment = { horizontal: 'left', indent: 1, vertical: 'middle' }; });
    for (let fila = 4; fila <= 7; fila++) {
      for (const col of [c1, c2]) {
        const c = r.getCell(fila, col);
        relleno(c, CREMA);
        c.border = { left: col === c1 ? { style: 'thick', color: { argb: AMBAR } } : undefined, right: { style: 'thin', color: { argb: 'FFFFFFFF' } } };
      }
    }
  });
  r.getRow(5).height = 18;
  r.getRow(6).height = 18;

  // Ingresos por mes (A9:F22): esperado vs cobrado con barras dentro de la celda
  const encabezado = (fila, c1, c2, texto) => {
    r.mergeCells(fila, c1, fila, c2);
    const c = r.getCell(fila, c1);
    c.value = texto;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', indent: 1 };
    relleno(c, VERDE);
  };
  const subtitulos = (fila, cols) => cols.forEach(([col, texto, derecha]) => {
    const c = r.getCell(fila, col);
    c.value = texto;
    c.font = { bold: true, size: 10 };
    c.alignment = { horizontal: derecha ? 'right' : 'left', indent: derecha ? 0 : 1 };
    relleno(c, VERDE_CLARO);
  });
  encabezado(9, 1, 6, 'Ingresos por mes: esperado vs cobrado');
  r.mergeCells(10, 4, 10, 5);
  subtitulos(10, [[1, 'Mes'], [2, 'Esperado', true], [3, 'Cobrado', true], [4, 'Cobrado (barra)'], [6, '% cobrado', true]]);
  d.meses.forEach((m, i) => {
    const fila = 11 + i;
    r.getCell(fila, 1).value = `${m.etiqueta} ${m.mes.slice(0, 4)}`;
    r.getCell(fila, 1).alignment = { indent: 1 };
    r.getCell(fila, 2).value = m.esperado;
    r.getCell(fila, 3).value = m.cobrado;
    r.mergeCells(fila, 4, fila, 5);
    r.getCell(fila, 4).value = m.cobrado;
    r.getCell(fila, 4).numFmt = ';;;'; // solo la barra, sin el número repetido
    r.getCell(fila, 6).value = { formula: `IF(B${fila}=0,"",C${fila}/B${fila})`, result: m.esperado ? m.cobrado / m.esperado : '' };
    r.getCell(fila, 6).numFmt = '0%';
    [2, 3].forEach((c) => { r.getCell(fila, c).numFmt = PESOS; });
    if (m.esperado && m.cobrado < m.esperado) r.getCell(fila, 6).font = { color: { argb: ROJO } };
  });
  const finMeses = 10 + d.meses.length;
  r.addConditionalFormatting({
    ref: `D11:D${finMeses}`,
    rules: [{ type: 'dataBar', gradient: false, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: AMBAR } }],
  });
  r.addConditionalFormatting({
    ref: `B11:B${finMeses}`,
    rules: [{ type: 'dataBar', gradient: false, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: BEIGE } }],
  });
  const total = finMeses + 1;
  r.getCell(total, 1).value = 'Total 12 meses';
  r.getCell(total, 2).value = { formula: `SUM(B11:B${finMeses})`, result: d.meses.reduce((a, m) => a + m.esperado, 0) };
  r.getCell(total, 3).value = { formula: `SUM(C11:C${finMeses})`, result: d.meses.reduce((a, m) => a + m.cobrado, 0) };
  r.getCell(total, 6).value = { formula: `IF(B${total}=0,"",C${total}/B${total})` };
  r.getCell(total, 6).numFmt = '0%';
  [1, 2, 3, 4, 5, 6].forEach((c) => {
    const x = r.getCell(total, c);
    x.font = { bold: true };
    x.border = { top: { style: 'medium', color: { argb: VERDE } } };
    if (c === 2 || c === 3) x.numFmt = PESOS;
  });
  r.getCell(total, 1).alignment = { indent: 1 };

  // Clientes en riesgo (G9:J...)
  encabezado(9, 7, 10, 'Ingreso en riesgo');
  subtitulos(10, [[7, 'Cliente'], [8, 'Motivo'], [10, '$/mes', true]]);
  r.mergeCells(10, 8, 10, 9);
  let fila = 11;
  const riesgo = d.riesgo.slice(0, 8);
  if (!riesgo.length) {
    r.mergeCells(fila, 7, fila, 10);
    r.getCell(fila, 7).value = 'Sin pagos pendientes ni planes por vencer';
    r.getCell(fila, 7).font = { color: { argb: GRIS }, italic: true };
    fila++;
  }
  riesgo.forEach((x) => {
    r.mergeCells(fila, 8, fila, 9);
    r.getCell(fila, 7).value = x.cliente;
    r.getCell(fila, 8).value = x.motivo;
    r.getCell(fila, 8).font = { color: { argb: x.tipo === 'pago' ? ROJO : NARANJO } };
    r.getCell(fila, 10).value = x.monto;
    r.getCell(fila, 10).numFmt = PESOS;
    fila++;
  });
  if (d.riesgo.length > riesgo.length) {
    r.getCell(fila, 7).value = `y ${d.riesgo.length - riesgo.length} más`;
    r.getCell(fila, 7).font = { color: { argb: GRIS }, italic: true };
    fila++;
  }
  r.getCell(fila, 7).value = 'Total';
  r.getCell(fila, 10).value = d.riesgo.reduce((a, x) => a + x.monto, 0);
  r.getCell(fila, 10).numFmt = PESOS;
  [7, 8, 9, 10].forEach((c) => {
    r.getCell(fila, c).font = { bold: true };
    r.getCell(fila, c).border = { top: { style: 'medium', color: { argb: VERDE } } };
  });

  // Técnicos
  fila += 2;
  encabezado(fila, 7, 10, 'Técnicos');
  subtitulos(fila + 1, [[7, 'Técnico'], [8, 'Visitas', true], [9, 'A tiempo', true], [10, 'Nota', true]]);
  fila += 2;
  if (!d.tecnicos.length) {
    r.mergeCells(fila, 7, fila, 10);
    r.getCell(fila, 7).value = 'Sin visitas en el periodo';
    r.getCell(fila, 7).font = { color: { argb: GRIS }, italic: true };
    fila++;
  }
  d.tecnicos.forEach((t) => {
    r.getCell(fila, 7).value = t.nombre;
    r.getCell(fila, 8).value = t.visitas;
    r.getCell(fila, 9).value = t.visitas ? t.a_tiempo / t.visitas : null;
    r.getCell(fila, 9).numFmt = '0%';
    r.getCell(fila, 10).value = t.nota ?? '—';
    if (t.nota !== null) r.getCell(fila, 10).numFmt = '0.0';
    r.getCell(fila, 10).alignment = { horizontal: 'right' };
    fila++;
  });

  // Cómo pagan y lo que dicen los números (debajo de ingresos)
  let f2 = total + 2;
  encabezado(f2, 1, 6, 'Cómo pagan');
  subtitulos(f2 + 1, [[1, 'Medio'], [2, 'Pagos', true], [3, 'Monto', true], [4, '% de los pagos', true]]);
  f2 += 2;
  const totalPagos = d.medios.reduce((a, m) => a + m.n, 0);
  if (!d.medios.length) {
    r.getCell(f2, 1).value = 'Sin pagos en el periodo';
    r.getCell(f2, 1).font = { color: { argb: GRIS }, italic: true };
    f2++;
  }
  d.medios.forEach((m) => {
    r.getCell(f2, 1).value = MEDIO[m.medio] ?? m.medio;
    r.getCell(f2, 1).alignment = { indent: 1 };
    r.getCell(f2, 2).value = m.n;
    r.getCell(f2, 3).value = m.monto;
    r.getCell(f2, 3).numFmt = PESOS;
    r.getCell(f2, 4).value = totalPagos ? m.n / totalPagos : 0;
    r.getCell(f2, 4).numFmt = '0%';
    f2++;
  });

  f2 += 1;
  encabezado(f2, 1, 10, 'Lo que dicen los números');
  f2++;
  const h = d.hallazgos;
  const notas = [];
  if (h.sin_tarjeta) notas.push(`${h.sin_tarjeta} de ${h.vigentes} ${h.vigentes === 1 ? 'plan paga' : h.sin_tarjeta === 1 ? 'planes paga' : 'planes pagan'} a mano: con tarjeta, el cobro llega solo.`);
  const fin = h.equipos.reduce((a, e) => a + e.n, 0);
  if (fin) notas.push(`${fin} ${fin === 1 ? 'equipo termina' : 'equipos terminan'} su vida útil en los próximos 6 meses (${h.equipos.map((e) => `${e.n} ${e.n === 1 ? EQUIPO_UNO[e.tipo] ?? e.tipo : (TIPO_EQUIPO[e.tipo] ?? e.tipo).toLowerCase()}`).join(', ')}): ofrecer el cambio.`);
  if (h.sin_plan) notas.push(`${h.sin_plan} ${h.sin_plan === 1 ? 'instalación no tiene' : 'instalaciones no tienen'} plan${h.plan_mensual ? `: con el plan más barato serían $${miles(h.sin_plan * h.plan_mensual)} más al mes` : ''}.`);
  if (!notas.length) notas.push('Todo en orden: no hay cobros manuales, equipos por cambiar ni instalaciones sin plan.');
  notas.forEach((t) => {
    r.mergeCells(f2, 1, f2, 10);
    r.getCell(f2, 1).value = `•  ${t}`;
    r.getCell(f2, 1).alignment = { indent: 1, wrapText: true, vertical: 'middle' };
    r.getRow(f2).height = 22;
    f2++;
  });
  r.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

  // ---------- Hojas con la tabla completa ----------
  hojaTabla(libro, 'Ingresos', [
    { t: 'Mes', k: 'mes', w: 14 }, { t: 'Esperado', k: 'esperado', f: PESOS }, { t: 'Cobrado', k: 'cobrado', f: PESOS },
    { t: '% cobrado', k: 'pct', f: '0%', w: 12 }, { t: 'Ingreso mensual', k: 'ingreso_mensual', f: PESOS, w: 18 },
    { t: 'Clientes con plan', k: 'clientes', w: 18 }, { t: 'Cancelaciones', k: 'bajas', w: 15 }, { t: 'Nota de visitas', k: 'nota', f: '0.0', w: 16 },
  ], d.meses.map((m) => ({ ...m, mes: `${m.etiqueta} ${m.mes.slice(0, 4)}`, pct: m.esperado ? m.cobrado / m.esperado : null })));

  const [pagos, clientes, mantenciones, equipos] = await Promise.all([
    pool.query(
      `SELECT p.fecha_pago, c.nombre AS cliente, coalesce(i.nombre, i.codigo) AS instalacion, p.periodo, p.medio_pago, p.estado, p.monto, p.nro_boleta
       FROM pagos p JOIN suscripciones s ON s.id = p.suscripcion_id JOIN instalaciones i ON i.id = s.instalacion_id JOIN clientes c ON c.id = i.cliente_id
       WHERE coalesce(p.fecha_pago, p.created_at) >= ($1::date::timestamp AT TIME ZONE 'America/Santiago')
       ORDER BY coalesce(p.fecha_pago, p.created_at) DESC`, [d.desde]),
    pool.query(
      `SELECT c.nombre, c.rut, c.telefono, c.email,
              (SELECT count(*) FROM instalaciones i WHERE i.cliente_id = c.id AND i.activa)::int AS instalaciones,
              (SELECT count(*) FROM suscripciones s JOIN instalaciones i ON i.id = s.instalacion_id WHERE i.cliente_id = c.id AND s.estado = 'vigente')::int AS planes,
              (SELECT coalesce(sum(s.monto_pactado / fn_meses_periodo(s.frecuencia_pago)), 0) FROM suscripciones s JOIN instalaciones i ON i.id = s.instalacion_id
                 WHERE i.cliente_id = c.id AND s.estado = 'vigente')::int AS mensual,
              EXISTS (SELECT 1 FROM tarjetas t WHERE t.cliente_id = c.id AND t.estado = 'activa') AS tarjeta,
              c.created_at
       FROM clientes c WHERE c.activo ORDER BY c.nombre`),
    pool.query(
      `SELECT m.fecha_programada, m.fecha_realizada, m.tipo, m.estado, c.nombre AS cliente, coalesce(i.nombre, i.codigo) AS instalacion,
              t.nombre AS tecnico, m.calificacion_cliente AS nota
       FROM mantenciones m JOIN instalaciones i ON i.id = m.instalacion_id JOIN clientes c ON c.id = i.cliente_id
       LEFT JOIN tecnicos t ON t.id = m.tecnico_id
       WHERE coalesce(m.fecha_realizada, m.fecha_programada) >= $1
       ORDER BY coalesce(m.fecha_realizada, m.fecha_programada) DESC`, [d.desde]),
    pool.query(
      `SELECT c.nombre AS cliente, coalesce(i.nombre, i.codigo) AS instalacion, e.tipo, e.marca, e.modelo, e.cantidad,
              e.fecha_instalacion, e.garantia_hasta,
              CASE WHEN e.vida_util_anios IS NOT NULL AND e.fecha_instalacion IS NOT NULL
                   THEN (e.fecha_instalacion + make_interval(years => e.vida_util_anios))::date END AS fin_vida
       FROM equipos e JOIN instalaciones i ON i.id = e.instalacion_id JOIN clientes c ON c.id = i.cliente_id
       WHERE e.activo AND i.activa ORDER BY c.nombre, instalacion, e.tipo`),
  ]);

  hojaTabla(libro, 'Pagos', [
    { t: 'Fecha de pago', k: 'fecha_pago', f: 'dd-mm-yyyy', w: 14 }, { t: 'Cliente', k: 'cliente', w: 28 }, { t: 'Instalación', k: 'instalacion', w: 24 },
    { t: 'Mes que paga', k: 'periodo', f: 'mmm yyyy', w: 14 }, { t: 'Medio', k: 'medio_pago', w: 14 }, { t: 'Estado', k: 'estado', w: 12 },
    { t: 'Monto', k: 'monto', f: PESOS, w: 12 }, { t: 'Boleta', k: 'nro_boleta', w: 12 },
  ], pagos.rows.map((p) => ({ ...p, fecha_pago: p.fecha_pago ? new Date(p.fecha_pago) : null, periodo: fecha(p.periodo),
    medio_pago: MEDIO[p.medio_pago] ?? p.medio_pago, estado: ESTADO_PAGO[p.estado] ?? p.estado })));

  hojaTabla(libro, 'Clientes', [
    { t: 'Cliente', k: 'nombre', w: 28 }, { t: 'RUT', k: 'rut', w: 14 }, { t: 'Teléfono', k: 'telefono', w: 16 }, { t: 'Correo', k: 'email', w: 30 },
    { t: 'Instalaciones', k: 'instalaciones', w: 14 }, { t: 'Planes vigentes', k: 'planes', w: 15 }, { t: 'Valor mensual', k: 'mensual', f: PESOS, w: 15 },
    { t: 'Tarjeta guardada', k: 'tarjeta', w: 16 }, { t: 'Cliente desde', k: 'created_at', f: 'dd-mm-yyyy', w: 14 },
  ], clientes.rows.map((c) => ({ ...c, tarjeta: c.tarjeta ? 'Sí' : 'No', created_at: c.created_at ? new Date(c.created_at) : null })));

  hojaTabla(libro, 'Mantenciones', [
    { t: 'Agendada para', k: 'fecha_programada', f: 'dd-mm-yyyy', w: 14 }, { t: 'Realizada', k: 'fecha_realizada', f: 'dd-mm-yyyy', w: 14 },
    { t: 'Tipo', k: 'tipo', w: 14 }, { t: 'Estado', k: 'estado', w: 12 }, { t: 'Cliente', k: 'cliente', w: 28 }, { t: 'Instalación', k: 'instalacion', w: 24 },
    { t: 'Técnico', k: 'tecnico', w: 20 }, { t: 'Nota del cliente', k: 'nota', w: 16 },
  ], mantenciones.rows.map((m) => ({ ...m, fecha_programada: fecha(m.fecha_programada), fecha_realizada: fecha(m.fecha_realizada),
    tipo: TIPO_MANT[m.tipo] ?? m.tipo, estado: ESTADO_MANT[m.estado] ?? m.estado })));

  hojaTabla(libro, 'Equipos', [
    { t: 'Cliente', k: 'cliente', w: 28 }, { t: 'Instalación', k: 'instalacion', w: 24 }, { t: 'Tipo', k: 'tipo', w: 14 }, { t: 'Marca', k: 'marca', w: 16 },
    { t: 'Modelo', k: 'modelo', w: 18 }, { t: 'Cantidad', k: 'cantidad', w: 10 }, { t: 'Instalado', k: 'fecha_instalacion', f: 'dd-mm-yyyy', w: 13 },
    { t: 'Garantía hasta', k: 'garantia_hasta', f: 'dd-mm-yyyy', w: 15 }, { t: 'Fin de vida útil', k: 'fin_vida', f: 'dd-mm-yyyy', w: 16 },
  ], equipos.rows.map((e) => ({ ...e, tipo: TIPO_EQUIPO[e.tipo] ?? e.tipo, fecha_instalacion: fecha(e.fecha_instalacion),
    garantia_hasta: fecha(e.garantia_hasta), fin_vida: fecha(e.fin_vida) })));

  const nombre = `Syntia_Reporte_${d.nombre.split(' ').map((p) => (p === 'a' ? p : p[0].toUpperCase() + p.slice(1))).join('_')}.xlsx`;
  return { buffer: await libro.xlsx.writeBuffer(), nombre };
}
