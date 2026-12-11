// CP-EQU · Módulo Equipos: % de vida útil usada, estado (operativo, revisar, cambiar, retirado, sin datos),
// filtros, Excel y búsquedas con código SQL. Fecha del sistema: 30-11-2026.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { levantar, ADMIN, mockSupabase } from '../comun.js';

vi.mock('@supabase/server/core', () => mockSupabase());
vi.mock('../../src/services/correo.js', async (o) => ({ ...(await o()), enviarCorreo: async () => ({}) }));

let t;
const buscar = async (params = '') => (await t.como(ADMIN).get(`/api/admin/equipos?q=EQPRUEBA${params}`)).body;
const por = (lista, modelo) => lista.find((e) => e.modelo === modelo);

beforeAll(async () => {
  t = await levantar({ puerto: 55443 });
  await t.base.db.exec(`
    insert into equipos (instalacion_id, tipo, marca, modelo, cantidad, fecha_instalacion, vida_util_anios, garantia_hasta, activo, fecha_retiro, motivo_retiro)
    select i.id, v.tipo::tipo_equipo, 'EQPRUEBA', v.modelo, 1, v.fecha::date, v.vida, v.garantia::date, v.activo,
           case when v.activo then null else '2020-01-01'::date end, case when v.activo then null else 'Prueba' end
    from (select id from instalaciones where activa order by id limit 1) i,
    (values ('panel', 'cumplida', '2016-11-30', 10, null, true),
            ('inversor', 'por-cumplir', '2016-12-30', 10, '2027-12-31', true),
            ('bateria', 'mitad', '2021-11-30', 10, '2025-01-01', true),
            ('medidor', 'sin-vida', '2024-01-01', null, null, true),
            ('panel', 'retirado', '2010-01-01', 10, null, false)) as v(tipo, modelo, fecha, vida, garantia, activo);`);
}, 60000);
afterAll(async () => t?.cerrar());

describe('CP-EQU · Vida útil de los equipos', () => {
  it('CP-EQU-01 · El % de vida usada y el estado salen de la fecha de instalación y los años de vida útil', async () => {
    const { equipos } = await buscar('&estado=operativo,revisar,cambiar,retirado,sin_datos');
    expect(por(equipos, 'cumplida')).toMatchObject({ pct: 100, estado: 'cambiar' });
    expect(por(equipos, 'por-cumplir')).toMatchObject({ estado: 'revisar' });
    expect(por(equipos, 'por-cumplir').pct).toBeGreaterThanOrEqual(99);
    expect(por(equipos, 'mitad')).toMatchObject({ pct: 50, estado: 'operativo', garantia: 'vencida' });
    expect(por(equipos, 'sin-vida')).toMatchObject({ pct: null, estado: 'sin_datos' });
    expect(por(equipos, 'retirado')).toMatchObject({ estado: 'retirado' });
  });

  it('CP-EQU-02 · Los que hay que cambiar aparecen primero y los retirados no se muestran por defecto', async () => {
    const { equipos } = await buscar();
    expect(equipos[0].modelo).toBe('cumplida');
    expect(por(equipos, 'retirado')).toBeUndefined();
  });

  it('CP-EQU-03 · Filtros por estado, tipo y garantía', async () => {
    expect((await buscar('&estado=cambiar')).equipos.map((e) => e.modelo)).toEqual(['cumplida']);
    expect((await buscar('&tipo=bateria')).equipos.map((e) => e.modelo)).toEqual(['mitad']);
    expect((await buscar('&garantia=vigente')).equipos.map((e) => e.modelo)).toEqual(['por-cumplir']);
  });

  it('CP-EQU-04 · El resumen cuenta todos los equipos por estado', async () => {
    const { resumen } = await buscar();
    expect(resumen.cambiar).toBeGreaterThanOrEqual(1);
    expect(resumen.revisar).toBeGreaterThanOrEqual(1);
    expect(resumen.retirado).toBeGreaterThanOrEqual(1);
  });

  it('CP-EQU-05 · El Excel se descarga con los mismos filtros', async () => {
    const r = await t.como(ADMIN).get('/api/admin/equipos/excel?q=EQPRUEBA&estado=cambiar').buffer(true).parse((res, cb) => {
      const partes = []; res.on('data', (c) => partes.push(c)); res.on('end', () => cb(null, Buffer.concat(partes)));
    });
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toContain('Syntia_Equipos_');
    const ExcelJS = (await import('exceljs')).default;
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(r.body);
    const h = libro.getWorksheet('Equipos');
    expect(h.rowCount).toBe(2);
    expect(h.getRow(2).getCell(14).value).toBe('Cambiar');
    expect(h.getRow(2).getCell(13).value).toBe(1);
  });

  it('CP-EQU-06 · Búsquedas y filtros con código SQL no rompen nada', async () => {
    for (const q of ["' OR 1=1 --", "x'; DROP TABLE equipos; --"]) {
      const r = await t.como(ADMIN).get(`/api/admin/equipos?q=${encodeURIComponent(q)}&estado=cambiar'--&tipo=panel) OR (1=1&localidades=1;DROP`);
      expect(r.status).toBe(200);
      expect(r.body.equipos).toHaveLength(0);
    }
    expect((await t.base.db.query("select count(*)::int as n from equipos where marca = 'EQPRUEBA'")).rows[0].n).toBe(5);
  });
});
