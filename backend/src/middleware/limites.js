// Límites de los datos que llegan a la API (todas las altas y ediciones pasan por aquí):
//   - textos con largo máximo por campo (correo 60, teléfono 20, nombre 120…) y 5.000 para cualquier otro
//   - números dentro de un rango razonable (vida útil de 1 a 50 años, cantidad hasta 10.000, montos hasta $100 millones…)
//   - fechas válidas entre 1990 y 2100
// Si algo no cumple, responde 400 con un mensaje claro y no se guarda nada.
import { ErrorHttp } from '../utils/validar.js';

const TEXTO = {
  nombre: [120, 'El nombre'], email: [60, 'El correo'], correo: [60, 'El correo'], email_admin: [60, 'El correo'],
  telefono: [20, 'El teléfono'], whatsapp: [20, 'El WhatsApp'], telefono_contacto: [20, 'El teléfono'], rut: [12, 'El RUT'],
  direccion: [200, 'La dirección'], origen: [60, 'El origen'], empresa: [80, 'La empresa'], codigo: [30, 'El código'],
  marca: [80, 'La marca'], modelo: [80, 'El modelo'], numero_serie: [60, 'El número de serie'],
  referencia: [60, 'El número de operación'], nro_boleta: [30, 'El número de boleta'], version: [20, 'La versión'],
  notas: [1000, 'Las notas'], observaciones: [500, 'Las observaciones'], motivo: [500, 'El motivo'],
  descripcion: [2000, 'La descripción'], respuesta: [2000, 'La respuesta'], comentario: [1000, 'El comentario'],
  detalle_inversion: [1000, 'El detalle de la inversión'], trabajo_realizado: [5000, 'El trabajo realizado'],
  hallazgos: [5000, 'Los hallazgos'], recomendaciones: [5000, 'Las recomendaciones'], password: [128, 'La contraseña'],
};
const TEXTO_MAXIMO = 5000;

const NUMERO = {
  vida_util_anios: [1, 50, 'La vida útil (años)'], cantidad: [1, 10000, 'La cantidad'],
  potencia_kwp: [0, 10000, 'La potencia (kWp)'], potencia_unitaria_w: [0, 100000, 'La potencia por equipo (W)'], capacidad_kwh: [0, 10000, 'La capacidad (kWh)'],
  monto: [0, 100000000, 'El monto'], monto_periodo: [0, 100000000, 'El monto'], monto_clp: [0, 10000000, 'El monto del plan'],
  valor_servicio: [0, 100000000, 'El valor del servicio'], costo_adicional: [0, 100000000, 'El costo adicional'],
  duracion_meses: [1, 60, 'La duración (meses)'], mantenciones_por_anio: [0, 12, 'Las mantenciones al año'],
  tiempo_respuesta_horas: [1, 720, 'El tiempo de respuesta (horas)'], meses_gratis: [0, 24, 'Los meses gratis'],
  dias_plazo_pago: [1, 30, 'Los días para pagar'], reintentos_cobro: [1, 5, 'Los intentos de cobro'],
  calificacion: [1, 5, 'La nota'], nota: [1, 5, 'La nota'], dias: [0, 365, 'Los días'],
};
const ES_FECHA = (k) => k.startsWith('fecha') || k.endsWith('_hasta') || k.endsWith('_desde');

function revisar(valor, clave = '', profundidad = 0) {
  if (profundidad > 6) throw new ErrorHttp(400, 'Los datos enviados no son válidos');
  if (Array.isArray(valor)) {
    if (valor.length > 500) throw new ErrorHttp(400, 'Se enviaron demasiados elementos');
    valor.forEach((v) => revisar(v, clave, profundidad + 1));
    return;
  }
  if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      // Un campo de texto que llega como número o sí/no se toma como texto; una lista u objeto no se acepta
      if (Object.hasOwn(TEXTO, k) && (typeof v === 'number' || typeof v === 'boolean')) valor[k] = String(v);
      else if (Object.hasOwn(TEXTO, k) && v && typeof v === 'object') throw new ErrorHttp(400, `${TEXTO[k][1]} debe ser texto`);
      revisar(valor[k], k, profundidad + 1);
    }
    return;
  }
  if (valor === null || valor === undefined || valor === '') return;

  if (Object.hasOwn(NUMERO, clave)) {
    const [min, max, nombre] = NUMERO[clave];
    const n = Number(typeof valor === 'string' ? valor.replace(/\./g, '').replace(',', '.') : valor);
    if (!Number.isFinite(n)) throw new ErrorHttp(400, `${nombre} debe ser un número`);
    if (n < min || n > max) throw new ErrorHttp(400, `${nombre} debe estar entre ${min.toLocaleString('es-CL')} y ${max.toLocaleString('es-CL')}`);
    return;
  }
  if (typeof valor !== 'string') return;
  if (ES_FECHA(clave) && /^\d{4}-\d{2}-\d{2}/.test(valor)) {
    const anio = Number(valor.slice(0, 4));
    const fecha = new Date(`${valor.slice(0, 10)}T12:00:00Z`);
    if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor.slice(0, 10)) throw new ErrorHttp(400, 'La fecha no es válida');
    if (anio < 1990 || anio > 2100) throw new ErrorHttp(400, 'La fecha debe estar entre 1990 y 2100');
    return;
  }
  const [max, nombre] = TEXTO[clave] ?? [TEXTO_MAXIMO, 'El texto'];
  if (valor.length > max) throw new ErrorHttp(400, `${nombre} puede tener como máximo ${max.toLocaleString('es-CL')} caracteres`);
}

export function limites(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body && typeof req.body === 'object') {
    try { revisar(req.body); } catch (e) { return next(e); }
  }
  // Las búsquedas tampoco pueden ser enormes
  const q = req.query?.q;
  if (typeof q === 'string' && q.length > 100) return next(new ErrorHttp(400, 'La búsqueda puede tener como máximo 100 caracteres'));
  next();
}
