// Inicio del administrador (según la maqueta): lo que hay que hacer hoy, indicadores, próximas visitas
// y, a la derecha, ENINTI con la satisfacción de sus clientes.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDatos } from '../../useDatos';
import { Aviso, Cargando, Etiqueta, type Tono } from '../../componentes';
import { TIPOS_MANTENCION, fechaCorta, pesos } from '../../formato';
import RegistrarGestion from './clientes/RegistrarGestion';
import { avisar } from '../../avisos';

// Pendientes que se muestran antes de "Ver más"
const VISIBLES = 4;

interface Visita { id: number; tipo: string; fecha_programada: string; hora_inicio: string | null; instalacion: string; cliente: string; tecnico: string | null }
interface Llamar {
  clave: string; motivo: 'pago' | 'vence' | 'cerrada'; cliente_id: number; cliente: string; telefono: string | null; instalacion: string;
  suscripcion_id: number | null; dias: number; detalle: string; atrasado?: boolean;
}
interface Datos {
  vigentes: number; ingreso_mensual: number; cobrado_mes: number; sin_plan: number; semana: number; por_validar: number;
  pagos_pendientes: unknown[]; por_cobrar: number; atrasados: number; para_llamar: Llamar[];
  solicitudes: { id: number; tipo: string; created_at: string; cliente: string; instalacion: string | null }[];
  emergencias_lista: { id: number; created_at: string; cliente: string; instalacion: string | null }[];
  atrasadas_lista: Visita[]; sin_tecnico_lista: Visita[]; proximas: Visita[];
  empresa: { instalaciones: number; clientes: number; notas: { promedio: number | null; total: number; excelente: number; bueno: number; regular: number } };
}
interface Pendiente { clave: string; tono: Tono; titulo: string; detalle: string; accion: string; a?: string; llamar?: Llamar }

// "hace 2 horas", "hace 3 días"
function hace(fecha: string) {
  const min = Math.max(1, Math.round((Date.now() - Date.parse(fecha)) / 60000));
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}
const hora = (h: string | null) => (h ? ` · ${h.slice(0, 5)}` : '');
const TIPO_SOLICITUD: Record<string, string> = { mantencion: 'mantención', consulta: 'cotización' };

