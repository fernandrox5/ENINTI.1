// Avisos después de una acción ("Pago registrado", "Excel descargado"…): aparecen abajo a la derecha
// (abajo al centro en el celular), uno a la vez. Los de éxito se cierran solos a los 6 segundos;
// los de error quedan hasta cerrarlos. Una línea abajo muestra el tiempo que le queda. Se llaman desde cualquier parte con avisar(...).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';

export type TipoAviso = 'ok' | 'error' | 'atencion' | 'proceso';
interface DatosAviso { id: number; tipo: TipoAviso; texto: string; sub?: string; accion?: { texto: string; ir: string } }
type Opciones = { tipo?: TipoAviso; sub?: string; accion?: { texto: string; ir: string } };

const EVENTO = 'syntia-aviso';
let ultimo = { texto: '', cuando: 0 };

export function avisar(texto: string, opciones: Opciones = {}) {
  // El mismo aviso dos veces seguidas (por ejemplo, al volver a dibujar la pantalla) se muestra una sola vez
  if (texto === ultimo.texto && Date.now() - ultimo.cuando < 2500) return;
  ultimo = { texto, cuando: Date.now() };
  window.dispatchEvent(new CustomEvent<Omit<DatosAviso, 'id'>>(EVENTO, { detail: { tipo: opciones.tipo ?? 'ok', texto, sub: opciones.sub, accion: opciones.accion } }));
}

const ICONO = { ok: CheckCircle2, error: AlertCircle, atencion: AlertTriangle, proceso: Loader2 };

export function Avisos() {
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  const navegar = useNavigate();
  useEffect(() => {
    const llega = (e: Event) => setAviso({ id: Date.now(), ...(e as CustomEvent<Omit<DatosAviso, 'id'>>).detail });
    window.addEventListener(EVENTO, llega);
    return () => window.removeEventListener(EVENTO, llega);
  }, []);
  if (!aviso) return <div className="avisos" aria-live="polite" />;
  const Icono = ICONO[aviso.tipo];
  return (
    <div className="avisos" aria-live={aviso.tipo === 'error' ? 'assertive' : 'polite'}>
      <div key={aviso.id} className={`aviso-flotante ${aviso.tipo}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
        <Icono size={20} className={aviso.tipo === 'proceso' ? 'girar' : ''} aria-hidden="true" />
        <span className="aviso-flotante-texto">{aviso.texto}{aviso.sub && <small>{aviso.sub}</small>}</span>
        {aviso.accion && <button type="button" className="aviso-flotante-accion" onClick={() => { setAviso(null); navegar(aviso.accion!.ir); }}>{aviso.accion.texto}</button>}
        <button type="button" className="aviso-flotante-cerrar" aria-label="Cerrar aviso" onClick={() => setAviso(null)}><X size={16} /></button>
        {/* Línea que se llena en 6 segundos; al completarse el aviso se cierra (se pausa con el mouse encima) */}
        {aviso.tipo !== 'error' && <span className="aviso-flotante-tiempo" aria-hidden="true" onAnimationEnd={() => setAviso((a) => (a?.id === aviso.id ? null : a))} />}
      </div>
    </div>
  );
}
