// Instalación agendada (script 12): con fecha de hoy o futura se agenda la visita de instalación y le
// llega al técnico; con fecha pasada solo se registra si se confirma que ya está hecha. Mientras no esté
// hecha, el cliente la ve como "Instalación agendada" y no puede contratar plan. Al enviar el informe,
// la instalación queda con la fecha real. Fecha de corte: 30-11-2026.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { levantar, ADMIN, mockSupabase } from '../comun.js';

vi.mock('@supabase/server/core', () => mockSupabase());
vi.mock('../../src/services/correo.js', async (o) => ({ ...(await o()), enviarCorreo: async () => ({}) }));

const OCHO = '00000000-0000-0000-0000-0000000c0008';
const TECNICO = '00000000-0000-0000-0000-0000000d0009';
let t, admin, tecnicoId, clienteId;
const uno = async (sql, p = []) => (await t.base.db.query(sql, p)).rows[0];

const alta = (instalacion, extra = {}) => admin.post('/api/admin/instalaciones/alta', {
  cliente: { id: clienteId }, instalacion: { direccion: 'Calle Nueva 456', instalada_por_eninti: true, ...instalacion }, equipos: [], invitar: false, ...extra,
});

beforeAll(async () => {
  t = await levantar({ puerto: 55439 });
  admin = t.como(ADMIN);
  await t.base.db.exec(`
    insert into tecnicos (nombre, rut, email) values ('Técnico Instalador', '10000013-K', 'instalador@pruebas.test');
    insert into auth.users (id, email, email_confirmed_at) values
      ('${OCHO}', 'ocho@pruebas.test', now()), ('${TECNICO}', 'instalador@pruebas.test', now());`);
  tecnicoId = (await uno("select id from tecnicos where email = 'instalador@pruebas.test'")).id;
  clienteId = (await uno("select id from clientes where nombre = 'Cliente Ocho'")).id;
}, 60000);
afterAll(async () => t?.cerrar());

describe('Alta con fecha futura: se agenda la visita de instalación', () => {
  let r;
  beforeAll(async () => {
    r = await alta({ nombre: 'Casa Futura', fecha_instalacion: '2026-12-02', instalador_id: String(tecnicoId) }, { hora_visita: '10:00' });
  });

  it('crea la instalación y una visita de tipo instalación programada', async () => {
    expect(r.status).toBe(201);
    expect(r.body.visita).toMatchObject({ fecha_programada: '2026-12-02' });
    const m = await uno('select tipo::text, estado::text, fecha_programada::text, hora_inicio::text, tecnico_id, suscripcion_id from mantenciones where id = $1', [r.body.visita.id]);
    expect(m).toMatchObject({ tipo: 'instalacion', estado: 'programada', fecha_programada: '2026-12-02', hora_inicio: '10:00:00', tecnico_id: tecnicoId, suscripcion_id: null });
  });

  it('la visita le aparece al técnico en su panel', async () => {
    const v = (await t.como(TECNICO).get('/api/tecnico/visitas')).body;
    expect(v.programadas.map((x) => x.id)).toContain(r.body.visita.id);
  });

  it('el cliente la ve como instalación agendada y no puede contratar plan', async () => {
    const cli = t.como(OCHO);
    const inicio = (await cli.get('/api/portal/inicio')).body;
    const i = inicio.instalaciones.find((x) => x.id === r.body.instalacion_id);
    expect(i.por_instalar).toMatchObject({ id: r.body.visita.id, fecha_programada: '2026-12-02' });
    expect(i.proxima).toBeNull();
    expect(inicio.avisos.some((a) => a.tipo === 'instalacion')).toBe(true);
    expect(inicio.avisos.some((a) => a.tipo === 'sin_plan' && a.a.endsWith(`=${i.id}`))).toBe(false);
    const plan = await uno('select id from tipos_suscripcion where activo order by monto_clp limit 1');
    const c = await cli.post('/api/portal/planes/contratar', { tipo_suscripcion_id: plan.id, instalacion_id: i.id, acepto_condiciones: true, medio: 'flow' });
    expect(c.status).toBe(409);
    expect(c.body.error).toMatch(/cuando esté instalada/);
  });

  it('al reprogramar la visita, la instalación toma la nueva fecha', async () => {
    const p = await request(t.app).put(`/api/admin/mantenciones/${r.body.visita.id}`).set('Authorization', `Bearer ${ADMIN}`)
      .send({ fecha_programada: '2026-12-04', tecnico_id: tecnicoId });
    expect(p.status).toBe(200);
    expect((await uno('select fecha_instalacion::text from instalaciones where id = $1', [r.body.instalacion_id])).fecha_instalacion).toBe('2026-12-04');
  });

  it('al enviar el informe la instalación queda hecha en la fecha real y el cliente ya puede contratar', async () => {
    const inf = await t.como(TECNICO).post(`/api/tecnico/visitas/${r.body.visita.id}/informe`, { fecha_realizada: '2026-11-30', trabajo_realizado: 'Montaje de paneles e inversor' });
    expect(inf.status).toBe(200);
    const i = await uno('select fecha_instalacion::text, instalador_id from instalaciones where id = $1', [r.body.instalacion_id]);
    expect(i).toMatchObject({ fecha_instalacion: '2026-11-30', instalador_id: tecnicoId });
    const portal = (await t.como(OCHO).get('/api/portal/instalaciones')).body.find((x) => x.id === r.body.instalacion_id);
    expect(portal.por_instalar).toBeNull();
  });
});

