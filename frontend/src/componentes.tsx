// Componentes de interfaz comunes (estilo de los mockups de Syntia)
import { Component, useEffect, useId, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { avisar } from './avisos';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CalendarDays, Check, ChevronLeft, Clock, Loader2, MinusCircle, X, type LucideIcon } from 'lucide-react';

// Marca de Syntia: la S circular con dos barras (en el color del texto: negro en la app)
export const S_SYNTIA = 'M1533 567A695 695 0 0 0 270 965A290 293 0 0 0 563 1258L1095 1258A116 116 0 0 0 1095 1026L563 1026A61 61 0 0 1 502 965A463 463 0 0 1 1323 673Z';
export function MarcaSyntia({ tamano = 30, color = 'currentColor', className }: { tamano?: number; color?: string; className?: string }) {
  return (
    <svg className={className} width={tamano} height={tamano} viewBox="260 263 1410 1405" aria-hidden="true">
      <path d={S_SYNTIA} fill={color} />
      <path d={S_SYNTIA} fill={color} transform="rotate(180 965 965)" />
    </svg>
  );
}

// Logo de Syntia: dos flechas amarillas y el nombre (sin círculo de fondo)
// variante "amarilla": flechas rellenas · "linea": la S circular de Syntia en negro con "Syntia." (menús y acceso)
export function Logo({ tamano = 30, texto = true, variante = 'amarilla' }: { tamano?: number; texto?: boolean; variante?: 'amarilla' | 'linea' }) {
  if (variante === 'linea') {
    return (
      <span className="logo">
        <MarcaSyntia tamano={tamano} />
        {texto && <span className="logo-texto">Syntia.</span>}
      </span>
    );
  }
  return (
    <span className="logo">
      <svg width={tamano} height={tamano} viewBox="0 0 26 24" aria-hidden="true">
        <path d="M1 4h6.5l8 8-8 8H1l8-8z" fill="#F2B200" />
        <path d="M9.5 4H16l8 8-8 8H9.5l8-8z" fill="#FFCE3D" />
      </svg>
      {texto && <span className="logo-texto">Syntia</span>}
    </span>
  );
}

export function Marca({ sub }: { sub?: string }) {
  return (
    <Link to="/" className="marca" aria-label="Syntia, ir al inicio">
      <Logo variante="linea" tamano={30} />
      {sub && <small className="marca-sub">{sub}</small>}
    </Link>
  );
}

// Título de la página. Con ícono: encabezado de módulo (ícono amarillo, título y una línea de apoyo).
// Sin ícono: título de dos tonos ("Hola, Camila. Así están tus instalaciones.")
export function Titulo({ fuerte, suave, nivel = 1, icono: Icono }: { fuerte: string; suave?: string; nivel?: 1 | 2; icono?: LucideIcon }) {
  const Tag = nivel === 1 ? 'h1' : 'h2';
  if (Icono) {
    return (
      <div className="encabezado-modulo">
        <span className="icono-modulo"><Icono size={24} strokeWidth={1.9} /></span>
        <div><Tag className="titulo-modulo">{fuerte.replace(/\.$/, '')}</Tag>{suave && <p className="suave">{suave.replace(/\.$/, '')}</p>}</div>
      </div>
    );
  }
  return (
    <Tag className={nivel === 1 ? 'titulo-grande' : 'titulo-medio'}>
      <strong>{fuerte}</strong>{suave && <> <span>{suave}</span></>}
    </Tag>
  );
}

// Saludo del inicio: tarjeta con fecha, saludo, una línea de apoyo y un dibujo de sol y panel
export function Saludo({ fecha, titulo, texto, children }: { fecha?: string; titulo: string; texto?: ReactNode; children?: ReactNode }) {
  return (
    <section className="saludo">
      <div className="saludo-texto">
        {fecha && <span className="saludo-fecha">{fecha}</span>}
        <h1>{titulo}</h1>
        {texto && <p>{texto}</p>}
        {children}
      </div>
      <svg className="saludo-dibujo" width="170" height="92" viewBox="0 0 190 104" aria-hidden="true">
        <circle cx="150" cy="34" r="22" fill="#ffd84d" />
        <g stroke="#ffd84d" strokeWidth="4" strokeLinecap="round"><path d="M150 0v6M150 62v6M116 34h6M178 34h6M126 10l4 4M170 54l4 4M126 58l4-4M170 14l4-4" /></g>
        <path d="M20 98h150" stroke="#e4e0d6" strokeWidth="3" strokeLinecap="round" />
        <path d="M30 90 52 54h54L86 90z" fill="#2c2c33" />
        <g stroke="#ffcc00" strokeWidth="2"><path d="M41 72h55M47 63h54M64 54l-9 36M80 54l-9 36M95 54l-8 36" /></g>
        <path d="M68 90v8" stroke="#2c2c33" strokeWidth="4" />
      </svg>
    </section>
  );
}

