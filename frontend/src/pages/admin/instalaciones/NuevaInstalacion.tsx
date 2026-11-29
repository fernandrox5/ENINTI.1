// T-24 · Mockups 066 a 071: asistente de alta — cliente, instalación, equipos, suscripción y confirmar.
// Al confirmar puede enviar la invitación al portal (acceso por invitación).
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../../api';
import { useDatos } from '../../../useDatos';
import { Aviso, Campo, Segmentos, Selector, Volver } from '../../../componentes';
import { TIPOS_EQUIPO, fechaCorta, formatearRut, hoyISO } from '../../../formato';
import { CamposEquipo, EQUIPO_VACIO, SISTEMAS_LARGO, describirEquipo, equipoParaApi, type DatosEquipo, type Opciones } from './comun';
import { CamposInstalacion, type DatosInstalacion } from './InstalacionFicha';
import { avisar } from '../../../avisos';

interface ClienteBuscado { id: number; nombre: string; rut: string | null; localidad: string | null; portal: string }
interface ClienteFicha { id: number; nombre: string; rut: string | null; email: string | null; direccion: string | null; localidad_id: number | null; acceso_activado: string | null }
interface Resultado {
  cliente_id: number; instalacion_id: number; codigo: string; mantenciones: number; invitacion: { enviada: boolean; correo?: string; error?: string; aviso?: boolean } | null;
  visita: { id: number; fecha_programada: string; hora_inicio: string | null } | null;
}

const PASOS: [string, string][] = [['Cliente', 'Datos y contacto'], ['Instalación', 'Dirección, potencia y fecha'], ['Equipos', 'Paneles, inversor, batería'], ['Revisar', 'Confirmar y crear']];
const CLIENTE_VACIO = { nombre: '', rut: '', email: '', telefono: '', direccion: '', localidad_id: '', es_empresa: false, origen: '' };
const INSTALACION_VACIA: DatosInstalacion = {
  nombre: '', direccion: '', localidad_id: '', latitud: '', longitud: '', fecha_instalacion: hoyISO(), potencia_kwp: '', tipo_sistema: '',
  instalada_por_eninti: true, instalador_id: '', notas: '',
};

