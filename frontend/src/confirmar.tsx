// Confirmación antes de una acción importante (desactivar, eliminar, quitar la tarjeta…), con el formato de
// las maquetas en vez de la ventana del navegador. Uso: if (!(await confirmar({ titulo, texto, boton }))) return;
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';

interface Pedido { titulo: string; texto?: string; boton: string; peligro?: boolean; cancelar?: string }
const EVENTO = 'syntia-confirmar';

export function confirmar(pedido: Pedido): Promise<boolean> {
  return new Promise((responder) => {
    window.dispatchEvent(new CustomEvent(EVENTO, { detail: { ...pedido, responder } }));
  });
}

export function Confirmaciones() {
  const [pedido, setPedido] = useState<(Pedido & { responder: (si: boolean) => void }) | null>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const llega = (e: Event) => setPedido((e as CustomEvent).detail);
    window.addEventListener(EVENTO, llega);
    return () => window.removeEventListener(EVENTO, llega);
  }, []);
  useEffect(() => {
    if (!pedido) return;
    cancelarRef.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') responder(false); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });
  if (!pedido) return null;
  function responder(si: boolean) {
    pedido?.responder(si);
    setPedido(null);
  }
  const peligro = pedido.peligro ?? true;
  const Icono = peligro ? AlertTriangle : HelpCircle;
  return (
    <div className="modal-fondo confirmar-fondo" onMouseDown={() => responder(false)}>
      <div className="modal confirmar" role="alertdialog" aria-modal="true" aria-labelledby="confirmar-titulo" aria-describedby="confirmar-texto"
        onMouseDown={(e) => e.stopPropagation()}>
        <span className={`confirmar-icono ${peligro ? 'peligro' : ''}`}><Icono size={20} aria-hidden="true" /></span>
        <h2 id="confirmar-titulo">{pedido.titulo}</h2>
        {pedido.texto && <p id="confirmar-texto">{pedido.texto}</p>}
        <div className="confirmar-botones">
          <button ref={cancelarRef} type="button" className="boton suave chico" onClick={() => responder(false)}>{pedido.cancelar ?? 'Cancelar'}</button>
          <button type="button" className={`boton chico ${peligro ? 'peligro lleno' : 'primario'}`} onClick={() => responder(true)}>{pedido.boton}</button>
        </div>
      </div>
    </div>
  );
}
