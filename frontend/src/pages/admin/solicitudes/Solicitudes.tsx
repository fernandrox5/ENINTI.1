// Solicitudes (maqueta A): pestañas Sin responder / Respondidas / Resueltas, buscador y filtros (tipo, canal, recibida), tabla con cuándo llegó y su avance (Recibida → Agendada → Visitada)
// y el detalle al lado con lo que hay que saber para atenderla, las acciones, la respuesta al cliente
// y el historial. "Agregar solicitud" es para los pedidos que llegan por teléfono o WhatsApp.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Phone, Plus, Search } from 'lucide-react';
import { api } from '../../../api';
import { useDatos } from '../../../useDatos';
import { AreaTexto, Aviso, Cargando, Etiqueta, Modal, Pestanas, Selector, Vacio, type Tono } from '../../../componentes';
import { BarraFiltros, aParams, useBusqueda, type DefFiltro, type Seleccion } from '../../../filtros';
import { fechaCorta, fechaHora } from '../../../formato';
import { CANALES, TIPO_SOLICITUD } from '../../../estados';

interface Mantencion { id: number; estado: string; fecha_programada: string | null; fecha_realizada: string | null }
interface Solicitud {
  id: number; tipo: string; prioridad: string; descripcion: string; canal: string; estado: string; respuesta: string | null; atendida_at: string | null;
  created_at: string; updated_at: string; cliente_id: number; cliente: string; cliente_telefono: string | null; cliente_email: string | null;
  instalacion_id: number | null; instalacion_codigo: string | null; instalacion: string | null; tipo_sistema: string | null; potencia_kwp: string | null;
  atendida_por: string | null; suscripcion_id: number | null; suscripcion: string | null; periodos_adeudados: number | null;
  mantencion: Mantencion | null;
  ultima_visita?: { fecha: string; tecnico: string | null } | null;
  equipo?: { tipo: string; cantidad: number; marca: string | null; modelo: string | null; potencia_unitaria_w: string | null; capacidad_kwh: string | null; fecha_instalacion: string | null } | null;
}
type Vista = 'sin_responder' | 'respondidas' | 'resueltas';
interface Conteo { pendientes: number; emergencias: number; sin_responder: number; respondidas: number }

export const PRIORIDAD: Record<string, [Tono, string]> = { critica: ['mala', 'Crítica'], alta: ['mala', 'Alta'], media: ['alerta', 'Media'], baja: ['neutra', 'Baja'] };
const TONO_TIPO: Record<string, Tono> = { emergencia: 'mala', mantencion: 'info', consulta: 'alerta' };
const POR_CANAL: Record<string, string> = { plataforma: 'por el portal', whatsapp: 'por WhatsApp', telefono: 'por teléfono', email: 'por correo', presencial: 'en persona' };
const EQUIPO: Record<string, string> = { inversor: 'Inversor', bateria: 'Batería', panel: 'Paneles', medidor: 'Medidor', estructura: 'Estructura', otro: 'Equipo' };
const desdeInforme = (s: Solicitud) => s.descripcion.startsWith('Cotización (MNT-');
const primerNombre = (n?: string | null) => (n ?? '').split(' ')[0];

