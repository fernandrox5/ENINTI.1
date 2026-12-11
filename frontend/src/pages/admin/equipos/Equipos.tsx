// Equipos: todos los equipos de todas las instalaciones, con qué es, dónde está, desde cuándo, cuánta vida útil
// ha usado (%) y si está operativo o hay que cambiarlo. Buscador, filtros y Excel con lo que se está viendo.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { descargar } from '../../../api';
import { avisar } from '../../../avisos';
import { Aviso, Cargando, Etiqueta, Vacio, type Tono } from '../../../componentes';
import { BarraFiltros, aParams, useBusqueda, type DefFiltro, type Seleccion } from '../../../filtros';
import { fechaCorta } from '../../../formato';
import type { Localidad } from '../clientes/Clientes';

type Estado = 'operativo' | 'revisar' | 'cambiar' | 'retirado' | 'sin_datos';
interface Equipo {
  id: number; tipo: string; marca: string | null; modelo: string | null; cantidad: number; numero_serie: string | null;
  potencia_unitaria_w: string | null; capacidad_kwh: string | null; fecha_instalacion: string | null; garantia_hasta: string | null;
  vida_util_anios: number | null; fin_vida: string | null; pct: number | null; estado: Estado; garantia: 'vigente' | 'vencida' | 'sin_dato';
  activo: boolean; instalacion_id: number; instalacion: string | null; instalacion_codigo: string; localidad: string | null; cliente_id: number; cliente: string;
}
interface Listado { equipos: Equipo[]; total: number; pagina: number; por_pagina: number; resumen: Record<Estado, number> }

const ESTADO: Record<Estado, [Tono, string]> = {
  operativo: ['buena', 'Operativo'], revisar: ['alerta', 'Revisar pronto'], cambiar: ['mala', 'Cambiar'], retirado: ['neutra', 'Retirado'], sin_datos: ['neutra', 'Sin datos'],
};
const TIPO: Record<string, string> = { panel: 'Paneles', inversor: 'Inversor', bateria: 'Batería', estructura: 'Estructura', medidor: 'Medidor', otro: 'Otro' };

// "Le quedan 3 años y 2 meses", "Le quedan 5 meses", "Cumplida hace 1 año"
function queda(fin: string | null) {
  if (!fin) return 'Falta fecha de instalación o vida útil';
  const hoy = new Date();
  const f = new Date(`${fin}T12:00:00`);
  let meses = (f.getFullYear() - hoy.getFullYear()) * 12 + (f.getMonth() - hoy.getMonth());
  if (f.getDate() < hoy.getDate()) meses -= 1;
  const texto = (m: number) => {
    const a = Math.floor(m / 12), r = m % 12;
    return [a ? `${a} ${a === 1 ? 'año' : 'años'}` : '', r ? `${r} ${r === 1 ? 'mes' : 'meses'}` : ''].filter(Boolean).join(' y ') || 'menos de un mes';
  };
  return meses >= 0 ? `Le quedan ${texto(meses)}` : `Cumplida hace ${texto(-meses)}`;
}