export function Volver({ a, texto = 'Volver' }: { a?: string; texto?: string }) {
  const navegar = useNavigate();
  return a
    ? <Link to={a} className="volver"><ChevronLeft size={18} />{texto}</Link>
    : <button type="button" className="volver" onClick={() => navegar(-1)}><ChevronLeft size={18} />{texto}</button>;
}

type CampoProps = { etiqueta: string; ayuda?: ReactNode; error?: string; accion?: ReactNode };

// Campo según las maquetas: etiqueta arriba (siempre visible), la caja y debajo la ayuda o el error.
// "(opcional)" en la etiqueta se muestra en gris.
function Etiquetado({ id, etiqueta }: { id: string; etiqueta: string }) {
  const opcional = etiqueta.match(/^(.*?)\s*\((opcional[^)]*)\)\s*$/i);
  return <label htmlFor={id}>{opcional ? <>{opcional[1]} <em>({opcional[2]})</em></> : etiqueta}</label>;
}
// Largo máximo por tipo de campo (los mismos límites que revisa la API)
const LARGO: Record<string, number> = { email: 60, tel: 20, password: 128, search: 100, text: 200 };
const conPuntos = (digitos: string) => (digitos ? Number(digitos).toLocaleString('es-CL') : '');
export function Campo({ etiqueta, ayuda, error, accion, monto, ...input }: CampoProps & { monto?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const maxLength = input.maxLength ?? (input.type === 'number' || input.type === 'date' || input.type === 'time' ? undefined : LARGO[input.type ?? 'text'] ?? 200);
  // Montos en pesos: se escriben con puntos de miles ("15.000") y se guardan solo los dígitos
  const props = monto ? {
    ...input, type: 'text', inputMode: 'numeric' as const, maxLength: 11,
    value: conPuntos(String(input.value ?? '').replace(/\D/g, '')),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const digitos = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
      input.onChange?.({ ...e, target: { ...e.target, value: digitos } } as React.ChangeEvent<HTMLInputElement>);
    },
  } : { ...input, maxLength };
  return (
    <div className={`campo-flotante ${error ? 'con-error' : ''}`}>
      <Etiquetado id={id} etiqueta={etiqueta} />
      <span className="campo-caja">{monto && <span className="campo-pre">$</span>}<input id={id} aria-invalid={error ? true : undefined} {...props} />{accion && <span className="campo-accion">{accion}</span>}</span>
      {(error || ayuda) && <small className={error ? 'error' : ''}>{error || ayuda}</small>}
    </div>
  );
}

export function Selector({ etiqueta, ayuda, children, ...select }: CampoProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className="campo-flotante">
      <Etiquetado id={id} etiqueta={etiqueta} />
      <span className="campo-caja"><select id={id} {...select}>{children}</select></span>
      {ayuda && <small>{ayuda}</small>}
    </div>
  );
}

export function AreaTexto({ etiqueta, ayuda, ...area }: CampoProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="campo-flotante">
      <Etiquetado id={id} etiqueta={etiqueta} />
      <span className="campo-caja"><textarea id={id} rows={3} maxLength={area.maxLength ?? 2000} {...area} /></span>
      {ayuda && <small>{ayuda}</small>}
    </div>
  );
}

