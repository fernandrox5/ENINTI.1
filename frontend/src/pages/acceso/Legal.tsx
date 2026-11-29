// Términos de uso y política de privacidad (texto base del prototipo; ENINTI debe validarlo)
import { Volver } from '../../componentes';
import MarcoIngreso from './MarcoIngreso';

const TEXTOS = {
  terminos: {
    titulo: 'Términos de uso',
    puntos: [
      'Syntia es la plataforma que ENINTI usa para administrar las suscripciones de mantención de sus instalaciones solares.',
      'El Plan Básico tiene un valor de $15.000 mensuales por instalación, dura 12 meses e incluye dos mantenciones al año.',
      'Cada mes de contrato se paga por transferencia, depósito o efectivo. El cliente puede informar su pago con el comprobante desde la plataforma; ENINTI lo valida.',
      'El cobro es mensual y automático. Si un pago no se realiza dentro de 7 días, la suscripción se cancela; no se cobran meses atrás.',
      'Las mantenciones incluidas las pide el cliente desde su portal mientras su suscripción esté vigente; ENINTI coordina la fecha según la localidad de la instalación.',
      'Al terminar el plazo, la suscripción vence. Para continuar se contrata una nueva.',
      'El cliente puede cancelar su suscripción. La cancelación no elimina los meses que ya estaban vencidos.',
      'El cliente es responsable de mantener su contraseña en reserva.',
    ],
  },
  privacidad: {
    titulo: 'Política de privacidad',
    puntos: [
      'ENINTI recopila tu nombre, correo, teléfono, RUT y la información de tus instalaciones solo para prestarte el servicio de mantención.',
      'Tus datos se guardan en servidores seguros y solo los ve el personal de ENINTI y los técnicos asignados a tus visitas.',
      'No compartimos tus datos con terceros para fines comerciales.',
      'Syntia no guarda datos de tarjetas de pago.',
      'Puedes pedir acceso, corrección o eliminación de tus datos escribiendo a ENINTI, conforme a la Ley N° 21.719 sobre protección de datos personales.',
    ],
  },
};

export default function Legal({ tipo }: { tipo: keyof typeof TEXTOS }) {
  const t = TEXTOS[tipo];
  return (
    <MarcoIngreso ancho>
      <Volver />
      <h1 className="acceso-titulo">{t.titulo}</h1>
      <ol>{t.puntos.map((p) => <li key={p}>{p}</li>)}</ol>
      <p className="suave">Versión v1 · Texto de prueba del prototipo, sujeto a validación de ENINTI.</p>
    </MarcoIngreso>
  );
}
