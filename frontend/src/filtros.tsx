// Buscador y filtros de las listas (maqueta "A · Buscador + filtros en menús"): un buscador, botones de filtro
// que abren una lista para marcar, y debajo los filtros activos para quitarlos de a uno o todos juntos.
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface OpcionFiltro { valor: string; texto: string }
export interface DefFiltro { clave: string; titulo: string; opciones: OpcionFiltro[]; unico?: boolean }
export type Seleccion = Record<string, string[]>;

// Lee y escribe los filtros como texto para la URL de la API (valores separados por coma)
export const aParams = (sel: Seleccion) => Object.fromEntries(Object.entries(sel).filter(([, v]) => v.length).map(([k, v]) => [k, v.join(',')]));

// Texto de búsqueda que espera a que se deje de escribir
export function useBusqueda(espera = 300) {
  const [texto, setTexto] = useState('');
  const [valor, setValor] = useState('');
  useEffect(() => { const t = setTimeout(() => setValor(texto.trim()), espera); return () => clearTimeout(t); }, [texto, espera]);
  return { texto, setTexto, valor };
}

function MenuFiltro({ def, elegidos, cambiar }: { def: DefFiltro; elegidos: string[]; cambiar: (v: string[]) => void }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);
  const textos = def.opciones.filter((o) => elegidos.includes(o.valor)).map((o) => o.texto);
  const resumen = textos.length === 0 ? '' : textos.length === 1 ? textos[0] : `${textos.length}`;
  const alternar = (v: string) => {
    if (def.unico) { cambiar(elegidos.includes(v) ? [] : [v]); setAbierto(false); return; }
    cambiar(elegidos.includes(v) ? elegidos.filter((x) => x !== v) : [...elegidos, v]);
  };
  return (
    <div className="filtro-caja" ref={caja}>
      <button type="button" className={`filtro-boton ${elegidos.length ? 'on' : ''}`} aria-expanded={abierto} aria-haspopup="true" onClick={() => setAbierto(!abierto)}>
        {def.titulo}{resumen && <>: <b>{resumen}</b></>}<ChevronDown size={14} aria-hidden="true" />
      </button>
      {abierto && (
        <div className="filtro-menu" role="group" aria-label={def.titulo}>
          {def.opciones.map((o) => {
            const on = elegidos.includes(o.valor);
            return (
              <button key={o.valor} type="button" role={def.unico ? 'menuitemradio' : 'menuitemcheckbox'} aria-checked={on} onClick={() => alternar(o.valor)}>
                <span className={`filtro-check ${def.unico ? 'radio' : ''} ${on ? 'on' : ''}`}>{on && <Check size={12} strokeWidth={3} />}</span>{o.texto}
              </button>
            );
          })}
          {!def.unico && elegidos.length > 0 && <button type="button" className="filtro-quitar" onClick={() => cambiar([])}>Quitar este filtro</button>}
        </div>
      )}
    </div>
  );
}

export function BarraFiltros({ busqueda, setBusqueda, placeholder, filtros, seleccion, cambiar, mostrando, total, fijos = {} }: {
  busqueda: string; setBusqueda: (t: string) => void; placeholder: string; filtros: DefFiltro[]; seleccion: Seleccion;
  cambiar: (s: Seleccion) => void; mostrando?: number; total?: number; fijos?: Seleccion;
}) {
  // Filtros activos (los que vienen por defecto, como "Pagado", también se pueden quitar)
  const activos = filtros.flatMap((f) => (seleccion[f.clave] ?? []).map((v) => ({ clave: f.clave, valor: v, texto: `${f.titulo}: ${f.opciones.find((o) => o.valor === v)?.texto ?? v}` })));
  const hay = activos.length > 0 || busqueda.trim() !== '';
  const limpiar = () => { setBusqueda(''); cambiar({ ...Object.fromEntries(filtros.map((f) => [f.clave, []])), ...fijos }); };
  return (
    <div className="barra-filtros">
      <div className="barra-filtros-fila">
        <label className="buscador-lista"><Search size={18} aria-hidden="true" />
          <input type="search" placeholder={placeholder} aria-label={placeholder} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          {busqueda && <button type="button" aria-label="Borrar búsqueda" onClick={() => setBusqueda('')}><X size={16} /></button>}
        </label>
        {filtros.map((f) => <MenuFiltro key={f.clave} def={f} elegidos={seleccion[f.clave] ?? []} cambiar={(v) => cambiar({ ...seleccion, [f.clave]: v })} />)}
      </div>
      {hay && (
        <div className="filtros-activos">
          {mostrando !== undefined && total !== undefined && <span className="suave">Mostrando {mostrando} de {total} ·</span>}
          {busqueda.trim() && <span className="filtro-activo">“{busqueda.trim()}”<button type="button" aria-label="Quitar búsqueda" onClick={() => setBusqueda('')}><X size={14} /></button></span>}
          {activos.map((a) => (
            <span key={`${a.clave}-${a.valor}`} className="filtro-activo">{a.texto}
              <button type="button" aria-label={`Quitar ${a.texto}`} onClick={() => cambiar({ ...seleccion, [a.clave]: (seleccion[a.clave] ?? []).filter((x) => x !== a.valor) })}><X size={14} /></button></span>
          ))}
          <button type="button" className="filtros-limpiar" onClick={limpiar}>Limpiar filtros</button>
        </div>
      )}
    </div>
  );
}
