// Instalaciones (maqueta A): buscador por instalación, código, dirección, cliente o RUT y filtros en menús
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { Aviso, Cargando, Etiqueta, Vacio } from '../../../componentes';
import { SISTEMAS, fechaCorta } from '../../../formato';
import { situacionInstalacion } from '../../../estados';
import { BarraFiltros, aParams, useBusqueda, type DefFiltro, type Seleccion } from '../../../filtros';
import type { Localidad } from '../clientes/Clientes';

type Filtro = 'todas' | 'al_dia' | 'deuda' | 'por_vencer' | 'sin';
interface Fila {
  id: number; codigo: string; nombre: string | null; direccion: string; tipo_sistema: string | null; potencia_kwp: string | null;
  localidad: string | null; cliente_id: number; cliente: string; cliente_rut: string | null; plan: string | null; suscripcion_id: number | null; dias_restantes: number | null;
  periodos_adeudados: number | null; pagos_por_validar: number | null; proxima: { fecha: string; tecnico: string | null } | null;
}
interface Listado { instalaciones: Fila[]; total: number; pagina: number; por_pagina: number; conteo: Record<Filtro, number> }


export const sistema = (i: { tipo_sistema: string | null; potencia_kwp: string | null }) =>
  [i.tipo_sistema ? SISTEMAS[i.tipo_sistema] : null, i.potencia_kwp ? `${Number(i.potencia_kwp).toLocaleString('es-CL')} kWp` : null].filter(Boolean).join(' · ') || '—';

export default function Instalaciones() {
  const navegar = useNavigate();
  const { texto, setTexto, valor: q } = useBusqueda();
  const [seleccion, setSeleccion] = useState<Seleccion>({});
  const [pagina, setPagina] = useState(1);
  useEffect(() => setPagina(1), [q, seleccion]);
  const { datos: localidades } = useDatos<Localidad[]>('/admin/clientes/localidades');
  const { datos: tecnicos } = useDatos<{ id: number; nombre: string; activo: boolean }[]>('/admin/configuracion/tecnicos');
  const filtros: DefFiltro[] = [
    { clave: 'plan', titulo: 'Plan', opciones: [{ valor: 'al_dia', texto: 'Al día' }, { valor: 'deuda', texto: 'Pago pendiente' }, { valor: 'por_vencer', texto: 'Vence en 30 días' }, { valor: 'sin', texto: 'Sin plan' }] },
    { clave: 'localidades', titulo: 'Comuna', opciones: (localidades ?? []).map((l) => ({ valor: String(l.id), texto: l.nombre })) },
    { clave: 'sistema', titulo: 'Sistema', opciones: Object.entries(SISTEMAS).map(([valor, texto]) => ({ valor, texto })) },
    { clave: 'tecnico', titulo: 'Técnico', unico: true, opciones: (tecnicos ?? []).filter((t) => t.activo).map((t) => ({ valor: String(t.id), texto: t.nombre })) },
  ];
  const params = new URLSearchParams({ ...aParams(seleccion), ...(q ? { q } : {}), pagina: String(pagina) });
  const { datos, error, cargando } = useDatos<Listado>(`/admin/instalaciones?${params}`);
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.por_pagina)) : 1;
  const c = datos?.conteo;

  return (
    <>
      <section className="kpis" aria-label="Resumen">
        <div className="kpi"><span className="kpi-titulo">Activas</span><strong className="kpi-valor">{c?.todas ?? '—'}</strong></div>
        <div className="kpi"><span className="kpi-titulo">Con plan</span><strong className="kpi-valor">{c ? c.todas - c.sin : '—'}</strong></div>
        <div className="kpi"><span className="kpi-titulo">Sin plan</span><strong className="kpi-valor">{c?.sin ?? '—'}</strong></div>
        <div className="kpi"><span className="kpi-titulo">Pago pendiente</span><strong className="kpi-valor">{c?.deuda ?? '—'}</strong></div>
      </section>

      <div className="barra-acciones">
        <span className="suave" style={{ fontSize: 13 }}>{c ? `${c.todas} ${c.todas === 1 ? 'instalación activa' : 'instalaciones activas'}` : ''}</span>
        <Link to="/admin/instalaciones/nueva" className="boton primario"><Plus size={16} /> Agregar instalación</Link>
      </div>
      <BarraFiltros busqueda={texto} setBusqueda={setTexto} placeholder="Buscar por instalación, código, dirección, cliente o RUT"
        filtros={filtros} seleccion={seleccion} cambiar={setSeleccion} mostrando={datos?.instalaciones.length} total={datos?.total} />

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.instalaciones.length === 0 ? <Vacio>No hay instalaciones con esta búsqueda o filtros.</Vacio> : (
        <div className="tabla">
          <table>
            <thead><tr><th>Instalación</th><th>Cliente</th><th>Sistema</th><th>Plan</th><th>Próxima visita</th><th /></tr></thead>
            <tbody>
              {datos.instalaciones.map((i) => {
                const [tono, texto] = situacionInstalacion(i);
                return (
                  <tr key={i.id} className="clic" onClick={() => navegar(`/admin/instalaciones/${i.id}`)}>
                    <td><strong>{i.nombre || i.codigo}</strong><small>{i.codigo}{i.localidad ? ` · ${i.localidad}` : ''}</small></td>
                    <td>{i.cliente}<small>{i.cliente_rut ? `RUT ${i.cliente_rut}` : ''}</small></td>
                    <td>{sistema(i)}</td>
                    <td>{texto === 'Sin suscripción' ? <span className="suave">Sin plan</span> : <Etiqueta tono={tono}>{tono === 'buena' && i.plan ? i.plan : texto}</Etiqueta>}</td>
                    <td>{i.proxima ? `${fechaCorta(i.proxima.fecha)}${i.proxima.tecnico ? ` · ${i.proxima.tecnico.split(' ')[0]}` : ''}` : '—'}</td>
                    <td className="num"><Link to={`/admin/instalaciones/${i.id}`} className="accion-fila" onClick={(e) => e.stopPropagation()}>Ver ›</Link></td>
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
