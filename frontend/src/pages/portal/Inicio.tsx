// T-27 · Mockups 008 y 043: inicio del portal con accesos rápidos, avisos y sus instalaciones
// (con o sin suscripción: la suscripción es opcional por instalación).
import { Link } from 'react-router-dom';
import { AlertTriangle, Battery, Calendar, Clock, CreditCard, MessageCircle, Tag, Wrench, Zap } from 'lucide-react';
import { useDatos } from '../../useDatos';
import { Aviso, Cargando, Etiqueta, type Tono } from '../../componentes';
import { SISTEMAS, fechaCorta } from '../../formato';
import { situacionInstalacion } from '../../estados';
import { useWhatsapp } from '../../contacto';

export interface InstalacionPortal {
  id: number; codigo: string; nombre: string | null; direccion: string; potencia_kwp: string | null; tipo_sistema: string | null;
  fecha_instalacion: string | null; localidad: string | null; comuna: string | null;
  suscripcion_id: number | null; suscripcion_codigo: string | null; plan: string | null; monto_pactado: number | null; frecuencia_pago: string | null;
  fecha_inicio: string | null; fecha_termino: string | null; dias_restantes: number | null; periodos_pagados: number | null; periodos_totales: number | null;
  periodos_adeudados: number | null; monto_adeudado: number | null; pagos_por_validar: number | null; pagado_hasta: string | null;
  ultima_mantencion: string | null; proxima: string | null;
  ultima_suscripcion: { id: number; codigo: string; estado: string; fecha_termino: string; plan: string } | null;
  pago_pendiente: { desde: string; dias: number; quedan_dias: number; plazo_vencido?: boolean } | null;
  // La instalación aún no está hecha: su visita agendada (sin fecha si se canceló y se está reagendando)
  por_instalar: { id: number | null; fecha_programada: string | null; hora_inicio: string | null; tecnico: string | null } | null;
}

// Al día / pago pendiente (los días de plazo que quedan se dicen una sola vez, en el aviso y en Pagos)
export function situacionPortal(i: InstalacionPortal): [Tono, string] {
  if (i.por_instalar) return i.por_instalar.fecha_programada ? ['info', 'Instalación agendada'] : ['alerta', 'Por reagendar'];
  const p = i.pago_pendiente && i.pago_pendiente.dias > 0 ? i.pago_pendiente : null;
  if (p) return ['mala', 'Pago pendiente'];
  return situacionInstalacion({ ...i, periodos_adeudados: 0 });
}
interface AvisoPortal { tipo: string; tono: 'mala' | 'alerta' | 'neutra' | 'buena' | 'info'; texto: string; accion: string; a: string }

const ICONO: Record<string, typeof Clock> = { deuda: AlertTriangle, vence: Clock, vencida: Clock, revision: CreditCard, mantencion: Calendar, equipo: Battery, sin_plan: Tag, instalacion: Wrench };

export const descripcion = (i: InstalacionPortal) =>
  [i.localidad, i.potencia_kwp ? `${Number(i.potencia_kwp).toLocaleString('es-CL')} kWp` : null, i.tipo_sistema ? SISTEMAS[i.tipo_sistema] : null].filter(Boolean).join(' · ');

