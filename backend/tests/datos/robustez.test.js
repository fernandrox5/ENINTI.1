// CP-ROB · Robustez (OWASP A03 inyección, A04 diseño inseguro, A07 autenticación):
//   - inyección SQL en búsquedas, filtros, IDs de la URL, formularios y el ingreso: nunca rompe (500) ni filtra datos
//   - límites de los datos: largo de textos, rangos de números (vida útil, cantidades, montos) y fechas válidas
//   - tamaño de lo que se envía
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { levantar, ADMIN } from '../comun.js';

vi.mock('@supabase/server/core', () => ({
  verifyCredentials: async ({ token }) => ({ data: { userClaims: { id: token } }, error: null }),
  createAdminClient: () => ({}),
  createContextClient: () => ({
    auth: { signInWithPassword: async () => ({ data: {}, error: { code: 'invalid_credentials' } }) },
  }),
}));
vi.mock('../../src/services/correo.js', async (o) => ({ ...(await o()), enviarCorreo: async () => ({}) }));

let t, instalacion, totalClientes;
// RUT con su dígito verificador correcto
const rut = (cuerpo) => {
  let suma = 0, m = 2;
  for (const d of String(cuerpo).split('').reverse()) { suma += Number(d) * m; m = m === 7 ? 2 : m + 1; }
  const dv = 11 - (suma % 11);
  return `${cuerpo}-${dv === 11 ? '0' : dv === 10 ? 'K' : dv}`;
};

const INYECCIONES = [
  "' OR '1'='1", "' OR 1=1 --", "1; DROP TABLE clientes; --", "'; DELETE FROM pagos; --",
  "\" OR \"\"=\"", "1' UNION SELECT email, password FROM auth.users --", "%' AND pg_sleep(5) --", "\\'; --", '${7*7}', '<script>alert(1)</script>',
];

beforeAll(async () => {
  t = await levantar({ puerto: 55441 });
  instalacion = (await t.base.db.query('select id from instalaciones order by id limit 1')).rows[0].id;
  totalClientes = (await t.base.db.query('select count(*)::int as n from clientes')).rows[0].n;
}, 60000);
afterAll(async () => t?.cerrar());

describe('CP-ROB · Inyección SQL', () => {
  it('CP-ROB-01 · Búsquedas con código SQL no rompen nada ni muestran datos de más', async () => {
    const rutas = ['/api/admin/clientes', '/api/admin/instalaciones', '/api/admin/pagos', '/api/admin/suscripciones', '/api/admin/solicitudes'];
    for (const ruta of rutas) {
      for (const q of INYECCIONES) {
        const r = await t.como(ADMIN).get(`${ruta}?q=${encodeURIComponent(q)}`);
        expect(r.status, `${ruta} con "${q}"`).toBe(200);
        const lista = r.body.clientes ?? r.body.instalaciones ?? r.body.pagos ?? r.body.suscripciones ?? r.body.solicitudes;
        expect(lista, `${ruta} con "${q}" no debe devolver todo`).toHaveLength(0);
      }
    }
  }, 60000);

  it('CP-ROB-02 · Filtros manipulados se ignoran (no se ejecutan)', async () => {
    const pruebas = [
      '/api/admin/clientes?localidades=1;DROP TABLE clientes&plan=con_plan\'--&pago=x&portal=1 OR 1=1&estado=\' OR 1=1',
      '/api/admin/instalaciones?plan=al_dia) OR (1=1&localidades=1 OR 1=1&sistema=on_grid\'--&tecnico=1;--',
      '/api/admin/pagos?medio=efectivo\'--&estado=pagado) OR (1=1&boleta=\'&monto_min=1 OR 1=1&mes=2026-11\'--',
      '/api/admin/suscripciones?plan=1) OR (1=1&vista=\'; DROP TABLE x;--&cliente=1 OR 1=1',
      '/api/admin/solicitudes?tipo=emergencia\'--&canal=telefono) OR (1=1&recibida=\'&vista=x\'--',
    ];
    for (const ruta of pruebas) {
      const r = await t.como(ADMIN).get(encodeURI(ruta));
      expect([200, 400], ruta).toContain(r.status);
    }
    expect((await t.base.db.query('select count(*)::int as n from clientes')).rows[0].n).toBe(totalClientes);
  }, 60000);

  it('CP-ROB-03 · IDs de la URL con código SQL responden 404, no muestran otro registro', async () => {
    for (const id of ['1 OR 1=1', "1'--", '1;DROP TABLE clientes', '-1', '0x1', '1e3']) {
      for (const base of ['/api/admin/clientes/', '/api/admin/instalaciones/', '/api/admin/mantenciones/', '/api/admin/solicitudes/']) {
        const r = await t.como(ADMIN).get(base + encodeURIComponent(id));
        expect([400, 404], `${base}${id}`).toContain(r.status);
      }
    }
  });

  it('CP-ROB-04 · Un nombre con código SQL se guarda como texto, tal cual', async () => {
    const nombre = "Robert'); DROP TABLE clientes; --";
    const r = await t.como(ADMIN).post('/api/admin/clientes', { nombre, rut: rut(23456789) });
    expect(r.status).toBe(201);
    const ficha = await t.como(ADMIN).get(`/api/admin/clientes/${r.body.id}`);
    expect(ficha.body.nombre).toBe(nombre);
    expect((await t.base.db.query('select count(*)::int as n from clientes')).rows[0].n).toBe(totalClientes + 1);
  });

  it('CP-ROB-05 · El ingreso con código SQL en el correo o la contraseña no abre sesión', async () => {
    for (const correo of ["' OR 1=1 --", "admin@pruebas.test' --", "admin@pruebas.test'; DELETE FROM perfiles;--"]) {
      const r = await request(t.app).post('/api/auth/login').send({ correo, password: "' OR '1'='1" });
      expect([400, 401, 429], correo).toContain(r.status);
      expect(r.body.token).toBeUndefined();
    }
    expect((await t.base.db.query('select count(*)::int as n from perfiles')).rows[0].n).toBeGreaterThan(0);
  });
});

