// Registrar un pago a mano (maqueta B): primero "¿Quién está pagando?" y luego una sola columna con la tabla de
// meses, medio, fecha y monto. Abajo queda fija la barra con el total y "Registrar pago".
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../../../api';
import { useDatos } from '../../../useDatos';
import { Aviso, Campo, Cargando, Etiqueta, Selector, Vacio, Volver } from '../../../componentes';
import { FRECUENCIAS, fechaCorta, hoyISO, iniciales, mes, pesos } from '../../../formato';
import type { FilaSuscripcion } from '../suscripciones/Suscripciones';
import { avisar } from '../../../avisos';
import { useBusqueda } from '../../../filtros';

interface Datos {
  id: number; codigo: string; estado: string; tipo_nombre: string; monto_pactado: number; frecuencia_pago: string; pagado_hasta: string | null;
  periodos_adeudados: number; monto_adeudado: number; cliente_id: number; cliente_nombre: string; instalacion_nombre: string | null;
  instalacion_codigo: string; ultima_gestion: string | null; tarjeta: string | null;
  periodos: { inicio: string; periodo: string; vencido: boolean }[];
}
const MEDIOS_MANUALES: [string, string][] = [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['deposito', 'Depósito'], ['tarjeta', 'Tarjeta presencial']];
const MESES_PERIODO: Record<string, number> = { mensual: 1, trimestral: 3, semestral: 6, anual: 12 };
// Último día que cubre el pago: mismo día del mes siguiente, menos uno
const finPeriodo = (inicio: string, frecuencia: string) => {
  const [a, m, dia] = inicio.slice(0, 10).split('-').map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + (MESES_PERIODO[frecuencia] ?? 1), dia - 1));
  return fin.toISOString().slice(0, 10);
};

export default function RegistrarPago() {
  const [params, setParams] = useSearchParams();
  const susId = params.get('suscripcion');
  const clienteId = params.get('cliente');
  if (!susId) return <ElegirSuscripcion clienteId={clienteId} elegir={(id) => setParams({ suscripcion: String(id) })} />;
  return <Formulario key={susId} susId={susId} otro={() => setParams({})} />;
}