export default function Inicio() {
  const { datos: d, error, cargando, recargar } = useDatos<Datos>('/admin/inicio');
  const [anotar, setAnotar] = useState<Llamar | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  if (cargando && !d) return <Cargando />;
  if (!d) return <Aviso>{error || 'No se pudo cargar el inicio.'}</Aviso>;

  const pendientes: Pendiente[] = [
    ...d.emergencias_lista.map((s) => ({ clave: `e${s.id}`, tono: 'mala' as Tono, titulo: 'Emergencia sin visita', detalle: [s.instalacion, s.cliente, hace(s.created_at)].filter(Boolean).join(' · '), accion: 'Agendar visita', a: `/admin/solicitudes?id=${s.id}` })),
    ...d.sin_tecnico_lista.map((m) => ({ clave: `t${m.id}`, tono: 'mala' as Tono, titulo: 'Visita sin técnico', detalle: `${m.instalacion} · ${m.cliente} · ${fechaCorta(m.fecha_programada)}`, accion: 'Asignar técnico', a: `/admin/mantenciones/${m.id}` })),
    ...d.atrasadas_lista.map((m) => ({ clave: `a${m.id}`, tono: 'alerta' as Tono, titulo: 'Informe atrasado', detalle: `${m.instalacion} · visita del ${fechaCorta(m.fecha_programada)}${m.tecnico ? ` · ${m.tecnico}` : ''}`, accion: 'Revisar visita', a: `/admin/mantenciones/${m.id}` })),
    ...d.para_llamar.map((x) => ({
      clave: x.clave, tono: (x.motivo === 'vence' ? 'alerta' : x.motivo === 'pago' ? 'mala' : 'neutra') as Tono,
      titulo: x.motivo === 'vence' ? (x.dias <= 0 ? 'Plan vence hoy' : `Plan por vencer en ${x.dias} ${x.dias === 1 ? 'día' : 'días'}`) : x.motivo === 'pago' ? (x.atrasado ? 'Pago atrasado' : 'Pago pendiente') : 'Cliente por recuperar',
      detalle: [x.cliente, x.instalacion, x.telefono].filter(Boolean).join(' · '), accion: 'Anotar llamada', llamar: x,
    })),
    ...d.solicitudes.filter((s) => s.tipo !== 'emergencia').map((s) => ({ clave: `s${s.id}`, tono: 'info' as Tono, titulo: `Solicitud nueva de ${TIPO_SOLICITUD[s.tipo] ?? 'mantención'}`, detalle: [s.cliente, s.instalacion, hace(s.created_at)].filter(Boolean).join(' · '), accion: 'Responder', a: `/admin/solicitudes?id=${s.id}` })),
    ...(d.por_validar > 0 ? [{ clave: 'validar', tono: 'alerta' as Tono, titulo: `${d.por_validar} ${d.por_validar === 1 ? 'comprobante' : 'comprobantes'} de pago por revisar`, detalle: 'Pagos informados por clientes', accion: 'Revisar pagos', a: '/admin/pagos?vista=validar' }] : []),
  ];
  const n = d.empresa.notas;
  const pct = (x: number) => (n.total ? Math.round((x / n.total) * 1000) / 10 : 0);
  const [ex, bu, re] = [pct(n.excelente), pct(n.bueno), pct(n.regular)];
  const ARCO = 251; // largo del semicírculo del medidor

  return (
    <div className="inicio-admin">
      <div className="inicio-principal">
        <section className="tarjeta para-hoy" aria-label="Para hacer hoy">
          <header className="para-hoy-cabecera"><h2>Para hacer hoy</h2><span className="suave">{pendientes.length ? `${pendientes.length} ${pendientes.length === 1 ? 'pendiente' : 'pendientes'}` : 'Sin pendientes'}</span></header>
          {pendientes.length === 0 ? <div className="para-hoy-fila"><Etiqueta tono="buena">Todo al día</Etiqueta></div> : (verTodos ? pendientes : pendientes.slice(0, VISIBLES)).map((x) => (
            <div key={x.clave} className="para-hoy-fila">
              <span className="para-hoy-texto"><Etiqueta tono={x.tono}>{x.titulo}</Etiqueta><small>{x.detalle}</small></span>
              {x.llamar
                ? <button type="button" className="boton secundario chico" onClick={() => setAnotar(x.llamar!)}>{x.accion}</button>
                : <Link to={x.a!} className={`boton chico ${x.tono === 'mala' ? 'primario' : 'secundario'}`}>{x.accion}</Link>}
            </div>
          ))}
          {pendientes.length > VISIBLES && (
            <button type="button" className="para-hoy-mas" aria-expanded={verTodos} onClick={() => setVerTodos(!verTodos)}>
              {verTodos ? 'Ver menos' : `Ver ${pendientes.length - VISIBLES} más`}
            </button>
          )}
        </section>

        <section className="kpis-fila" aria-label="Indicadores">
          <div><span className="lab">Suscripciones activas</span><strong>{d.vigentes}</strong>
            <span className="kpi-detalle">{d.vigentes - d.pagos_pendientes.length} al día · {d.pagos_pendientes.length} con pago pendiente</span>
            <Link to="/admin/suscripciones" className="enlace">{pesos(d.ingreso_mensual)} al mes ›</Link></div>
          <div><span className="lab">Cobrado este mes</span><strong>{pesos(d.cobrado_mes)}</strong>
            <span className="kpi-detalle">Dinero recibido en el mes</span>
            <Link to="/admin/pagos" className="enlace">Ver pagos ›</Link></div>
          <div><span className="lab">Pagos pendientes</span><strong className={d.pagos_pendientes.length ? 'kpi-malo' : undefined}>{d.pagos_pendientes.length}</strong>
            <span className="kpi-detalle">{d.pagos_pendientes.length ? `${pesos(d.por_cobrar)} por cobrar${d.atrasados ? ` · ${d.atrasados} ${d.atrasados === 1 ? 'atrasado' : 'atrasados'}` : ''}` : 'Todos al día'}</span>
            <Link to="/admin/suscripciones?vista=pendientes" className="enlace">Ver quiénes ›</Link></div>
          <div><span className="lab">Visitas esta semana</span><strong>{d.semana}</strong><Link to="/admin/mantenciones" className="enlace">Ver agenda ›</Link></div>
        </section>

        <section className="inicio-visitas">
          <header className="fila-titulo"><h2>Próximas visitas</h2><Link to="/admin/mantenciones" className="enlace">Ver agenda ›</Link></header>
          {d.proximas.length === 0 ? <p className="vacio">No hay visitas agendadas.</p> : (
            <div className="tabla">
              <table>
                <thead><tr><th>Instalación</th><th>Fecha</th><th>Tipo</th><th>Técnico</th><th>Estado</th></tr></thead>
                <tbody>{d.proximas.map((m) => (
                  <tr key={m.id}>
                    <td><Link to={`/admin/mantenciones/${m.id}`}><strong>{m.instalacion}</strong></Link><small>{m.cliente}</small></td>
                    <td>{fechaCorta(m.fecha_programada)}{hora(m.hora_inicio)}</td>
                    <td>{TIPOS_MANTENCION[m.tipo]}</td>
                    <td>{m.tecnico ?? '—'}</td>
                    <td>{!m.tecnico ? <Etiqueta tono="mala">Sin técnico</Etiqueta> : m.tipo === 'instalacion' ? <Etiqueta tono="info">Instalación nueva</Etiqueta> : <Etiqueta tono="info">Agendada</Etiqueta>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <aside className="inicio-lateral" aria-label="ENINTI">
        <div className="empresa">
          <span className="empresa-sello"><img src="/eninti-sol.jpg?v=1" alt="Logo de ENINTI" /></span>
          <strong className="empresa-nombre">ENINTI</strong>
          <span className="suave">Energía solar · Zona norte</span>
          <div className="empresa-cifras">
            <div><strong>{d.empresa.instalaciones}</strong><span>Instalaciones</span></div>
            <div><strong>{d.empresa.clientes}</strong><span>Clientes</span></div>
            <div><strong>{n.promedio !== null ? n.promedio.toLocaleString('es-CL') : '—'}</strong><span>Nota visitas</span></div>
          </div>
        </div>
        <div className="tarjeta satisfaccion">
          <h2>Satisfacción del cliente</h2>
          {n.total === 0 ? <p className="suave">Aún no hay calificaciones de visitas.</p> : (
            <>
              <svg width="200" height="112" viewBox="0 0 200 112" role="img" aria-label={`${ex} % excelente, ${bu} % bueno, ${re} % regular`}>
                <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#F0F3F5" strokeWidth="24" />
                <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#F7C325" strokeWidth="24" strokeDasharray={`${(ex / 100) * ARCO} 400`} />
                <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#7A5200" strokeWidth="24" strokeDasharray={`${(bu / 100) * ARCO} 400`} strokeDashoffset={-(ex / 100) * ARCO} />
                <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#D9CFB8" strokeWidth="24" strokeDasharray={`${(re / 100) * ARCO} 400`} strokeDashoffset={-((ex + bu) / 100) * ARCO} />
              </svg>
              <strong className="satisfaccion-nota">{n.promedio?.toLocaleString('es-CL')}</strong>
              <span className="suave satisfaccion-sub">nota promedio de las visitas</span>
              <div className="satisfaccion-partes">
                <div style={{ borderTopColor: '#F7C325' }}><strong>{ex.toLocaleString('es-CL')}%</strong><span>Excelente</span></div>
                <div style={{ borderTopColor: '#7A5200' }}><strong>{bu.toLocaleString('es-CL')}%</strong><span>Bueno</span></div>
                <div style={{ borderTopColor: '#D9CFB8' }}><strong>{re.toLocaleString('es-CL')}%</strong><span>Regular</span></div>
              </div>
            </>
          )}
        </div>
      </aside>
      {anotar && <RegistrarGestion clienteId={anotar.cliente_id} clienteNombre={anotar.cliente} suscripcionId={anotar.suscripcion_id ?? undefined}
        motivoInicial={anotar.detalle} cerrar={() => setAnotar(null)} listo={() => { setAnotar(null); avisar('Contacto anotado'); recargar(); }} />}
    </div>
  );
}