export function CampoContrasena(props: Omit<CampoProps, 'accion'> & InputHTMLAttributes<HTMLInputElement>) {
  const [ver, setVer] = useState(false);
  return (
    <Campo {...props} type={ver ? 'text' : 'password'}
      accion={<button type="button" className="enlace" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Mostrar'}</button>} />
  );
}

export function Aviso({ tipo = 'error', children }: { tipo?: 'error' | 'ok' | 'info'; children: ReactNode }) {
  // Los avisos de éxito con texto salen flotando abajo a la derecha (ver avisos.tsx)
  const flotante = tipo === 'ok' && typeof children === 'string' && children !== '';
  useEffect(() => { if (flotante) avisar(children as string); }, [flotante, children]);
  if (!children || flotante) return null;
  return <p className={`aviso aviso-${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export type Tono = 'buena' | 'mala' | 'alerta' | 'neutra' | 'info';
// Estado: ícono de color + texto (✓ bien, ◷ atención, ⓘ problema, 📅 agendado, – neutro).
// `punto` se conserva por compatibilidad: el ícono ya cumple esa función.
const ICONO_TONO: Record<Tono, LucideIcon> = { buena: Check, alerta: Clock, mala: AlertCircle, info: CalendarDays, neutra: MinusCircle };
export function Etiqueta({ tono = 'neutra', children }: { tono?: Tono; punto?: boolean; children: ReactNode }) {
  const Icono = ICONO_TONO[tono] ?? MinusCircle;
  return <span className={`etiqueta ${tono}`}><Icono size={16} strokeWidth={2.2} aria-hidden="true" />{children}</span>;
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <p className="cargando"><Loader2 size={18} className="girar" />{texto}</p>;
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="vacio">{children}</div>;
}

// Si una pantalla falla al dibujarse, muestra un aviso con "Reintentar" en vez de dejarla en blanco
export class Protegido extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className="vacio">
        <p><strong>No se pudo mostrar esta pantalla.</strong></p>
        <button type="button" className="boton secundario chico" onClick={() => window.location.reload()}>Reintentar</button>
      </div>
    );
  }
}

export function Modal({ titulo, cerrar, children, ancho }: { titulo: string; cerrar: () => void; children: ReactNode; ancho?: number }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [cerrar]);
  return (
    <div className="modal-fondo" onMouseDown={cerrar}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} style={ancho ? { maxWidth: ancho } : undefined}
        onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="icono-boton" onClick={cerrar} aria-label="Cerrar"><X size={20} /></button>
        </header>
        {children}
      </div>
    </div>
  );
}

// Panel que se abre desde la derecha (maqueta "Nuevo cliente · B"): deja ver la lista detrás.
// Título arriba, contenido con desplazamiento y las acciones fijas abajo.
export function PanelLateral({ titulo, cerrar, children, pie, onSubmit }: { titulo: string; cerrar: () => void; children: ReactNode; pie: ReactNode; onSubmit?: (e: React.FormEvent) => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [cerrar]);
  return (
    <div className="lateral-fondo" onMouseDown={cerrar}>
      <form className="lateral" role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => e.stopPropagation()} onSubmit={onSubmit} noValidate>
        <header><h2>{titulo}</h2><button type="button" className="icono-boton" onClick={cerrar} aria-label="Cerrar"><X size={20} /></button></header>
        <div className="lateral-cuerpo">{children}</div>
        <footer>{pie}</footer>
      </form>
    </div>
  );
}

// Selector de dos o tres opciones en una pastilla (Persona | Empresa)
export function Segmentos<T extends string>({ opciones, valor, cambiar, etiqueta }: { opciones: [T, string][]; valor: T; cambiar: (v: T) => void; etiqueta?: string }) {
  return (
    <div className="segmentos-pastilla" role="radiogroup" aria-label={etiqueta}>
      {opciones.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={valor === v} className={valor === v ? 'on' : ''} onClick={() => cambiar(v)}>{t}</button>)}
    </div>
  );
}

export function Pestanas<T extends string>({ opciones, valor, cambiar }: { opciones: [T, string, number?][]; valor: T; cambiar: (v: T) => void }) {
  return (
    <div className="pestanas" role="tablist">
      {opciones.map(([v, t, n]) => (
        <button key={v} type="button" role="tab" aria-selected={valor === v} className={valor === v ? 'activa' : ''} onClick={() => cambiar(v)}>
          {t}{n !== undefined && <span className="contador">{n}</span>}
        </button>
      ))}
    </div>
  );
}

// Signo "?" junto a un título: al pasar el puntero (o tocarlo en el celular) explica de dónde sale la cifra.
// No es un botón: dentro de una tarjeta que es enlace, tocarlo no navega.
export function Ayuda({ texto }: { texto: string }) {
  const parar = (e: { preventDefault: () => void; stopPropagation: () => void }) => { e.preventDefault(); e.stopPropagation(); };
  return (
    <span className="ayuda" tabIndex={0} role="note" aria-label={`De dónde sale este dato: ${texto}`} onClick={parar}>
      <span aria-hidden>?</span>
      <span className="ayuda-texto" aria-hidden><b>De dónde sale</b>{texto}</span>
    </span>
  );
}

// Tarjeta de indicador del inicio del administrador
export function Kpi({ titulo, valor, enlace, a, tono, icono: Icono, ayuda }: { titulo: string; valor: ReactNode; enlace?: string; a?: string; tono?: 'alerta' | 'mala' | 'destacada'; icono?: LucideIcon; ayuda?: string }) {
  const contenido = (
    <>
      <span className="kpi-titulo">{tono === 'mala' || tono === 'alerta' ? <i className="punto" /> : null}{titulo}{ayuda && <Ayuda texto={ayuda} />}{Icono && <span className="kpi-icono"><Icono size={20} strokeWidth={1.9} /></span>}</span>
      <strong className="kpi-valor">{valor}</strong>
      {enlace && <span className="kpi-enlace">{enlace} ›</span>}
    </>
  );
  return a ? <Link to={a} className={`kpi ${tono ?? ''}`}>{contenido}</Link> : <div className={`kpi ${tono ?? ''}`}>{contenido}</div>;
}
