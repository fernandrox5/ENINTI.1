// T-22 · Mockup 047: listado de clientes con búsqueda, localidad y estado
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { Aviso, Cargando, Etiqueta, Vacio, type Tono } from '../../../componentes';
import ClienteFormulario from './ClienteFormulario';
import { avisar } from '../../../avisos';

export interface Localidad { id: number; nombre: string; comuna: string }
interface FilaCliente {
  id: number; nombre: string; rut: string | null; telefono: string | null; activo: boolean; localidad: string | null; portal: Portal; por_recuperar: boolean;
  instalaciones: number; deuda: number; max_adeudados: number; con_deuda: number; por_validar: number;
  vigentes: number; dias_min: number | null; gestion_tipo: string | null; gestion_fecha: string | null;
}
interface Listado { clientes: FilaCliente[]; total: number; pagina: number; por_pagina: number; conteo: Record<Filtro, number> }
type Filtro = 'activos' | 'con_plan' | 'sin_plan' | 'recuperar' | 'deuda' | 'inactivos' | 'todos';

export type Portal = 'activo' | 'invitado' | 'sin_acceso';
export const PORTAL: Record<Portal, [Tono, string]> = { activo: ['buena', 'Activo'], invitado: ['alerta', 'Invitado'], sin_acceso: ['neutra', 'Sin acceso'] };

export const GESTIONES: Record<string, string> = { llamada: 'Llamada', whatsapp: 'WhatsApp', email: 'Correo', visita: 'Visita', otro: 'Otro' };

// Estado resumido de las suscripciones, como en la columna del mockup
export function estadoSuscripciones(c: Pick<FilaCliente, 'activo' | 'con_deuda' | 'max_adeudados' | 'por_validar' | 'vigentes' | 'dias_min'>): [Tono, string] {
  if (!c.activo) return ['neutra', 'Cliente inactivo'];
  if (c.con_deuda > 1) return ['mala', `${c.con_deuda} con pago pendiente`];
  if (c.con_deuda === 1) return ['mala', 'Pago pendiente'];
  if (c.por_validar > 0) return ['alerta', 'Pago en revisión'];
  if (c.vigentes > 0 && c.dias_min !== null && c.dias_min <= 30) return ['alerta', c.dias_min <= 0 ? 'Vence hoy' : `Vence en ${c.dias_min} días`];
  if (c.vigentes > 0) return ['buena', 'Al día'];
  return ['neutra', 'Sin suscripción'];
}

export default function Clientes() {
  const navegar = useNavigate();
  const [filtro, setFiltro] = useState<Filtro>('activos');
  const [pagina, setPagina] = useState(1);
  const [nuevo, setNuevo] = useState(false);
  const params = new URLSearchParams({ filtro, pagina: String(pagina) });
  const { datos, error, cargando } = useDatos<Listado>(`/admin/clientes?${params}`);
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.por_pagina)) : 1;
  const chips: [Filtro, string, number | undefined][] = [
    ['activos', 'Todos', datos?.conteo.activos], ['con_plan', 'Con plan', datos?.conteo.con_plan], ['sin_plan', 'Sin plan', datos?.conteo.sin_plan],
    ['recuperar', 'Por recuperar', datos?.conteo.recuperar], ['inactivos', 'Inactivos', datos?.conteo.inactivos],
  ];

  return (
    <>
      <div className="barra-acciones">
        <div className="chips" role="group" aria-label="Filtrar clientes">
          {chips.map(([f, texto, n]) => (
            <button key={f} type="button" className={`chip ${filtro === f ? 'activo' : ''}`} aria-pressed={filtro === f}
              onClick={() => { setFiltro(f); setPagina(1); }}>{texto}{n !== undefined ? ` · ${n}` : ''}</button>
          ))}
        </div>
        <button type="button" className="boton primario chico" onClick={() => setNuevo(true)}><Plus size={18} /> Agregar cliente</button>
      </div>

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.clientes.length === 0 ? (
        <Vacio>No hay clientes en este filtro.</Vacio>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Cliente</th><th>Teléfono</th><th>Instalaciones</th><th>Plan</th><th>Portal</th><th /></tr>
            </thead>
            <tbody>
              {datos.clientes.map((c) => {
                const [tono, texto] = c.por_recuperar && c.activo ? ['mala', 'Por recuperar'] as [Tono, string] : estadoSuscripciones(c);
                return (
                  <tr key={c.id} className="clic" onClick={() => navegar(`/admin/clientes/${c.id}`)}>
                    <td><strong>{c.nombre}</strong><small>{c.localidad || 'Sin localidad'}</small></td>
                    <td>{c.telefono || '—'}</td>
                    <td>{c.instalaciones}</td>
                    <td><Etiqueta tono={tono}>{texto === 'Sin suscripción' ? 'Sin plan' : texto}</Etiqueta></td>
                    <td><Etiqueta tono={PORTAL[c.portal][0]}>{PORTAL[c.portal][1]}</Etiqueta></td>
                    <td className="num"><Link to={`/admin/clientes/${c.id}`} className="enlace" onClick={(e) => e.stopPropagation()}>Ver ›</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      {datos && datos.total > 0 && (
        <div className="paginacion">
          <span className="suave">Mostrando {datos.clientes.length} de {datos.total}</span>
          {datos.total > datos.por_pagina && (
            <div className="acciones">
              <button type="button" className="boton secundario chico" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Ver anteriores</button>
              <button type="button" className="boton secundario chico" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Ver siguientes</button>
            </div>
          )}
        </div>
      )}

      {nuevo && <ClienteFormulario cerrar={() => setNuevo(false)} listo={(id) => { avisar('Cliente agregado'); navegar(`/admin/clientes/${id}`); }} />}
    </>
  );
}