function ElegirSuscripcion({ clienteId, elegir }: { clienteId: string | null; elegir: (id: number) => void }) {
  const { texto, setTexto, valor: busqueda } = useBusqueda();
  const p = new URLSearchParams({ estado: 'vigente' });
  if (busqueda) p.set('q', busqueda);
  if (clienteId) p.set('cliente', clienteId);
  const { datos, cargando } = useDatos<{ suscripciones: FilaSuscripcion[] }>(`/admin/suscripciones?${p}`);
  useEffect(() => { if (clienteId && datos?.suscripciones.length === 1) elegir(datos.suscripciones[0].id); }, [clienteId, datos, elegir]);
  // Primero los que deben y los que vencen pronto
  const filas = [...(datos?.suscripciones ?? [])].sort((x, y) => (y.periodos_adeudados - x.periodos_adeudados) || (x.dias_restantes - y.dias_restantes));
  const estado = (s: FilaSuscripcion) => s.periodos_adeudados > 0
    ? <Etiqueta tono="mala">{s.periodos_adeudados === 1 ? 'Debe 1 mes' : `Debe ${s.periodos_adeudados} meses`}</Etiqueta>
    : s.dias_restantes <= 30 ? <Etiqueta tono="alerta">{s.dias_restantes <= 0 ? 'Vence hoy' : `Vence en ${s.dias_restantes} días`}</Etiqueta>
      : <Etiqueta tono="buena">Al día</Etiqueta>;
  return (
    <div className="pago-paso">
      <Volver a="/admin/pagos" texto="Pagos" />
      <div><h2 className="pago-titulo">¿Quién está pagando?</h2><p className="suave pago-sub">Primero aparecen los que deben o vencen pronto.</p></div>
      <div className="campo-flotante">
        <label htmlFor="buscar-pago">Buscar cliente</label>
        <span className="campo-caja"><Search size={18} className="campo-icono" aria-hidden="true" />
          <input id="buscar-pago" type="search" placeholder="Nombre, RUT o instalación" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></span>
        <small>Nombre, RUT o instalación</small>
      </div>
      {cargando && !datos ? <Cargando /> : filas.length === 0 ? <Vacio>No hay planes vigentes que coincidan.</Vacio> : (
        <div className="tabla"><table>
          <thead><tr><th>Cliente</th><th>Plan</th><th>Estado</th><th /></tr></thead>
          <tbody>{filas.map((s) => (
            <tr key={s.id} className="clic" onClick={() => elegir(s.id)}>
              <td><span className="pago-cliente"><span className="avatar-chico">{iniciales(s.cliente_nombre)}</span>
                <span><strong>{s.cliente_nombre}</strong><small>{s.instalacion_nombre || s.direccion} · {s.codigo}</small></span></span></td>
              <td>{s.tipo_nombre} · {pesos(s.monto_pactado)}</td>
              <td>{estado(s)}</td>
              <td className="num"><button type="button" className="accion-fila" onClick={(e) => { e.stopPropagation(); elegir(s.id); }}>Elegir ›</button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}

function Formulario({ susId, otro }: { susId: string; otro: () => void }) {
  const navegar = useNavigate();
  const { datos: d, error } = useDatos<Datos>(`/admin/pagos/registrar/${susId}`);
  const [f, setF] = useState({ monto_periodo: '', fecha_pago: hoyISO(), medio_pago: 'efectivo', referencia: '', observaciones: '' });
  const [n, setN] = useState(1);
  const [falla, setFalla] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { if (d) setF((x) => (x.monto_periodo ? x : { ...x, monto_periodo: String(d.monto_pactado) })); }, [d]);

  if (!d) return <><Volver a="/admin/pagos" texto="Pagos" />{error ? <Aviso>{error}</Aviso> : <Cargando />}</>;
  // Meses que se pueden pagar: los pendientes y el próximo (se registra desde 7 días antes; sin adelantos)
  const diasHasta = (inicio: string) => Math.round((new Date(`${inicio.slice(0, 10)}T12:00:00`).getTime() - new Date(`${hoyISO()}T12:00:00`).getTime()) / 86400000);
  const periodos = d.periodos.map((x) => ({ ...x, faltan: diasHasta(x.inicio) }));
  const habilitados = periodos.filter((x) => x.faltan <= 7);
  const sel = habilitados.slice(0, n).map((x) => x.periodo);
  const monto = Number(f.monto_periodo) || 0;
  const total = monto * sel.length;
  const temprano = habilitados.length === 0 && periodos.length > 0;

  const registrar = async () => {
    setFalla('');
    if (!sel.length) return setFalla(temprano ? `El próximo mes se puede registrar desde 7 días antes (faltan ${periodos[0].faltan} días)` : 'Este plan no tiene meses por pagar');
    if (!monto) return setFalla('Escribe el monto recibido');
    setGuardando(true);
    try {
      const r = await api<{ total: number; ids: number[] }>('/admin/pagos', { method: 'POST', body: { ...f, suscripcion_id: d.id, periodos: sel, monto_periodo: monto } });
      avisar(r.ids.length === 1 ? 'Pago registrado' : `${r.ids.length} pagos registrados`, { sub: `${d.cliente_nombre} · $${Math.round(r.total).toLocaleString('es-CL')}`, accion: { texto: 'Ver plan ›', ir: `/admin/suscripciones/${d.id}` } });
      navegar('/admin/pagos');
    } catch (e) { setFalla((e as Error).message); setGuardando(false); }
  };

  return (
    <div className="pago-paso pago-form">
      <Volver a="/admin/pagos" texto="Pagos" />
      <div><h2 className="pago-titulo">Registrar un pago</h2><p className="suave pago-sub">Para efectivo, transferencia o depósito. Los pagos con tarjeta y del portal se registran solos.</p></div>
      <div className="tarjeta pago-tarjeta">
        <div className="campo-flotante">
          <label>Cliente</label>
          <span className="campo-caja pago-elegido"><span><strong>{d.cliente_nombre}</strong> · {d.instalacion_nombre || d.instalacion_codigo} · {d.tipo_nombre}</span>
            <button type="button" className="accion-fila" onClick={otro}>Cambiar</button></span>
          <small>Pagado hasta {d.pagado_hasta ? fechaCorta(d.pagado_hasta) : '— (sin pagos)'}{d.tarjeta ? ` · tarjeta ${d.tarjeta}` : ''}</small>
        </div>
        <div className="campo-flotante">
          <label>Meses que paga</label>
          {periodos.length === 0 ? <p className="suave">Este plan no tiene meses por pagar.</p> : (
            <div className="tabla"><table>
              <thead><tr><th style={{ width: 44 }} /><th>Mes</th><th>Estado</th><th className="num">Monto</th></tr></thead>
              <tbody>{periodos.map((x, k) => {
                const puede = x.faltan <= 7;
                const marcado = puede && k < n;
                return (
                  <tr key={x.periodo} className={puede ? 'clic' : 'retirado'} onClick={() => puede && setN(marcado && k === n - 1 ? Math.max(1, k) : k + 1)}>
                    <td><input type="checkbox" className="pago-check" checked={marcado} disabled={!puede} readOnly aria-label={`Pagar ${mes(x.periodo)}`} /></td>
                    <td><strong className="mayuscula">{mes(x.periodo)}</strong><small>{fechaCorta(x.inicio)} al {fechaCorta(finPeriodo(x.inicio, d.frecuencia_pago))}</small></td>
                    <td>{x.vencido ? <Etiqueta tono="mala">Pendiente</Etiqueta> : puede ? <Etiqueta tono="alerta">Próximo</Etiqueta> : <span className="suave">Se registra desde 7 días antes (faltan {x.faltan})</span>}</td>
                    <td className="num">{pesos(monto || d.monto_pactado)}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </div>
        <div className="formulario dos">
          <Selector etiqueta="Medio de pago" value={f.medio_pago} onChange={(e) => setF({ ...f, medio_pago: e.target.value })}>
            {MEDIOS_MANUALES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </Selector>
          <Campo etiqueta="Fecha del pago" type="date" max={hoyISO()} value={f.fecha_pago} onChange={(e) => setF({ ...f, fecha_pago: e.target.value })} />
          <Campo etiqueta="Monto recibido por mes" type="number" min="1" value={f.monto_periodo} onChange={(e) => setF({ ...f, monto_periodo: e.target.value })}
            ayuda={`El plan cobra ${pesos(d.monto_pactado)} ${FRECUENCIAS[d.frecuencia_pago]}`} accion={<span className="suave">CLP</span>} />
          <Campo etiqueta={f.medio_pago === 'efectivo' ? 'N° de recibo (opcional)' : 'N° de operación (opcional)'} placeholder="Ej: 00123" value={f.referencia} onChange={(e) => setF({ ...f, referencia: e.target.value })} />
          <div className="completo"><Campo etiqueta="Nota (opcional)" placeholder="Ej: pagó en la oficina" value={f.observaciones} onChange={(e) => setF({ ...f, observaciones: e.target.value })} /></div>
        </div>
        <Aviso>{falla}</Aviso>
      </div>
      <div className="barra-fija">
        <span className="barra-fija-total">Total a registrar <strong>{pesos(total)}</strong> <span className="suave">· {sel.length} {sel.length === 1 ? 'mes' : 'meses'}</span></span>
        <span className="barra-fija-botones">
          <Link to="/admin/pagos" className="boton suave">Cancelar</Link>
          <button type="button" className="boton primario" disabled={guardando || !sel.length} onClick={registrar}>{guardando ? 'Guardando…' : 'Registrar pago'}</button>
        </span>
      </div>
    </div>
  );
}