describe('CP-ROB · Límites de los datos', () => {
  const equipo = (cambios) => t.como(ADMIN).post(`/api/admin/instalaciones/${instalacion}/equipos`, { tipo: 'bateria', marca: 'Prueba', cantidad: 1, ...cambios });

  it('CP-ROB-06 · La vida útil de un equipo no puede ser 255 años (máximo 50)', async () => {
    const r = await equipo({ vida_util_anios: 255 });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('vida útil');
    expect((await equipo({ vida_util_anios: 0 })).status).toBe(400);
    expect((await equipo({ vida_util_anios: 15 })).status).toBe(201);
  });

  it('CP-ROB-07 · Cantidades, potencias y capacidades fuera de rango se rechazan', async () => {
    expect((await equipo({ cantidad: 999999 })).status).toBe(400);
    expect((await equipo({ cantidad: -3 })).status).toBe(400);
    expect((await equipo({ potencia_unitaria_w: 5000000 })).status).toBe(400);
    expect((await equipo({ capacidad_kwh: 'mucho' })).status).toBe(400);
  });

  it('CP-ROB-08 · Fechas imposibles o fuera de rango se rechazan', async () => {
    expect((await equipo({ fecha_instalacion: '3000-01-01' })).status).toBe(400);
    expect((await equipo({ fecha_instalacion: '1850-05-01' })).status).toBe(400);
    expect((await equipo({ garantia_hasta: '2026-02-30' })).status).toBe(400);
  });

  it('CP-ROB-09 · Correo de más de 60 caracteres y nombre de más de 120 se rechazan', async () => {
    const largo = `${'a'.repeat(55)}@empresa.cl`;
    let r = await t.como(ADMIN).post('/api/admin/clientes', { nombre: 'Cliente Largo', rut: rut(23456790), email: largo });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('correo');
    r = await t.como(ADMIN).post('/api/admin/clientes', { nombre: 'N'.repeat(121), rut: rut(23456791) });
    expect(r.status).toBe(400);
    r = await t.como(ADMIN).post('/api/admin/clientes', { nombre: 'Teléfono largo', rut: rut(23456792), telefono: '9'.repeat(40) });
    expect(r.status).toBe(400);
  });

  it('CP-ROB-10 · Montos absurdos se rechazan', async () => {
    const r = await t.como(ADMIN).post('/api/admin/pagos', { suscripcion_id: 1, periodos: ['2026-11-01'], monto_periodo: 1e12, medio_pago: 'efectivo', fecha_pago: '2026-11-29' });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('monto');
  });

  it('CP-ROB-11 · Cualquier texto de más de 5.000 caracteres se rechaza', async () => {
    const r = await t.como(ADMIN).post('/api/admin/clientes', { nombre: 'Notas largas', rut: rut(23456793), notas: 'x'.repeat(6000) });
    expect(r.status).toBe(400);
  });

  it('CP-ROB-12 · Una búsqueda de más de 100 caracteres se rechaza', async () => {
    expect((await t.como(ADMIN).get(`/api/admin/clientes?q=${'a'.repeat(150)}`)).status).toBe(400);
  });

  it('CP-ROB-13 · Un envío de más de 200 KB se rechaza (413) y una contraseña de 10.000 caracteres también', async () => {
    const r = await t.como(ADMIN).post('/api/admin/clientes', { nombre: 'Grande', datos: 'x'.repeat(300 * 1024) });
    expect(r.status).toBe(413);
    const l = await request(t.app).post('/api/auth/login').send({ correo: 'admin@pruebas.test', password: 'x'.repeat(10000) });
    expect(l.status).toBe(400);
  });
});

describe('CP-ROB · Encabezados de seguridad', () => {
  it('CP-ROB-14 · La API no revela su tecnología y pide al navegador no adivinar tipos ni enmarcarla', async () => {
    const r = await request(t.app).get('/api/health');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
  });
});
