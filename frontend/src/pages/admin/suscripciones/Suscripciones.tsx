// T-21 · Mockup 072: listado de suscripciones por estado (vigentes, vencidas, cerradas) y situación de pago
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { Aviso, Cargando, Etiqueta, Vacio, type Tono } from '../../../componentes';
import { fechaCorta, pesos } from '../../../formato';
import { BarraFiltros, useBusqueda, type Seleccion } from '../../../filtros';

type Estado = 'vigente' | 'vencida' | 'cerrada';
type Vista = 'todas' | 'vigentes' | 'por_vencer' | 'pendientes' | 'terminadas';
export interface FilaSuscripcion {
  id: number; codigo: string; estado: Estado; tipo_nombre: string; fecha_inicio: string; fecha_termino: string; fecha_cierre: string | null;
  motivo_cierre: string | null; dias_restantes: number; pagado_hasta: string | null; periodos_adeudados: number; pagos_por_validar: number;
  cliente_id: number; cliente_nombre: string; instalacion_id: number; instalacion_codigo: string; instalacion_nombre: string | null; direccion: string;
  tiene_siguiente: boolean; monto_pactado: number; periodos_pagados: number | null; periodos_totales: number | null;
}
interface Listado { suscripciones: FilaSuscripcion[]; total: number; pagina: number; por_pagina: number; conteo: Record<Vista, number>; resumen: { ingreso_mensual: number; cerradas_mes: number; por_cobrar: number; atrasados: number } }

const VISTAS: [Vista, string][] = [['vigentes', 'Vigentes'], ['por_vencer', 'Por vencer'], ['pendientes', 'Pago pendiente'], ['terminadas', 'Terminadas']];

// "Al día", "Pago pendiente", "Pago por validar" (pago_pendiente viene del servidor: la misma regla de Inicio y Reportes)
export function situacionPago(s: { periodos_adeudados: number; pagos_por_validar: number; pago_pendiente?: boolean; pago_atrasado?: boolean }): [Tono, string] {
  if (s.pago_pendiente ?? s.periodos_adeudados > 0) return ['mala', s.pago_atrasado ? 'Pago atrasado' : 'Pago pendiente'];
  if (s.pagos_por_validar > 0) return ['alerta', 'Pago por validar'];
  return ['buena', 'Al día'];
}

// Cómo terminó una suscripción vencida o cerrada
function comoTermino(s: { estado: string; motivo_cierre: string | null }): [Tono, string] {
  if (s.estado === 'vencida') return ['neutra', 'Venció sin renovar'];
  if (s.motivo_cierre === 'Falta de pago') return ['mala', 'Cerrada por falta de pago'];
  if (s.motivo_cierre?.startsWith('Cancelada por el cliente')) return ['neutra', 'El cliente la canceló'];
  return ['neutra', s.motivo_cierre ? `Cerrada: ${s.motivo_cierre.toLowerCase()}` : 'Cerrada'];
}

// Días que quedan: rojo si quedan 7 o menos, amarillo hasta 30
export function Quedan({ dias }: { dias: number }) {
  const texto = dias < 0 ? `Venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}` : dias === 0 ? 'Vence hoy' : `${dias} ${dias === 1 ? 'día' : 'días'}`;
  if (dias <= 7) return <Etiqueta tono="mala">{texto}</Etiqueta>;
  if (dias <= 30) return <Etiqueta tono="alerta">{texto}</Etiqueta>;
  return <>{texto}</>;
}

