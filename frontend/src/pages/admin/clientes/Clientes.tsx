// Clientes (maqueta A): buscador por nombre, RUT, correo o instalación y filtros en menús (comuna, plan, pago, portal, estado)
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { Aviso, Cargando, Etiqueta, Vacio, type Tono } from '../../../componentes';
import ClienteFormulario from './ClienteFormulario';
import { avisar } from '../../../avisos';
import { BarraFiltros, aParams, useBusqueda, type DefFiltro, type Seleccion } from '../../../filtros';

export interface Localidad { id: number; nombre: string; comuna: string }
interface FilaCliente {
  id: number; nombre: string; rut: string | null; telefono: string | null; activo: boolean; localidad: string | null; portal: Portal; por_recuperar: boolean;
  instalaciones_nombres: string | null; planes: string | null;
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

const FILTROS_CLIENTES = (localidades: Localidad[]): DefFiltro[] => [
  { clave: 'localidades', titulo: 'Comuna', opciones: localidades.map((l) => ({ valor: String(l.id), texto: l.nombre })) },
  { clave: 'plan', titulo: 'Plan', opciones: [{ valor: 'con_plan', texto: 'Con plan' }, { valor: 'sin_plan', texto: 'Nunca tuvo plan' }, { valor: 'recuperar', texto: 'Para recuperar' }] },
  { clave: 'pago', titulo: 'Pago', opciones: [{ valor: 'al_dia', texto: 'Al día' }, { valor: 'deuda', texto: 'Pago pendiente' }, { valor: 'por_vencer', texto: 'Vence en 30 días' }, { valor: 'por_validar', texto: 'Pago en revisión' }] },
  { clave: 'portal', titulo: 'Portal', opciones: [{ valor: 'activo', texto: 'Activo' }, { valor: 'invitado', texto: 'Invitado' }, { valor: 'sin_acceso', texto: 'Sin acceso' }] },
  { clave: 'estado', titulo: 'Estado', unico: true, opciones: [{ valor: 'activos', texto: 'Activos' }, { valor: 'inactivos', texto: 'Inactivos' }, { valor: 'todos', texto: 'Todos' }] },
];

export default function Clientes() {
  const navegar = useNavigate();
  const { texto, setTexto, valor: q } = useBusqueda();
  const [seleccion, setSeleccion] = useState<Seleccion>({ estado: ['activos'] });
  const [pagina, setPagina] = useState(1);
  const [nuevo, setNuevo] = useState(false);
  useEffect(() => setPagina(1), [q, seleccion]);
  const { datos: localidades } = useDatos<Localidad[]>('/admin/clientes/localidades');
  const params = new URLSearchParams({ ...aParams(seleccion), ...(q ? { q } : {}), estado: seleccion.estado?.[0] ?? 'todos', pagina: String(pagina) });
  const { datos, error, cargando } = useDatos<Listado>(`/admin/clientes?${params}`);
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.por_pagina)) : 1;

  return (
    <>
      <div className="barra-acciones">
        <span className="suave" style={{ fontSize: 13 }}>{datos ? `${datos.conteo.activos} ${datos.conteo.activos === 1 ? 'cliente activo' : 'clientes activos'}` : ''}</span>
        <button type="button" className="boton primario" onClick={() => setNuevo(true)}><Plus size={16} /> Agregar cliente</button>
      </div>
      <BarraFiltros busqueda={texto} setBusqueda={setTexto} placeholder="Buscar por nombre, RUT, correo o instalación"
        filtros={FILTROS_CLIENTES(localidades ?? [])} seleccion={seleccion} cambiar={setSeleccion}
        mostrando={datos?.clientes.length} total={datos?.total} />

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.clientes.length === 0 ? (
        <Vacio>No hay clientes con esta búsqueda o filtros.</Vacio>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Cliente</th><th>Comuna</th><th>Instalaciones</th><th>Plan</th><th>Pago</th><th /></tr>
            </thead>
            <tbody>
              {datos.clientes.map((c) => {
                const [tono, texto] = c.por_recuperar && c.activo ? ['mala', 'Para recuperar'] as [Tono, string] : estadoSuscripciones(c);
                return (
                  <tr key={c.id} className="clic" onClick={() => navegar(`/admin/clientes/${c.id}`)}>
                    <td><strong>{c.nombre}</strong><small>{c.rut ? `RUT ${c.rut}` : 'Sin RUT'}</small></td>
                    <td>{c.localidad || '—'}</td>
                    <td>{c.instalaciones}{c.instalaciones_nombres ? ` · ${c.instalaciones_nombres}` : ''}</td>
                    <td>{c.planes || 'Sin plan'}</td>
                    <td>{texto === 'Sin suscripción' ? <span className="suave">—</span> : <Etiqueta tono={tono}>{texto}</Etiqueta>}</td>
                    <td className="num"><Link to={`/admin/clientes/${c.id}`} className="accion-fila" onClick={(e) => e.stopPropagation()}>Ver ›</Link></td>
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

      {nuevo && <ClienteFormulario cerrar={() => setNuevo(false)} listo={(id) => { avisar('Cliente agregado'); navegar(`/admin/clientes/${id}`); }} />}
    </>
  );
}