export function TarjetaInstalacion({ i }: { i: InstalacionPortal }) {
  const [tono, texto] = situacionPortal(i);
  const pagados = i.periodos_pagados ?? 0;
  const total = i.periodos_totales ?? 0;
  return (
    <article className="tarjeta instalacion-portal-fila">
      <div className="instalacion-portal-datos">
        <header><h2>{i.nombre || i.codigo}</h2><Etiqueta tono={tono}>{texto}</Etiqueta></header>
        <p className="suave">{descripcion(i) || i.direccion}</p>
        {i.suscripcion_id ? (
          <>
            <div className="dato-fila"><span className="suave">Meses pagados</span><span>{pagados} de {total}{i.pagos_por_validar ? ` · ${i.pagos_por_validar} en revisión` : ''}</span></div>
            <div className="barra-meses ancha"><i style={{ width: `${total ? Math.min(100, (pagados / total) * 100) : 0}%` }} /></div>
          </>
        ) : null}
        {i.por_instalar
          ? <div className="dato-fila"><span className="suave">Instalación</span><span>{i.por_instalar.fecha_programada ? `${fechaCorta(i.por_instalar.fecha_programada)}${i.por_instalar.hora_inicio ? ` · ${i.por_instalar.hora_inicio.slice(0, 5)}` : ''}` : 'Por reagendar'}</span></div>
          : <div className="dato-fila"><span className="suave">Próxima mantención</span><span>{i.proxima ? fechaCorta(i.proxima) : i.suscripcion_id
            ? <>Sin agendar · <Link to={`/portal/solicitudes?nueva=mantencion&instalacion=${i.id}`}>Pedir</Link></> : '—'}</span></div>}
      </div>
      <div className="instalacion-portal-acciones">
        {!i.suscripcion_id && !i.por_instalar && <Link to={`/portal/planes?instalacion=${i.id}`} className="boton primario chico">{i.ultima_suscripcion ? 'Renovar plan' : 'Contratar plan'}</Link>}
        <Link to={`/portal/instalaciones/${i.id}`} className="boton secundario chico">Ver instalación</Link>
      </div>
    </article>
  );
}

export default function Inicio() {
  const { datos: d, error, cargando } = useDatos<{ nombre: string; instalaciones: InstalacionPortal[]; avisos: AvisoPortal[] }>('/portal/inicio');
  const wa = useWhatsapp();
  if (cargando && !d) return <Cargando />;
  if (!d) return <Aviso>{error}</Aviso>;
  const conPlan = d.instalaciones.some((i) => i.suscripcion_id);
  return (
    <div className="pagina-portal inicio-portal">
      {d.instalaciones.length > 0 && (
        <section className="acciones-grandes" aria-label="Acciones principales">
          {conPlan && <Link to="/portal/pagos" className="boton primario grande"><CreditCard size={20} /> Pagar</Link>}
          <Link to="/portal/solicitudes?nueva=mantencion" className="boton secundario grande"><Calendar size={20} /> Pedir mantención</Link>
          <Link to="/portal/solicitudes?nueva=emergencia" className="boton peligro grande"><Zap size={20} /> Reportar emergencia</Link>
        </section>
      )}

      {d.avisos.length > 0 && (
        <section className="avisos-lista" aria-label="Avisos">
          {d.avisos.map((a, k) => {
            const Icono = ICONO[a.tipo] ?? Tag;
            const clase = a.tipo === 'mantencion' || a.tipo === 'sin_plan' || a.tono === 'neutra' || a.tono === 'info' ? 'info' : a.tono === 'buena' ? 'ok' : a.tono;
            return (
              <Link key={k} to={a.a} className={`aviso-linea ${clase}`}>
                <Icono size={18} aria-hidden="true" /><span className="aviso-texto">{a.texto}</span><span className="enlace">{a.accion} ›</span>
              </Link>
            );
          })}
        </section>
      )}

      {d.instalaciones.length === 0 ? <SinInstalaciones /> : d.instalaciones.map((i) => <TarjetaInstalacion key={i.id} i={i} />)}

      {wa && <a href={wa} target="_blank" rel="noreferrer" className="enlace whatsapp"><MessageCircle size={20} /> Escribir a ENINTI por WhatsApp</a>}
    </div>
  );
}

// Cliente recién registrado, todavía sin instalaciones: se le explica qué verá aquí
export function SinInstalaciones() {
  const wsp = useWhatsapp('Hola, quiero consultar por mi instalación en Syntia');
  return (
    <div className="vacio sin-instalaciones">
      <span className="icono-circulo chico"><Zap size={26} /></span>
      <strong>Aquí aparecerán tus instalaciones</strong>
      <p>Cuando ENINTI registre tu sistema solar lo verás aquí, con sus equipos, mantenciones y suscripción.</p>
      {wsp && <a className="boton chico" href={wsp} target="_blank" rel="noreferrer"><MessageCircle size={16} /> Escribir a ENINTI</a>}
    </div>
  );
}
