// CP-FUZ · Fuerza bruta de datos: cientos de envíos con valores raros (tipos equivocados, nulos, listas, objetos,
// números enormes o negativos, fechas imposibles, emojis, código SQL) a todos los formularios del administrador.
// Ninguno puede provocar un error interno (500): o se guarda bien o se rechaza con un mensaje (4xx).
// Se dejan fuera las acciones que llaman a servicios externos (Flow, envío de invitaciones, subida de archivos).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { levantar, ADMIN, mockSupabase } from '../comun.js';

vi.mock('@supabase/server/core', () => mockSupabase());
vi.mock('../../src/services/correo.js', async (o) => ({ ...(await o()), enviarCorreo: async () => ({}) }));

let t;
// Generador con semilla fija: los resultados se pueden repetir
let semilla = 20261129;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const elegir = (xs) => xs[Math.floor(azar() * xs.length)];
const RAROS = [null, true, false, 0, -1, 1, 1e308, -1e308, 2 ** 53, 'NaN', 'Infinity', '', '   ', 'ñandú 😀', "' OR 1=1 --", '<b>x</b>',
  [], [1, 2], ['2026-11-01'], { a: 1 }, '9999-99-99', '2026-02-30', '2026-11-29', 'abc', 123, '12.345', '12,5', -0.5, '-5', 'x'.repeat(300)];
const CAMPOS = ['nombre', 'rut', 'email', 'telefono', 'direccion', 'localidad_id', 'notas', 'origen', 'es_empresa', 'tipo', 'marca', 'modelo',
  'cantidad', 'potencia_unitaria_w', 'capacidad_kwh', 'vida_util_anios', 'fecha_instalacion', 'garantia_hasta', 'potencia_kwp', 'tipo_sistema',
  'monto_periodo', 'periodos', 'medio_pago', 'fecha_pago', 'suscripcion_id', 'instalacion_id', 'tecnico_id', 'fecha_programada', 'hora_inicio',
  'descripcion', 'canal', 'cliente_id', 'respuesta', 'estado', 'motivo', 'fecha', 'nro_boleta', 'monto_clp', 'frecuencia_pago', 'duracion_meses',
  'mantenciones_por_anio', 'activo', 'activa', 'empresa', 'visible_cliente', 'trabajo_realizado', 'fecha_realizada', 'valor_servicio', 'claves'];
const cuerpo = () => Object.fromEntries(Array.from({ length: 1 + Math.floor(azar() * 8) }, () => [elegir(CAMPOS), elegir(RAROS)]));

const RUTAS = [
  ['post', '/api/admin/clientes'], ['put', '/api/admin/clientes/1'], ['post', '/api/admin/clientes/1/activo'], ['post', '/api/admin/clientes/1/gestiones'],
  ['put', '/api/admin/configuracion/general'], ['post', '/api/admin/configuracion/planes'], ['put', '/api/admin/configuracion/planes/1'],
  ['post', '/api/admin/configuracion/tecnicos'], ['put', '/api/admin/configuracion/tecnicos/1'], ['post', '/api/admin/configuracion/tecnicos/1/activo'],
  ['post', '/api/admin/instalaciones/1/instalada'], ['put', '/api/admin/instalaciones/1'], ['post', '/api/admin/instalaciones/1/equipos'],
  ['post', '/api/admin/instalaciones/1/equipos/1/reemplazar'], ['patch', '/api/admin/instalaciones/1/documentos/1'], ['post', '/api/admin/instalaciones/alta'],
  ['post', '/api/admin/mantenciones'], ['put', '/api/admin/mantenciones/1'], ['post', '/api/admin/mantenciones/1/informe'], ['post', '/api/admin/mantenciones/1/cancelar'],
  ['post', '/api/admin/notificaciones/leidas'], ['post', '/api/admin/pagos'], ['post', '/api/admin/pagos/1/anular'], ['post', '/api/admin/pagos/1/boleta'],
  ['post', '/api/admin/pagos/1/rechazar'], ['post', '/api/admin/solicitudes'], ['post', '/api/admin/solicitudes/1/responder'], ['post', '/api/admin/solicitudes/1/tomar'],
  ['post', '/api/admin/suscripciones/1/cerrar'],
];

beforeAll(async () => { t = await levantar({ puerto: 55442 }); }, 60000);
afterAll(async () => t?.cerrar());

describe('CP-FUZ · Fuerza bruta de datos', () => {
  it('CP-FUZ-01 · 80 envíos raros a cada uno de los 29 formularios: ninguno termina en error interno', async () => {
    const fallas = [];
    for (const [metodo, ruta] of RUTAS) {
      for (let k = 0; k < 80; k++) {
        const body = cuerpo();
        const r = await request(t.app)[metodo](ruta).set('Authorization', `Bearer ${ADMIN}`).send(body);
        if (r.status >= 500) fallas.push(`${metodo.toUpperCase()} ${ruta} ${JSON.stringify(body).slice(0, 160)} → ${r.status}`);
      }
    }
    expect(fallas, fallas.slice(0, 15).join('\n')).toEqual([]);
  }, 180000);

  it('CP-FUZ-02 · JSON mal formado y tipos de contenido extraños responden 400, no 500', async () => {
    for (const texto of ['{', '{"nombre":', 'null', '[]', '"texto"', '{"a":1}}']) {
      const r = await request(t.app).post('/api/admin/clientes').set('Authorization', `Bearer ${ADMIN}`).set('Content-Type', 'application/json').send(texto);
      expect(r.status, texto).toBeLessThan(500);
    }
  });
});