describe('Alta con fecha pasada: solo se registra si se confirma', () => {
  it('sin confirmar, avisa que la fecha ya pasó y no crea nada', async () => {
    const antes = await uno('select count(*)::int n from instalaciones');
    const r = await alta({ nombre: 'Casa Pasada', fecha_instalacion: '2026-10-15' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/ya pasó/);
    expect((await uno('select count(*)::int n from instalaciones')).n).toBe(antes.n);
  });

  it('confirmando que ya está hecha, se registra sin visita', async () => {
    const r = await alta({ nombre: 'Casa Pasada', fecha_instalacion: '2026-10-15' }, { ya_realizada: true });
    expect(r.status).toBe(201);
    expect(r.body.visita).toBeNull();
    expect((await uno("select count(*)::int n from mantenciones where instalacion_id = $1", [r.body.instalacion_id])).n).toBe(0);
  });

  it('una instalación de terceros con fecha futura no agenda visita', async () => {
    const r = await alta({ nombre: 'Casa de Terceros', fecha_instalacion: '2026-12-10', instalada_por_eninti: false });
    expect(r.status).toBe(201);
    expect(r.body.visita).toBeNull();
  });
});

describe('Agendar desde el calendario', () => {
  it('no permite crear a mano una visita de tipo instalación', async () => {
    const i = await uno("select id from instalaciones where nombre = 'Casa Pasada'");
    const r = await admin.post('/api/admin/mantenciones', { instalacion_id: i.id, tipo: 'instalacion', fecha_programada: '2026-12-05' });
    expect(r.status).toBe(400);
  });
});

describe('Visita de instalación cancelada: la instalación sigue por instalar', () => {
  let r;
  const enviar = (ruta, body) => request(t.app).post(ruta).set('Authorization', `Bearer ${ADMIN}`).send(body);
  beforeAll(async () => {
    r = await alta({ nombre: 'Casa Cancelada', fecha_instalacion: '2026-12-15', instalador_id: String(tecnicoId) });
    await enviar(`/api/admin/mantenciones/${r.body.visita.id}/cancelar`, { motivo: 'El cliente pidió cambiar la fecha' });
  });

  it('queda sin instalar y el cliente la ve por reagendar, sin poder contratar plan', async () => {
    expect((await uno('select instalada from instalaciones where id = $1', [r.body.instalacion_id])).instalada).toBe(false);
    const inicio = (await t.como(OCHO).get('/api/portal/inicio')).body;
    const i = inicio.instalaciones.find((x) => x.id === r.body.instalacion_id);
    expect(i.por_instalar).toMatchObject({ id: null, fecha_programada: null });
    expect(inicio.avisos.some((a) => a.tipo === 'instalacion' && /reagendando/.test(a.texto))).toBe(true);
    const plan = await uno('select id from tipos_suscripcion where activo order by monto_clp limit 1');
    const c = await t.como(OCHO).post('/api/portal/planes/contratar', { tipo_suscripcion_id: plan.id, instalacion_id: i.id, acepto_condiciones: true, medio: 'flow' });
    expect(c.status).toBe(409);
  });

  it('ENINTI la reagenda desde el calendario (una sola visita de instalación a la vez)', async () => {
    const n = await admin.post('/api/admin/mantenciones', { instalacion_id: r.body.instalacion_id, tipo: 'instalacion', fecha_programada: '2026-12-20', tecnico_id: tecnicoId });
    expect(n.status).toBe(201);
    expect(n.body.en_plan).toBe(false);
    expect((await uno('select fecha_instalacion::text from instalaciones where id = $1', [r.body.instalacion_id])).fecha_instalacion).toBe('2026-12-20');
    const otra = await admin.post('/api/admin/mantenciones', { instalacion_id: r.body.instalacion_id, tipo: 'instalacion', fecha_programada: '2026-12-21' });
    expect(otra.status).toBe(409);
    // Con visita agendada no se puede confirmar a mano: se cierra con su informe
    expect((await enviar(`/api/admin/instalaciones/${r.body.instalacion_id}/instalada`, { fecha: '2026-11-30' })).status).toBe(409);
    await enviar(`/api/admin/mantenciones/${n.body.id}/cancelar`, { motivo: 'Lluvia' });
  });

  it('o confirma que ya está instalada, con su fecha', async () => {
    expect((await enviar(`/api/admin/instalaciones/${r.body.instalacion_id}/instalada`, { fecha: '2026-12-01' })).status).toBe(400);
    const ok = await enviar(`/api/admin/instalaciones/${r.body.instalacion_id}/instalada`, { fecha: '2026-11-29' });
    expect(ok.status).toBe(200);
    const i = await uno('select instalada, fecha_instalacion::text from instalaciones where id = $1', [r.body.instalacion_id]);
    expect(i).toMatchObject({ instalada: true, fecha_instalacion: '2026-11-29' });
    const portal = (await t.como(OCHO).get('/api/portal/instalaciones')).body.find((x) => x.id === r.body.instalacion_id);
    expect(portal.por_instalar).toBeNull();
  });
});