export default function NuevaInstalacion() {
  const [params] = useSearchParams();
  const { datos: op } = useDatos<Opciones>('/admin/instalaciones/opciones');
  const [paso, setPaso] = useState(0);
  const [modoCliente, setModoCliente] = useState<'nuevo' | 'existente'>(params.get('cliente') ? 'existente' : 'nuevo');
  const [cliente, setCliente] = useState(CLIENTE_VACIO);
  const [existente, setExistente] = useState<ClienteFicha | null>(null);
  const [inst, setInst] = useState<DatosInstalacion>(INSTALACION_VACIA);
  const [equipos, setEquipos] = useState<DatosEquipo[]>([]);
  const [borrador, setBorrador] = useState<DatosEquipo | null>(null);
  const [invitar, setInvitar] = useState(true);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [horaVisita, setHoraVisita] = useState('');
  const [yaHecha, setYaHecha] = useState(false);

  // Cliente preseleccionado desde su ficha (?cliente=id)
  useEffect(() => {
    const id = params.get('cliente');
    if (id) api<ClienteFicha>(`/admin/clientes/${id}`).then(elegirExistente).catch(() => {});
  }, [params]);

  function elegirExistente(c: ClienteFicha) {
    setExistente(c);
    setInst((i) => ({ ...i, direccion: i.direccion || c.direccion || '', localidad_id: i.localidad_id || (c.localidad_id ? String(c.localidad_id) : '') }));
  }

  const correo = modoCliente === 'nuevo' ? cliente.email.trim() : existente?.email ?? '';
  const yaActivo = modoCliente === 'existente' && Boolean(existente?.acceso_activado);
  const nombreCliente = modoCliente === 'nuevo' ? cliente.nombre : existente?.nombre ?? '';
  const c = (k: keyof DatosInstalacion) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setInst({ ...inst, [k]: e.target.value });
  // Fecha pasada: se confirma que ya está hecha (solo registro). Hoy o futura: se agenda la visita de instalación
  const fechaPasada = Boolean(inst.fecha_instalacion) && inst.fecha_instalacion < hoyISO();
  const agendar = Boolean(inst.fecha_instalacion) && !fechaPasada && inst.instalada_por_eninti;
  const instalador = op?.tecnicos.find((t) => String(t.id) === String(inst.instalador_id));
  // Al cambiar la fecha o confirmar, el aviso anterior ya no aplica
  useEffect(() => setError(''), [inst.fecha_instalacion, yaHecha]);

  const continuar = () => {
    setError('');
    if (paso === 0) {
      if (modoCliente === 'existente' && !existente) return setError('Busca y elige el cliente');
      if (modoCliente === 'nuevo' && !cliente.nombre.trim()) return setError('El nombre del cliente es obligatorio');
      if (modoCliente === 'nuevo' && !inst.direccion) setInst({ ...inst, direccion: cliente.direccion, localidad_id: inst.localidad_id || cliente.localidad_id });
    }
    if (paso === 1 && !inst.direccion.trim()) return setError('La dirección de la instalación es obligatoria');
    if (paso === 1 && fechaPasada && !yaHecha) return setError('Confirma que la instalación ya está hecha o cambia la fecha');
    if (paso === 2 && borrador) return setError('Agrega o descarta el equipo que estás escribiendo');
    setPaso(paso + 1);
  };

  const crear = async () => {
    setError('');
    setGuardando(true);
    try {
      const r = await api<Resultado>('/admin/instalaciones/alta', {
        method: 'POST',
        body: {
          cliente: modoCliente === 'existente' ? { id: existente!.id } : { ...cliente, localidad_id: cliente.localidad_id || null },
          instalacion: inst,
          ya_realizada: fechaPasada && yaHecha,
          hora_visita: agendar ? horaVisita : '',
          equipos: equipos.map(equipoParaApi),
          invitar: invitar && Boolean(correo) && !yaActivo,
        },
      });
      setResultado(r);
      avisar(modoCliente === 'existente' ? 'Instalación agregada' : 'Cliente e instalación agregados');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  if (resultado) {
    return (
      <>
        <div className="tarjeta asistente centrado">
          <span className="icono-circulo chico"><Check size={30} /></span>
          <h2>Instalación creada · {resultado.codigo}</h2>
          <p className="suave">
            {nombreCliente} ya tiene su instalación.{resultado.invitacion?.enviada ? (resultado.invitacion.aviso ? ` Le avisamos por correo a ${resultado.invitacion.correo}.` : ` Le enviamos la invitación a ${resultado.invitacion.correo}.`) : ''}
          </p>
          {resultado.visita && (
            <p className="nota-info"><CalendarDays size={18} /><span>Visita de instalación agendada para el <strong>{fechaCorta(resultado.visita.fecha_programada)}{resultado.visita.hora_inicio ? ` a las ${resultado.visita.hora_inicio.slice(0, 5)}` : ''}</strong>{instalador ? ` con ${instalador.nombre}` : ''}.</span></p>
          )}
          {resultado.invitacion && !resultado.invitacion.enviada && <Aviso>La instalación quedó creada, pero no se pudo enviar la invitación: {resultado.invitacion.error}. Puedes reenviarla desde la ficha del cliente.</Aviso>}
          <div className="acciones centro">
            <Link to={`/admin/clientes/${resultado.cliente_id}`} className="boton secundario chico">Ver cliente</Link>
            {resultado.visita && <Link to={`/admin/mantenciones/${resultado.visita.id}`} className="boton secundario chico">Ver la visita</Link>}
            <Link to={`/admin/instalaciones/${resultado.instalacion_id}`} className="boton primario chico">Ver instalación</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Volver a="/admin/instalaciones" texto="Instalaciones" />
      <div className="asistente-b">
      <nav className="pasos-lateral tarjeta" aria-label="Pasos">
        {PASOS.map(([t, d], k) => (
          <button key={t} type="button" className={`${k === paso ? 'actual' : ''} ${k < paso ? 'hecho' : ''}`} aria-current={k === paso ? 'step' : undefined}
            disabled={k > paso} onClick={() => k < paso && setPaso(k)}>
            <b>{k < paso ? <Check size={14} strokeWidth={3} /> : k + 1}</b><span><strong>{t}</strong><small>{d}</small></span>
          </button>
        ))}
      </nav>
      <div className="asistente-b-contenido">

      {paso === 0 && (
        <div className="tarjeta asistente asistente-paso">
          <div>
            <h2>{modoCliente === 'nuevo' ? 'Datos del cliente' : 'Elegir un cliente registrado'}</h2>
            <p className="suave asistente-sub">{modoCliente === 'nuevo'
              ? <>¿Ya está registrado? <button type="button" className="enlace-subrayado" onClick={() => setModoCliente('existente')}>Buscar un cliente existente</button></>
              : <>¿Es un cliente nuevo? <button type="button" className="enlace-subrayado" onClick={() => setModoCliente('nuevo')}>Agregar sus datos</button></>}</p>
          </div>
          {modoCliente === 'nuevo' ? (
            <div className="asistente-campos">
              <div className="campo-flotante"><label>Tipo de cliente</label>
                <Segmentos etiqueta="Tipo de cliente" opciones={[['persona', 'Persona'], ['empresa', 'Empresa']]} valor={cliente.es_empresa ? 'empresa' : 'persona'}
                  cambiar={(v) => setCliente({ ...cliente, es_empresa: v === 'empresa' })} /></div>
              <Campo etiqueta={cliente.es_empresa ? 'Razón social' : 'Nombre completo'} placeholder={cliente.es_empresa ? 'Ej: Solar Norte SpA' : 'Ej: María Rojas Pérez'} value={cliente.nombre} onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })} />
              <div className="lateral-dos">
                <Campo etiqueta="RUT" placeholder="12.345.678-9" value={cliente.rut} onChange={(e) => setCliente({ ...cliente, rut: e.target.value })} onBlur={() => setCliente({ ...cliente, rut: formatearRut(cliente.rut) })} ayuda="Puede terminar en K" />
                <Campo etiqueta="Teléfono" type="tel" placeholder="+56 9 1234 5678" value={cliente.telefono} onChange={(e) => setCliente({ ...cliente, telefono: e.target.value })} />
              </div>
              <Campo etiqueta="Correo" type="email" placeholder="nombre@correo.cl" value={cliente.email} onChange={(e) => setCliente({ ...cliente, email: e.target.value })} ayuda="Le enviaremos el acceso a su portal" />
              <div className="lateral-dos">
                <Campo etiqueta="Dirección" placeholder="Calle y número" value={cliente.direccion} onChange={(e) => setCliente({ ...cliente, direccion: e.target.value })} />
                <Selector etiqueta="Comuna" value={cliente.localidad_id} onChange={(e) => setCliente({ ...cliente, localidad_id: e.target.value })}>
                  <option value="">Sin indicar</option>
                  {op?.localidades.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                </Selector>
              </div>
            </div>
          ) : (
            <BuscarCliente elegido={existente} elegir={(id) => api<ClienteFicha>(`/admin/clientes/${id}`).then(elegirExistente)} />
          )}
        </div>
      )}

      {paso === 1 && (
        <div className="tarjeta asistente">
          <h2>Instalación</h2>
          <div className="formulario dos">
            <CamposInstalacion f={inst} c={c} setF={setInst} op={op} codigo="INS-…" />
          </div>
          {fechaPasada && (
            <div className="aviso aviso-info fecha-aviso">
              <p>Esta fecha ya pasó. ¿La instalación ya está hecha y solo quieres registrarla?</p>
              <label className="check"><input type="checkbox" checked={yaHecha} onChange={(e) => setYaHecha(e.target.checked)} /> <span>Sí, ya está hecha</span></label>
            </div>
          )}
          {agendar && (
            <div className="aviso aviso-info fecha-aviso">
              <p><CalendarDays size={18} /> Se agendará la visita de instalación para el <strong>{fechaCorta(inst.fecha_instalacion)}</strong>{instalador ? ` con ${instalador.nombre}` : '. Puedes asignar el técnico ahora o después en el calendario'}.</p>
              <Campo etiqueta="Hora (opcional)" type="time" value={horaVisita} onChange={(e) => setHoraVisita(e.target.value)} />
            </div>
          )}
        </div>
      )}

      {paso === 2 && (
        <div className="tarjeta asistente">
          <header>
            <h2>Equipos instalados</h2>
            {!borrador && <button type="button" className="boton primario mini" onClick={() => setBorrador({ ...EQUIPO_VACIO, fecha_instalacion: inst.fecha_instalacion, vida_util_anios: '25' })}><Plus size={16} /> Agregar equipo</button>}
          </header>
          {equipos.length === 0 && !borrador && <p className="suave">Sin equipos todavía (puedes agregarlos después).</p>}
          <ul className="lista-equipos">
            {equipos.map((e, k) => (
              <li key={k}>
                <strong>{TIPOS_EQUIPO[e.tipo]}</strong><span>{describirEquipo({ ...e, cantidad: e.cantidad })}</span><span className="suave">{e.marca || '—'}</span>
                <span className="suave">{e.vida_util_anios ? `Vida útil ${e.vida_util_anios} años` : ''}</span>
                <button type="button" className="icono-boton chico" aria-label="Quitar" onClick={() => setEquipos(equipos.filter((_, j) => j !== k))}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
          {borrador && (
            <div className="borrador">
              <CamposEquipo e={borrador} cambiar={setBorrador} />
              <div className="botones">
                <button type="button" className="boton secundario mini" onClick={() => setBorrador(null)}>Descartar</button>
                <button type="button" className="boton primario mini" onClick={() => { setEquipos([...equipos, borrador]); setBorrador(null); }}>Agregar a la lista</button>
              </div>
            </div>
          )}
        </div>
      )}

      {paso === 3 && (
        <div className="tarjeta asistente">
          <h2>Revisa antes de crear</h2>
          <dl className="datos columnas dos">
            <div><dt>Cliente</dt><dd>{nombreCliente}{modoCliente === 'nuevo' && cliente.rut ? ` · ${cliente.rut}` : existente?.rut ? ` · ${existente.rut}` : ''}{modoCliente === 'nuevo' ? ' (nuevo)' : ''}</dd></div>
            <div><dt>Equipos</dt><dd>{equipos.length ? `${equipos.length} tipos · ${equipos.reduce((s, e) => s + Number(e.cantidad || 1), 0)} unidades` : 'Sin equipos'}</dd></div>
            <div><dt>Instalación</dt><dd>{inst.nombre || inst.direccion}</dd></div>
            <div><dt>Sistema</dt><dd>{[inst.tipo_sistema && SISTEMAS_LARGO[inst.tipo_sistema], inst.potencia_kwp && `${inst.potencia_kwp} kWp`].filter(Boolean).join(' · ') || '—'}</dd></div>
            <div><dt>Fecha</dt><dd>{agendar
              ? `Se agenda el ${fechaCorta(inst.fecha_instalacion)}${horaVisita ? ` a las ${horaVisita}` : ''} · ${instalador ? instalador.nombre : 'sin técnico'}`
              : inst.fecha_instalacion ? `Ya hecha el ${fechaCorta(inst.fecha_instalacion)} (solo registro)` : 'Sin fecha'}</dd></div>
          </dl>
          
          {yaActivo ? (
            <p className="suave nota">El cliente ya tiene cuenta: verá la instalación al ingresar.</p>
          ) : correo ? (
            <label className="check arriba"><input type="checkbox" checked={invitar} onChange={(e) => setInvitar(e.target.checked)} /> <span>Enviar invitación al portal a <strong>{correo}</strong></span></label>
          ) : (
            <p className="suave nota">Sin correo: podrás invitarlo después desde su ficha.</p>
          )}
        </div>
      )}

      <Aviso>{error}</Aviso>
      </div>
      </div>
      <div className="barra-fija">
        {paso === 0
          ? <Link to="/admin/instalaciones" className="boton suave">Cancelar</Link>
          : <button type="button" className="boton suave" onClick={() => setPaso(paso - 1)}>Atrás</button>}
        <span className="barra-fija-botones">
          <span className="suave barra-fija-paso">Paso {paso + 1} de 4</span>
          {paso < 3
            ? <button type="button" className="boton primario" onClick={continuar}>Continuar</button>
            : <button type="button" className="boton primario" disabled={guardando} onClick={crear}>{guardando ? 'Creando…' : 'Crear instalación'}</button>}
        </span>
      </div>
    </>
  );
}

function BuscarCliente({ elegido, elegir }: { elegido: ClienteFicha | null; elegir: (id: number) => void }) {
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<ClienteBuscado[]>([]);
  useEffect(() => {
    const t = setTimeout(() => api<{ clientes: ClienteBuscado[] }>(`/admin/clientes?filtro=activos&q=${encodeURIComponent(q.trim())}`).then((r) => setLista(r.clientes)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="formulario">
      <label className="buscador-icono"><Search size={18} /><input className="buscador" type="search" placeholder="Buscar por nombre, RUT o correo" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="opciones-radio">
        {lista.slice(0, 6).map((c) => (
          <label key={c.id} className={elegido?.id === c.id ? 'elegida' : ''}>
            <input type="radio" name="cliente" checked={elegido?.id === c.id} onChange={() => elegir(c.id)} />
            <span><strong>{c.nombre}</strong><small>{[c.rut, c.localidad].filter(Boolean).join(' · ') || 'Sin RUT'}</small></span>
          </label>
        ))}
        {lista.length === 0 && <p className="suave">No hay clientes que coincidan.</p>}
      </div>
    </div>
  );
}