export default function Equipos() {
  const navegar = useNavigate();
  const { texto, setTexto, valor: q } = useBusqueda();
  const [seleccion, setSeleccion] = useState<Seleccion>({});
  const [pagina, setPagina] = useState(1);
  const [bajando, setBajando] = useState(false);
  useEffect(() => setPagina(1), [q, seleccion]);
  const { datos: localidades } = useDatos<Localidad[]>('/admin/clientes/localidades');
  const filtros: DefFiltro[] = [
    { clave: 'estado', titulo: 'Estado', opciones: (Object.keys(ESTADO) as Estado[]).map((e) => ({ valor: e, texto: ESTADO[e][1] })) },
    { clave: 'tipo', titulo: 'Equipo', opciones: Object.entries(TIPO).map(([valor, t]) => ({ valor, texto: t })) },
    { clave: 'localidades', titulo: 'Comuna', opciones: (localidades ?? []).map((l) => ({ valor: String(l.id), texto: l.nombre })) },
    { clave: 'garantia', titulo: 'Garantía', opciones: [{ valor: 'vigente', texto: 'Vigente' }, { valor: 'vencida', texto: 'Vencida' }, { valor: 'sin_dato', texto: 'Sin dato' }] },
  ];
  const consulta = new URLSearchParams({ ...aParams(seleccion), ...(q ? { q } : {}) });
  const { datos, error, cargando } = useDatos<Listado>(`/admin/equipos?${consulta}&pagina=${pagina}`);
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.por_pagina)) : 1;
  const r = datos?.resumen;
  const filtrarEstado = (e: Estado) => setSeleccion({ ...seleccion, estado: [e] });

  const excel = async () => {
    setBajando(true);
    try { await descargar(`/admin/equipos/excel?${consulta}`, `Syntia_Equipos_${new Date().toLocaleDateString('en-CA')}.xlsx`); }
    catch (e) { avisar((e as Error).message, { tipo: 'error' }); } finally { setBajando(false); }
  };

  return (
    <>
      <section className="kpis" aria-label="Estado de los equipos">
        <button type="button" className="kpi" onClick={() => filtrarEstado('operativo')}><span className="kpi-titulo">Operativos</span><strong className="kpi-valor">{r?.operativo ?? '—'}</strong><span className="kpi-enlace">Ver ›</span></button>
        <button type="button" className="kpi" onClick={() => filtrarEstado('revisar')}><span className="kpi-titulo">Revisar pronto</span><strong className="kpi-valor">{r?.revisar ?? '—'}</strong><span className="kpi-enlace">Menos de 1 año de vida ›</span></button>
        <button type="button" className={`kpi ${r?.cambiar ? 'mala' : ''}`} onClick={() => filtrarEstado('cambiar')}><span className="kpi-titulo">Cambiar</span><strong className="kpi-valor">{r?.cambiar ?? '—'}</strong><span className="kpi-enlace">Vida útil cumplida ›</span></button>
        <button type="button" className="kpi" onClick={() => filtrarEstado('sin_datos')}><span className="kpi-titulo">Sin datos</span><strong className="kpi-valor">{r?.sin_datos ?? '—'}</strong><span className="kpi-enlace">Completar fecha o vida útil ›</span></button>
      </section>

      <div className="barra-acciones">
        <span className="suave" style={{ fontSize: 13 }}>La vida usada se calcula con la fecha de instalación y los años de vida útil de cada equipo.</span>
        <button type="button" className="boton secundario" disabled={bajando} onClick={excel}><Download size={16} aria-hidden="true" /> {bajando ? 'Preparando…' : 'Descargar Excel'}</button>
      </div>
      <BarraFiltros busqueda={texto} setBusqueda={setTexto} placeholder="Buscar por marca, modelo, N° de serie, instalación, cliente o RUT"
        filtros={filtros} seleccion={seleccion} cambiar={setSeleccion} mostrando={datos?.equipos.length} total={datos?.total} />

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.equipos.length === 0 ? <Vacio>No hay equipos con esta búsqueda o filtros.</Vacio> : (
        <div className="tabla">
          <table>
            <thead><tr><th>Equipo</th><th>Instalación</th><th>Instalado</th><th>Vida útil usada</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {datos.equipos.map((e) => {
                const [tono, nombre] = ESTADO[e.estado];
                return (
                  <tr key={e.id} className="clic" onClick={() => navegar(`/admin/instalaciones/${e.instalacion_id}`)}>
                    <td><strong>{TIPO[e.tipo] ?? e.tipo}{e.cantidad > 1 ? ` × ${e.cantidad}` : ''}</strong>
                      <small>{[e.marca, e.modelo].filter(Boolean).join(' ') || 'Sin marca ni modelo'}{e.numero_serie ? ` · S/N ${e.numero_serie}` : ''}</small></td>
                    <td>{e.instalacion || e.instalacion_codigo}<small>{e.cliente}{e.localidad ? ` · ${e.localidad}` : ''}</small></td>
                    <td>{e.fecha_instalacion ? fechaCorta(e.fecha_instalacion) : '—'}
                      <small>{e.garantia === 'vigente' ? `Garantía hasta ${fechaCorta(e.garantia_hasta)}` : e.garantia === 'vencida' ? 'Garantía vencida' : 'Sin garantía registrada'}</small></td>
                    <td className="vida-celda">
                      {e.pct === null ? <span className="suave">—</span> : (
                        <span className="vida-barra" role="img" aria-label={`${e.pct} % de la vida útil usada`}>
                          <span className={`vida-relleno ${e.estado}`} style={{ width: `${e.pct}%` }} />
                        </span>
                      )}
                      <span className="vida-texto">{e.pct === null ? '' : <strong>{e.pct} %</strong>}<small>{e.estado === 'retirado' ? 'Retirado' : queda(e.fin_vida)}</small></span>
                    </td>
                    <td><Etiqueta tono={tono}>{nombre}</Etiqueta></td>
                    <td className="num"><Link to={`/admin/instalaciones/${e.instalacion_id}`} className="accion-fila" onClick={(ev) => ev.stopPropagation()}>Ver ›</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      {datos && datos.total > datos.por_pagina && (
        <div className="paginacion">
          <span className="suave">Página {pagina} de {paginas}</span>
          <div className="acciones">
            <button type="button" className="boton secundario chico" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Ver anteriores</button>
            <button type="button" className="boton secundario chico" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Ver siguientes</button>
          </div>
        </div>
      )}
    </>
  );
}