export default function Suscripciones() {
  const navegar = useNavigate();
  const { texto, setTexto, valor: q } = useBusqueda();
  // ?vista=pendientes (desde Inicio o Reportes) abre la lista ya filtrada
  const [url] = useSearchParams();
  const inicial = VISTAS.some(([v]) => v === url.get('vista')) ? url.get('vista')! : 'vigentes';
  const [seleccion, setSeleccion] = useState<Seleccion>({ vista: [inicial] });
  const vista = (seleccion.vista?.[0] ?? 'todas') as Vista;
  const [pagina, setPagina] = useState(1);
  useEffect(() => setPagina(1), [q, seleccion]);
  const { datos: planes } = useDatos<{ id: number; nombre: string }[]>('/admin/configuracion/planes');
  const params = new URLSearchParams({ vista, ...(seleccion.plan?.length ? { plan: seleccion.plan.join(',') } : {}), ...(q ? { q } : {}), pagina: String(pagina) });
  const { datos, error, cargando } = useDatos<Listado>(`/admin/suscripciones?${params}`);
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.por_pagina)) : 1;

  return (
    <>
      <section className="kpis" aria-label="Resumen">
        <div className="kpi"><span className="kpi-titulo">Vigentes</span><strong className="kpi-valor">{datos?.conteo.vigentes ?? '—'}</strong>
          {datos && <span className="suave">{datos.conteo.vigentes - datos.conteo.pendientes} al día · {pesos(datos.resumen.ingreso_mensual)} al mes</span>}</div>
        <div className="kpi"><span className="kpi-titulo">Por vencer (30 días)</span><strong className="kpi-valor">{datos?.conteo.por_vencer ?? '—'}</strong></div>
        <button type="button" className={`kpi ${datos?.conteo.pendientes ? 'mala' : ''}`} onClick={() => setSeleccion({ ...seleccion, vista: ['pendientes'] })}>
          <span className="kpi-titulo">Pago pendiente</span><strong className="kpi-valor">{datos?.conteo.pendientes ?? '—'}</strong>
          {datos && !q && <span className="suave">{datos.conteo.pendientes ? `${pesos(datos.resumen.por_cobrar)} por cobrar${datos.resumen.atrasados ? ` · ${datos.resumen.atrasados} ${datos.resumen.atrasados === 1 ? 'atrasado' : 'atrasados'}` : ''}` : 'Todos al día'}</span>}
        </button>
        <div className="kpi"><span className="kpi-titulo">Cerradas este mes</span><strong className="kpi-valor">{datos?.resumen.cerradas_mes ?? '—'}</strong></div>
      </section>
      <p className="aviso-linea info"><Info size={18} aria-hidden="true" /> El cliente contrata y renueva su plan desde su portal. Aquí se revisa cómo va cada uno.</p>
      <BarraFiltros busqueda={texto} setBusqueda={setTexto} placeholder="Buscar por cliente, instalación, RUT o código"
        filtros={[
          { clave: 'vista', titulo: 'Estado', unico: true, opciones: VISTAS.map(([v, t]) => ({ valor: v, texto: datos ? `${t} · ${datos.conteo[v]}` : t })) },
          { clave: 'plan', titulo: 'Plan', opciones: (planes ?? []).map((pl) => ({ valor: String(pl.id), texto: pl.nombre })) },
        ]}
        seleccion={seleccion} cambiar={setSeleccion} mostrando={datos?.suscripciones.length} total={datos?.total} />

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <Cargando /> : datos && (datos.suscripciones.length === 0 ? <Vacio>No hay suscripciones con esta búsqueda o filtros.</Vacio> : (
        <div className="tabla">
          <table>
            <thead><tr><th>Instalación</th><th>Plan</th>{vista === 'terminadas' ? <><th>Duró</th><th>Cómo terminó</th></> : <><th>Meses pagados</th><th>Vence</th><th>Estado</th></>}</tr></thead>
            <tbody>
              {datos.suscripciones.map((s) => {
                const [tono, texto] = situacionPago(s);
                const total = s.periodos_totales || 12;
                return (
                  <tr key={s.id} className="clic" onClick={() => navegar(`/admin/suscripciones/${s.id}`)}>
                    <td><strong>{s.instalacion_nombre || s.direccion}</strong><small>{s.cliente_nombre}</small></td>
                    <td>{s.tipo_nombre.replace(/^Plan /, '')} · {pesos(s.monto_pactado)}</td>
                    {vista === 'terminadas' ? (
                      <>
                        <td className="sin-corte">{fechaCorta(s.fecha_inicio)} → {fechaCorta(s.fecha_cierre ?? s.fecha_termino)}</td>
                        <td><Etiqueta tono={comoTermino(s)[0]}>{comoTermino(s)[1]}</Etiqueta></td>
                      </>
                    ) : (
                      <>
                        <td><span className="meses"><span className="barra-meses"><i style={{ width: `${Math.min(100, ((s.periodos_pagados ?? 0) / total) * 100)}%` }} /></span>{s.periodos_pagados ?? 0} de {total}</span></td>
                        <td className="sin-corte">{fechaCorta(s.fecha_termino)}</td>
                        <td>{s.estado !== 'vigente' ? <Etiqueta tono={comoTermino(s)[0]}>{comoTermino(s)[1]}</Etiqueta>
                          : tono === 'buena' && s.dias_restantes <= 30 ? <Etiqueta tono="alerta">{s.dias_restantes <= 0 ? 'Vence hoy' : `Vence en ${s.dias_restantes} ${s.dias_restantes === 1 ? 'día' : 'días'}`}</Etiqueta>
                          : <Etiqueta tono={tono}>{texto}</Etiqueta>}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      {datos && datos.total > datos.por_pagina && (
        <div className="paginacion">
          <span className="suave">Mostrando {datos.suscripciones.length} de {datos.total}</span>
          <div className="acciones">
            <button type="button" className="boton secundario chico" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Ver anteriores</button>
            <button type="button" className="boton secundario chico" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Ver siguientes</button>
          </div>
        </div>
      )}
    </>
  );
}