// "hace 12 min", "hace 2 h", "ayer", "hace 3 días", "3 nov"
function hace(f: string, largo = false) {
  const min = Math.round((Date.now() - new Date(f).getTime()) / 60000);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} ${largo ? (h === 1 ? 'hora' : 'horas') : 'h'}`;
  const dias = Math.floor(h / 24);
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  return fechaCorta(f);
}

// Avance: 1 recibida, 2 visita agendada, 3 visitada o resuelta
function avance(s: Solicitud): [number, string] {
  const m = s.mantencion && s.mantencion.estado !== 'cancelada' ? s.mantencion : null;
  if (m?.estado === 'realizada') return [3, 'Visitada'];
  if (s.estado === 'resuelta' || s.estado === 'cerrada') return [3, s.estado === 'cerrada' ? 'Cerrada' : 'Resuelta'];
  if (m) return [2, `Visita ${fechaCorta(m.fecha_programada)}`];
  if (s.tipo === 'consulta') return [1, s.respuesta ? 'Respondida' : 'Por cotizar'];
  return [1, s.respuesta ? 'Respondida' : 'Recibida'];
}

export default function Solicitudes() {
  const [params, setParams] = useSearchParams();
  const vista = (['sin_responder', 'respondidas', 'resueltas'].includes(params.get('vista') ?? '') ? params.get('vista') : 'sin_responder') as Vista;
  const [version, setVersion] = useState(0);
  const [agregar, setAgregar] = useState(false);
  const [aviso, setAviso] = useState('');
  const { texto, setTexto, valor: q } = useBusqueda();
  const [seleccion, setSeleccion] = useState<Seleccion>({});
  const filtros: DefFiltro[] = [
    { clave: 'tipo', titulo: 'Tipo', opciones: [{ valor: 'emergencia', texto: 'Emergencia' }, { valor: 'mantencion', texto: 'Mantención' }, { valor: 'consulta', texto: 'Cotización' }] },
    { clave: 'canal', titulo: 'Canal', opciones: Object.entries(CANALES).map(([valor, texto]) => ({ valor, texto })) },
    { clave: 'recibida', titulo: 'Recibida', unico: true, opciones: [{ valor: 'hoy', texto: 'Hoy' }, { valor: 'semana', texto: 'Últimos 7 días' }, { valor: 'mes', texto: 'Últimos 30 días' }] },
  ];
  const consulta = new URLSearchParams({ vista, ...aParams(seleccion), ...(q ? { q } : {}), v: String(version) });
  const { datos, error, cargando } = useDatos<{ solicitudes: Solicitud[]; conteo: Conteo }>(`/admin/solicitudes?${consulta}`);
  const idSel = Number(params.get('id')) || datos?.solicitudes[0]?.id || 0;
  const elegir = (id: number) => setParams({ vista, id: String(id) }, { replace: true });
  const listo = (m: string, cambiaLista = false) => { setAviso(m); setVersion((v) => v + 1); if (cambiaLista) setParams({ vista }, { replace: true }); };
  const cambiarVista = (v: Vista) => { setAviso(''); setParams({ vista: v }, { replace: true }); };
  const c = datos?.conteo;
  const hayFiltros = Boolean(q) || Object.values(seleccion).some((v) => v.length);
  const vacio: Record<Vista, string> = hayFiltros
    ? { sin_responder: 'Ninguna solicitud coincide con la búsqueda.', respondidas: 'Ninguna solicitud coincide con la búsqueda.', resueltas: 'Ninguna solicitud coincide con la búsqueda.' }
    : { sin_responder: 'Todo al día: no hay solicitudes sin responder.', respondidas: 'No hay solicitudes respondidas en curso.', resueltas: 'Aún no hay solicitudes resueltas.' };

  return (
    <div className="solicitudes">
      <div className="solicitudes-cabecera">
        <Pestanas<Vista> valor={vista} cambiar={cambiarVista} opciones={[
          ['sin_responder', 'Sin responder', c?.sin_responder], ['respondidas', 'Respondidas', c?.respondidas], ['resueltas', 'Resueltas'],
        ]} />
        <button type="button" className="boton secundario" title="Para pedidos que llegan por teléfono o WhatsApp" onClick={() => setAgregar(true)}>
          <Plus size={16} aria-hidden="true" /> Agregar solicitud
        </button>
      </div>
      <BarraFiltros busqueda={texto} setBusqueda={setTexto} placeholder="Buscar por cliente, instalación o RUT"
        filtros={filtros} seleccion={seleccion} cambiar={setSeleccion} mostrando={datos?.solicitudes.length} total={datos?.solicitudes.length} />
      <Aviso tipo="ok">{aviso}</Aviso>
      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.solicitudes.length === 0 && !idSel ? <Vacio>{vacio[vista]}</Vacio> : (
        <div className="solicitudes-cuerpo">
          {datos.solicitudes.length === 0 ? <Vacio>{vacio[vista]}</Vacio> : <div className="tabla">
            <table>
              <thead><tr><th>Solicitud</th><th>Recibida</th><th>Avance</th></tr></thead>
              <tbody>
                {datos.solicitudes.map((s) => {
                  const [paso, texto] = avance(s);
                  return (
                    <tr key={s.id} className={`clic ${s.id === idSel ? 'elegida' : ''}`} onClick={() => elegir(s.id)}>
                      <td>
                        <button type="button" className="solicitud-boton" onClick={(e) => { e.stopPropagation(); elegir(s.id); }} aria-current={s.id === idSel}>
                          <Etiqueta tono={TONO_TIPO[s.tipo] ?? 'neutra'}>{TIPO_SOLICITUD[s.tipo] ?? s.tipo}</Etiqueta>
                        </button>
                        <small className="solicitud-sub">{s.instalacion ?? s.instalacion_codigo ?? 'Sin instalación'} · {s.cliente}</small>
                      </td>
                      <td><span className="solicitud-cuando">{hace(s.created_at)}</span>
                        <small>{desdeInforme(s) ? 'desde un informe' : POR_CANAL[s.canal] ?? CANALES[s.canal]}</small></td>
                      <td><span className="pasos-avance" aria-label={`Paso ${paso} de 3: ${texto.toLowerCase()}`}>
                        {[1, 2, 3].map((n) => <i key={n} className={n <= paso ? 'ok' : ''} />)}</span><small>{texto}</small></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>}
          {idSel ? <Detalle key={`${idSel}-${version}`} id={idSel} listo={listo} /> : null}
        </div>
      ))}
      {agregar && <Agregar cerrar={() => setAgregar(false)} listo={(id) => { setAgregar(false); setParams({ vista: 'respondidas', id: String(id) }, { replace: true }); listo('Solicitud agregada'); }} />}
    </div>
  );
}

// Detalle: lo que hay que saber, agendar la visita, llamar, responder al cliente e historial
function Detalle({ id, listo }: { id: number; listo: (m: string, cambiaLista?: boolean) => void }) {
  const { datos: s, error } = useDatos<Solicitud>(`/admin/solicitudes/${id}`);
  const [respuesta, setRespuesta] = useState('');
  const [editando, setEditando] = useState(false);
  const [falla, setFalla] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { if (s) { setRespuesta(s.respuesta ?? ''); setEditando(!s.respuesta); } }, [s]);
  if (!s) return <section className="tarjeta solicitud-detalle">{error ? <Aviso>{error}</Aviso> : <Cargando />}</section>;

  const abierta = s.estado === 'nueva' || s.estado === 'en_proceso';
  const accion = async (ruta: string, body: object | undefined, mensaje: string, cambiaLista = false) => {
    setFalla('');
    setOcupado(true);
    try { await api(`/admin/solicitudes/${s.id}/${ruta}`, { method: 'POST', body }); listo(mensaje, cambiaLista); }
    catch (e) { setFalla((e as Error).message); setOcupado(false); }
  };
  const emergencia = s.tipo === 'emergencia';
  const sinCambios = respuesta.trim() === (s.respuesta ?? '').trim();
  const m = s.mantencion && s.mantencion.estado !== 'cancelada' ? s.mantencion : null;
  const e = s.equipo;
  const watts = (w: number) => (w >= 1000 ? `${(w / 1000).toLocaleString('es-CL')} kW` : `${w.toLocaleString('es-CL')} W`);
  const potencia = e?.potencia_unitaria_w ? `${e.cantidad > 1 ? `${e.cantidad} × ` : ''}${watts(Number(e.potencia_unitaria_w))}` : e?.capacidad_kwh ? `${Number(e.capacidad_kwh).toLocaleString('es-CL')} kWh` : e?.marca;
  const detalleEquipo = e ? [potencia, e.fecha_instalacion?.slice(0, 4)].filter(Boolean).join(' · ') || e.modelo || '—' : null;
  const plan: [Tono, string] = !s.suscripcion ? ['neutra', 'Sin plan'] : s.periodos_adeudados ? ['mala', 'Pago pendiente'] : ['buena', 'Al día'];
  const cotizacion = s.tipo === 'consulta';
  const resuelta = s.estado === 'resuelta' || s.estado === 'cerrada';
  const historial = [
    { hecho: true, texto: `Recibida ${POR_CANAL[s.canal] ?? ''}`.trim(), fecha: fechaHora(s.created_at) },
    ...(cotizacion
      ? [{ hecho: Boolean(s.respuesta), texto: 'Cotización enviada', fecha: s.respuesta ? fechaHora(s.updated_at) : '' }]
      : [{ hecho: Boolean(m), texto: 'Visita agendada', fecha: m?.fecha_programada ? `Para el ${fechaCorta(m.fecha_programada)}` : '' }]),
    { hecho: resuelta || m?.estado === 'realizada', texto: cotizacion ? 'Resuelta' : 'Informe del técnico · resuelta',
      fecha: m?.fecha_realizada ? fechaCorta(m.fecha_realizada) : resuelta ? fechaHora(s.updated_at) : '' },
  ];
  const tipoMantencion = emergencia ? 'emergencia' : 'correctiva';

  return (
    <section className="tarjeta solicitud-detalle">
      <div>
        <span className="lab">{TIPO_SOLICITUD[s.tipo] ?? s.tipo} · {hace(s.created_at, true)}</span>
        <h2>{s.instalacion ?? s.instalacion_codigo ?? s.cliente}</h2>
        <p className="suave solicitud-quien">
          <Link to={`/admin/clientes/${s.cliente_id}`}>{s.cliente}</Link>
          {s.cliente_telefono && <> · {s.cliente_telefono}</>} · {POR_CANAL[s.canal] ?? CANALES[s.canal]}
        </p>
      </div>
      <p className="solicitud-cita">“{s.descripcion}”</p>

      <div>
        <span className="lab">Lo que hay que saber</span>
        <div className="solicitud-contexto">
          <div><span className="suave">Plan</span>{s.suscripcion_id ? <Link to={`/admin/suscripciones/${s.suscripcion_id}`}><Etiqueta tono={plan[0]}>{plan[1]}</Etiqueta></Link> : <Etiqueta tono={plan[0]}>{plan[1]}</Etiqueta>}</div>
          <div><span className="suave">Última visita</span><strong>{s.ultima_visita ? `${fechaCorta(s.ultima_visita.fecha)}${s.ultima_visita.tecnico ? ` · ${primerNombre(s.ultima_visita.tecnico)}` : ''}` : 'Sin visitas'}</strong></div>
          <div><span className="suave">{e ? EQUIPO[e.tipo] ?? 'Equipo' : 'Equipo'}</span><strong>{detalleEquipo ?? 'Sin equipos'}</strong></div>
        </div>
        {emergencia && abierta && <p className="suave solicitud-nota">La emergencia se atiende aunque el pago esté pendiente.</p>}
      </div>

      {abierta && (
        <div className="solicitud-acciones">
          {m ? (
            <Link to={`/admin/mantenciones/${m.id}`} className="boton secundario chico">Ver visita del {fechaCorta(m.fecha_programada)}</Link>
          ) : !cotizacion && s.instalacion_id ? (
            <Link to={`/admin/mantenciones?nueva=1&instalacion=${s.instalacion_id}&solicitud=${s.id}&tipo=${tipoMantencion}`} className="boton primario chico">
              Agendar visita{emergencia ? ' de emergencia' : ''}</Link>
          ) : null}
          {s.cliente_telefono && <a href={`tel:${s.cliente_telefono.replace(/\s/g, '')}`} className="boton secundario chico"><Phone size={16} aria-hidden="true" /> Llamar a {primerNombre(s.cliente)}</a>}
        </div>
      )}

      {abierta && editando ? (
        <>
          <AreaTexto etiqueta="Respuesta al cliente (la ve en su portal)" placeholder="Hola, mañana a las 9:00 va un técnico a revisar el inversor." value={respuesta} onChange={(ev) => setRespuesta(ev.target.value)} />
          <div className="solicitud-acciones">
            <button type="button" className="boton secundario chico" disabled={ocupado || !respuesta.trim() || sinCambios}
              onClick={() => accion('responder', { respuesta }, s.respuesta ? 'Respuesta corregida' : 'Respuesta enviada: el cliente la ve en su portal')}>
              {s.respuesta ? 'Guardar cambio' : 'Enviar respuesta'}</button>
            {s.respuesta && <button type="button" className="enlace" onClick={() => { setRespuesta(s.respuesta ?? ''); setEditando(false); }}>Cancelar</button>}
          </div>
        </>
      ) : s.respuesta ? (
        <div className="cita respuesta"><small>Respuesta al cliente · {fechaHora(s.updated_at)}</small><p>{s.respuesta}</p>
          {abierta && <button type="button" className="enlace" onClick={() => setEditando(true)}>Corregir respuesta</button>}</div>
      ) : null}
      <Aviso>{falla}</Aviso>

      <div>
        <span className="lab">Historial</span>
        <ol className="solicitud-historial">
          {historial.map((h) => (
            <li key={h.texto} className={h.hecho ? 'hecho' : ''}>
              <span className="pt" aria-hidden="true" />
              <span>{h.hecho ? <strong>{h.texto}</strong> : <span className="suave">{h.texto}</span>}{h.hecho && h.fecha && <small>{h.fecha}</small>}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="solicitud-pie">
        {abierta
          ? <button type="button" className="enlace" disabled={ocupado} onClick={() => accion('responder', { respuesta: sinCambios ? '' : respuesta, estado: 'resuelta' }, 'Solicitud resuelta', true)}>Marcar como resuelta</button>
          : <button type="button" className="enlace" disabled={ocupado} onClick={() => accion('reabrir', undefined, 'Solicitud reabierta', true)}>Volver a abrir</button>}
      </div>
    </section>
  );
}

// Agregar solicitud: pedidos que llegan por teléfono, WhatsApp, correo o en persona
function Agregar({ cerrar, listo }: { cerrar: () => void; listo: (id: number) => void }) {
  const [q, setQ] = useState('');
  const [busqueda, setBusqueda] = useState('');
  useEffect(() => { const t = setTimeout(() => setBusqueda(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const { datos: clientes } = useDatos<{ clientes: { id: number; nombre: string; rut: string | null }[] }>(`/admin/clientes?filtro=todos${busqueda ? `&q=${encodeURIComponent(busqueda)}` : ''}`);
  const [f, setF] = useState({ cliente_id: '', instalacion_id: '', tipo: 'mantencion', canal: 'whatsapp', descripcion: '' });
  const { datos: ficha } = useDatos<{ instalaciones: { id: number; codigo: string; nombre: string | null }[] }>(f.cliente_id ? `/admin/clientes/${f.cliente_id}` : null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const elegido = clientes?.clientes.find((c) => String(c.id) === f.cliente_id) ?? null;
  useEffect(() => { if (ficha?.instalaciones.length === 1) setF((x) => ({ ...x, instalacion_id: String(ficha.instalaciones[0].id) })); }, [ficha]);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try { const r = await api<{ id: number }>('/admin/solicitudes', { method: 'POST', body: f }); listo(r.id); }
    catch (err) { setError((err as Error).message); setGuardando(false); }
  };
  return (
    <Modal titulo="Agregar solicitud" cerrar={cerrar} ancho={680}>
      <form className="formulario dos" onSubmit={enviar} noValidate>
        <p className="completo suave" style={{ margin: 0, fontSize: 13 }}>Para pedidos que llegan por teléfono, WhatsApp, correo o en persona.</p>
        {elegido ? (
          <div className="completo fila-suscripcion">
            <span><strong>{elegido.nombre}</strong><small>{elegido.rut ?? 'Sin RUT'}</small></span>
            <button type="button" className="boton suave mini" onClick={() => setF({ ...f, cliente_id: '', instalacion_id: '' })}>Cambiar</button>
          </div>
        ) : (
          <div className="completo elegir-cliente">
            <label className="buscador-icono"><Search size={18} />
              <input className="buscador" type="search" placeholder="Buscar cliente por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></label>
            <div className="opciones-tarjeta">
              {clientes?.clientes.slice(0, 6).map((c) => (
                <button key={c.id} type="button" onClick={() => setF({ ...f, cliente_id: String(c.id), instalacion_id: '' })}>
                  <strong>{c.nombre}</strong><small>{c.rut ?? 'Sin RUT'}</small>
                </button>
              ))}
              {clientes && clientes.clientes.length === 0 && <p className="suave">No hay clientes que coincidan.</p>}
            </div>
          </div>
        )}
        <Selector etiqueta="Instalación" value={f.instalacion_id} onChange={(e) => setF({ ...f, instalacion_id: e.target.value })} disabled={!ficha}>
          <option value="">Elegir la instalación</option>
          {ficha?.instalaciones.map((i) => <option key={i.id} value={i.id}>{i.nombre || i.codigo}</option>)}
        </Selector>
        <div className="completo chips" role="group" aria-label="Tipo de solicitud">
          {Object.entries(TIPO_SOLICITUD).filter(([v]) => v !== 'consulta').map(([v, t]) => (
            <button key={v} type="button" className={`chip ${f.tipo === v ? 'activo' : ''}`} aria-pressed={f.tipo === v} onClick={() => setF({ ...f, tipo: v })}>{t}</button>
          ))}
        </div>
        <Selector etiqueta="Llegó por" value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}>
          {Object.entries(CANALES).filter(([v]) => v !== 'plataforma').map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </Selector>
        <div className="completo"><AreaTexto etiqueta="Qué pasa" placeholder="El inversor muestra una luz roja y no tienen energía desde la mañana." value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} /></div>
        <div className="completo"><Aviso>{error}</Aviso></div>
        <div className="completo botones">
          <button type="button" className="boton suave chico" onClick={cerrar}>Cancelar</button>
          <button className="boton primario chico" disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar solicitud'}</button>
        </div>
      </form>
    </Modal>
  );
}
