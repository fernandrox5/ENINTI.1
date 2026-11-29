// Agregar o editar un cliente en un panel lateral (maqueta "Nuevo cliente · B"): Datos, Contacto, Dirección y Más
import { useState, type FormEvent } from 'react';
import { api } from '../../../api';
import { useDatos } from '../../../useDatos';
import { AreaTexto, Aviso, Campo, PanelLateral, Segmentos, Selector } from '../../../componentes';
import type { Localidad } from './Clientes';
import { formatearRut } from '../../../formato';

export interface DatosCliente {
  rut: string; nombre: string; es_empresa: boolean; email: string; telefono: string; direccion: string;
  localidad_id: string; origen: string; notas: string;
}
const VACIO: DatosCliente = { rut: '', nombre: '', es_empresa: false, email: '', telefono: '', direccion: '', localidad_id: '', origen: '', notas: '' };
const ORIGENES = ['Boca a boca', 'Referido', 'Instagram', 'Facebook', 'Sitio web', 'Feria o evento', 'Otro'];

export default function ClienteFormulario({ id, inicial, cerrar, listo }: {
  id?: number; inicial?: Partial<DatosCliente>; cerrar: () => void; listo: (id: number) => void;
}) {
  const [f, setF] = useState<DatosCliente>({ ...VACIO, ...inicial });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { datos: localidades } = useDatos<Localidad[]>('/admin/clientes/localidades');
  const cambiar = (c: keyof DatosCliente) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [c]: e.target.value });

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!f.nombre.trim()) return setError(f.es_empresa ? 'Escribe la razón social' : 'Escribe el nombre completo');
    setEnviando(true);
    try {
      const cuerpo = { ...f, localidad_id: f.localidad_id ? Number(f.localidad_id) : null };
      if (id) {
        await api(`/admin/clientes/${id}`, { method: 'PUT', body: cuerpo });
        listo(id);
      } else {
        const r = await api<{ id: number }>('/admin/clientes', { method: 'POST', body: cuerpo });
        listo(r.id);
      }
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };

  return (
    <PanelLateral titulo={id ? 'Editar cliente' : 'Agregar cliente'} cerrar={cerrar} onSubmit={enviar}
      pie={<><button type="button" className="boton suave" onClick={cerrar}>Cancelar</button>
        <button className="boton primario" disabled={enviando}>{enviando ? 'Guardando…' : id ? 'Guardar cambios' : 'Agregar cliente'}</button></>}>
      <section className="lateral-seccion">
        <span className="lab">Datos</span>
        <Segmentos etiqueta="Tipo de cliente" opciones={[['persona', 'Persona'], ['empresa', 'Empresa']]} valor={f.es_empresa ? 'empresa' : 'persona'}
          cambiar={(v) => setF({ ...f, es_empresa: v === 'empresa' })} />
        <Campo etiqueta={f.es_empresa ? 'Razón social' : 'Nombre completo'} placeholder={f.es_empresa ? 'Ej: Solar Norte SpA' : 'Ej: María Rojas Pérez'} value={f.nombre} onChange={cambiar('nombre')} required autoFocus />
        <Campo etiqueta="RUT" placeholder="12.345.678-9" value={f.rut} onChange={cambiar('rut')} onBlur={() => setF({ ...f, rut: formatearRut(f.rut) })} ayuda="Puede terminar en K" />
      </section>
      <section className="lateral-seccion">
        <span className="lab">Contacto</span>
        <Campo etiqueta="Teléfono (opcional)" type="tel" placeholder="+56 9 1234 5678" value={f.telefono} onChange={cambiar('telefono')} />
        <Campo etiqueta="Correo (opcional)" type="email" placeholder="nombre@correo.cl" value={f.email} onChange={cambiar('email')} ayuda="Para darle acceso a su portal" />
      </section>
      <section className="lateral-seccion">
        <span className="lab">Dirección</span>
        <div className="lateral-dos">
          <Campo etiqueta="Calle y número (opcional)" placeholder="Ej: Pucon 3065" value={f.direccion} onChange={cambiar('direccion')} />
          <Selector etiqueta="Comuna" value={f.localidad_id} onChange={cambiar('localidad_id')}>
            <option value="">Sin indicar</option>
            {localidades?.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
          </Selector>
        </div>
      </section>
      <section className="lateral-seccion">
        <span className="lab">Más</span>
        <Selector etiqueta="¿Cómo llegó? (opcional)" value={f.origen} onChange={cambiar('origen')}>
          <option value="">Sin indicar</option>
          {[...new Set([...ORIGENES, ...(f.origen ? [f.origen] : [])])].map((o) => <option key={o}>{o}</option>)}
        </Selector>
        <AreaTexto etiqueta="Notas (opcional)" placeholder="Algo que debamos recordar" value={f.notas} onChange={cambiar('notas')} />
      </section>
      <Aviso>{error}</Aviso>
    </PanelLateral>
  );
}
