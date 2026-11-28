// T-24 · Mockup 055: listado de instalaciones con filtros por estado de la suscripción
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { Aviso, Cargando, Etiqueta, Vacio } from '../../../componentes';
import { SISTEMAS, fechaCorta } from '../../../formato';
import { situacionInstalacion } from '../../../estados';

type Filtro = 'todas' | 'al_dia' | 'deuda' | 'por_vencer' | 'sin';
interface Fila {
  id: number; codigo: string; nombre: string | null; direccion: string; tipo_sistema: string | null; potencia_kwp: string | null;
  localidad: string | null; cliente_id: number; cliente: string; suscripcion_id: number | null; dias_restantes: number | null;
  periodos_adeudados: number | null; pagos_por_validar: number | null; proxima: { fecha: string; tecnico: string | null } | null;
}
interface Listado { instalaciones: Fila[]; total: number; pagina: number; por_pagina: number; conteo: Record<Filtro, number> }

const FILTROS: [Filtro, string][] = [['todas', 'Todas'], ['al_dia', 'Al día'], ['deuda', 'Pago pendiente'], ['por_vencer', 'Por vencer'], ['sin', 'Sin plan']];

export const sistema = (i: { tipo_sistema: string | null; potencia_kwp: string | null }) =>
  [i.tipo_sistema ? SISTEMAS[i.tipo_sistema] : null, i.potencia_kwp ? `${Number(i.potencia_kwp).toLocaleString('es-CL')} kWp` : null].filter(Boolean).join(' · ') || '—';

export default function Instalaciones() {
  const navegar = useNavigate();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [pagina, setPagina] = useState(1);
  const params = new URLSearchParams({ filtro, pagina: String(pagina) });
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
        <div className="chips" role="group" aria-label="Filtrar instalaciones">
          {FILTROS.map(([v, t]) => (
            <button key={v} type="button" aria-pressed={filtro === v} className={`chip ${filtro === v ? 'activo' : ''}`}
              onClick={() => { setFiltro(v); setPagina(1); }}>{t}</button>
          ))}
        </div>
        <Link to="/admin/instalaciones/nueva" className="boton primario chico"><Plus size={18} /> Agregar instalación</Link>
      </div>

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.instalaciones.length === 0 ? <Vacio>No hay instalaciones en este filtro.</Vacio> : (
        <div className="tabla">
          <table>
            <thead><tr><th>Instalación</th><th>Cliente</th><th>Sistema</th><th>Próxima visita</th><th>Estado</th></tr></thead>
            <tbody>
              {datos.instalaciones.map((i) => {
                const [tono, texto] = situacionInstalacion(i);
                return (
                  <tr key={i.id} className="clic" onClick={() => navegar(`/admin/instalaciones/${i.id}`)}>
                    <td><Link to={`/admin/instalaciones/${i.id}`} onClick={(e) => e.stopPropagation()}><strong>{i.nombre || i.codigo}</strong></Link><small>{i.direccion}</small></td>
                    <td>{i.cliente}</td>
                    <td>{sistema(i)}</td>
                    <td>{i.proxima ? fechaCorta(i.proxima.fecha) : '—'}</td>
                    <td><Etiqueta tono={tono}>{texto === 'Sin suscripción' ? 'Sin plan' : texto}</Etiqueta></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      {datos && datos.total > 0 && (
        <div className="paginacion">
          <span className="suave">Mostrando {datos.instalaciones.length} de {datos.total}</span>
          {datos.total > datos.por_pagina && (
            <div className="acciones">
              <button type="button" className="boton secundario chico" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Ver anteriores</button>
              <button type="button" className="boton secundario chico" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Ver siguientes</button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
