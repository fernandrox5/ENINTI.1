// Reportes · tablero ejecutivo (maqueta "Opción A"): indicadores con su tendencia de 12 meses, ingresos
// cobrado vs esperado, meta de cobro, medios de pago, hallazgos, visitas por técnico e ingreso en riesgo.
// Cada bloque tiene un "?" que explica de dónde sale el dato. El Excel trae los mismos números.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useDatos } from '../../../useDatos';
import { descargar } from '../../../api';
import { Aviso, Ayuda, Cargando } from '../../../componentes';
import { MEDIOS, pesos } from '../../../formato';

type Periodo = 'mes' | 'trimestre' | 'anio';
interface Mes { mes: string; etiqueta: string; esperado: number; cobrado: number; ingreso_mensual: number; clientes: number; bajas: number; nota: number | null; opiniones: number }
interface Tablero {
  periodo: Periodo; hoy: string; desde: string; nombre: string; comparado: string;
  kpis: {
    ingreso_mensual: { valor: number; anterior: number };
    cobrado: { valor: number; esperado: number; cuotas_pagadas: number; anterior: number };
    clientes: { valor: number; anterior: number };
    cancelaciones: { valor: number; activos_inicio: number; anterior: number };
    nota: { valor: number | null; opiniones: number; anterior: number | null };
  };
  meses: Mes[];
  medios: { medio: string; n: number; monto: number }[];
  tecnicos: { nombre: string; visitas: number; a_tiempo: number; nota: number | null }[];
  riesgo: { cliente: string; instalacion: string; tipo: 'pago' | 'vence'; monto: number; motivo: string }[];
  hallazgos: { vigentes: number; sin_tarjeta: number; equipos: { tipo: string; n: number }[]; sin_plan: number; plan_mensual: number | null };
}

// Paleta validada de los gráficos: ámbar (principal), azul y verde agua; gris punteado para lo esperado
const AMBAR = '#C98500', AZUL = '#2a78d6', AGUA = '#1baf7a', GRIS = '#7D8790', ROJO = '#B3261E', AMARILLO = '#E0A800';
const COLORES_MEDIO = [AMBAR, AZUL, AGUA, GRIS];
const EQUIPOS: Record<string, [string, string]> = { panel: ['panel', 'paneles'], inversor: ['inversor', 'inversores'], bateria: ['batería', 'baterías'], estructura: ['estructura', 'estructuras'], medidor: ['medidor', 'medidores'], otro: ['otro equipo', 'otros equipos'] };
const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const coma = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
const sinAnio = (t: string) => t.replace(/ \d{4}/g, '');

// Montos cortos para ejes: $0, $60 mil, $1,2 M
const corto = (v: number) => (v >= 1_000_000 ? `$${coma(v / 1_000_000).replace(',0', '')} M` : v >= 1000 ? `$${Math.round(v / 1000)} mil` : `$${v}`);
// Máximo "redondo" del eje para 3 tramos
function techo(max: number) {
  if (max <= 0) return 3000;
  const bruto = max / 3, base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 3, 5, 10].map((m) => m * base).find((p) => p >= bruto) ?? 10 * base;
  return paso * 3;
}

export default function Reportes() {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const { datos: d, error, cargando } = useDatos<Tablero>(`/admin/reportes/tablero?periodo=${periodo}`);
  const [bajando, setBajando] = useState(false);
  const [falloExcel, setFalloExcel] = useState('');
  const hoy = new Date();
  const mesActual = `${mayuscula(MES_LARGO[hoy.getMonth()])} ${hoy.getFullYear()}`;

  const excel = async () => {
    if (!d) return;
    setBajando(true);
    setFalloExcel('');
    const nombre = `Syntia_Reporte_${d.nombre.split(' ').map((p) => (p === 'a' ? p : mayuscula(p))).join('_')}.xlsx`;
    try { await descargar(`/admin/reportes/excel?periodo=${periodo}`, nombre); } catch (e) { setFalloExcel((e as Error).message); } finally { setBajando(false); }
  };

  return (
    <div className="reporte">
      <div className="barra-acciones">
        <div className="chips" role="group" aria-label="Periodo">
          {([['mes', mesActual], ['trimestre', 'Trimestre'], ['anio', '12 meses']] as [Periodo, string][]).map(([v, t]) => (
            <button key={v} type="button" className={`chip ${periodo === v ? 'activo' : ''}`} aria-pressed={periodo === v} onClick={() => setPeriodo(v)}>{t}</button>
          ))}
          {d && <span className="suave reporte-comparado">Comparado con {d.comparado}</span>}
        </div>
        <button type="button" className="boton primario chico" onClick={excel} disabled={!d || bajando}>
          <Download size={18} aria-hidden="true" />{bajando ? 'Preparando…' : 'Descargar Excel'}
        </button>
      </div>
      <Aviso>{falloExcel}</Aviso>
      {cargando && !d ? <Cargando /> : !d ? <Aviso>{error}</Aviso> : <Contenido d={d} />}
    </div>
  );
}

function Contenido({ d }: { d: Tablero }) {
  const mes = d.periodo === 'mes';
  const enPeriodo = mes ? 'en el mes' : 'en el periodo';
  const comparado = mes ? sinAnio(d.comparado) : 'el periodo anterior';
  const k = d.kpis;
  const variacion = (valor: number, anterior: number) => {
    if (valor === anterior) return { texto: `Igual que ${comparado}`, clase: 'igual' };
    const sube = valor > anterior;
    const cambio = anterior ? `${Math.abs(Math.round(((valor - anterior) / anterior) * 100))}%` : pesos(Math.abs(valor - anterior));
    return { texto: `${sube ? '▲' : '▼'} ${cambio} vs ${comparado}`, clase: sube ? 'sube' : 'baja' };
  };
  const nuevos = k.clientes.valor - k.clientes.anterior;
  const tasa = k.cancelaciones.activos_inicio ? (k.cancelaciones.valor / k.cancelaciones.activos_inicio) * 100 : null;
  const difNota = k.nota.valor !== null && k.nota.anterior !== null ? k.nota.valor - k.nota.anterior : null;
  const opiniones = `${k.nota.opiniones} ${k.nota.opiniones === 1 ? 'opinión' : 'opiniones'}`;

  const kpis = [
    { titulo: 'Ingreso mensual', valor: pesos(k.ingreso_mensual.valor), ...variacion(k.ingreso_mensual.valor, k.ingreso_mensual.anterior),
      serie: d.meses.map((m) => m.ingreso_mensual),
      ayuda: 'Suma del valor mensual de todos los planes vigentes al último día del mes (o a hoy, si el mes no ha terminado). Sale de Suscripciones.' },
    { titulo: mes ? 'Cobrado del mes' : 'Cobrado', valor: pesos(k.cobrado.valor), ...variacion(k.cobrado.valor, k.cobrado.anterior),
      serie: d.meses.map((m) => m.cobrado),
      ayuda: `Dinero recibido ${enPeriodo} (tarjeta, transferencia y efectivo), incluidos pagos atrasados de meses anteriores. Es el mismo número de Inicio y Pagos. No cuenta pagos anulados ni rechazados.` },
    { titulo: 'Clientes con plan', valor: String(k.clientes.valor),
      texto: nuevos === 0 ? `Igual que ${comparado}` : nuevos > 0 ? `▲ ${nuevos} ${nuevos === 1 ? 'nuevo' : 'nuevos'}` : `▼ ${-nuevos} menos`,
      clase: nuevos === 0 ? 'igual' : nuevos > 0 ? 'sube' : 'baja', serie: d.meses.map((m) => m.clientes),
      ayuda: 'Clientes con al menos un plan vigente al último día del mes (o a hoy). Sale de Clientes y Suscripciones.' },
    { titulo: 'Cancelaciones', valor: String(k.cancelaciones.valor),
      texto: k.cancelaciones.valor === 0 ? `Ninguna ${enPeriodo}` : tasa === null ? `Sin planes al inicio` : `${coma(tasa)}% de los planes`, clase: 'igual',
      serie: d.meses.map((m) => m.bajas),
      ayuda: `Planes cerrados ${enPeriodo} (por el cliente o por falta de pago). El porcentaje es sobre los planes vigentes al inicio ${mes ? 'del mes' : 'del periodo'}.` },
    { titulo: 'Nota de visitas', valor: k.nota.valor === null ? '—' : coma(k.nota.valor),
      texto: k.nota.valor === null ? 'Sin opiniones aún' : difNota === null || Math.abs(difNota) < 0.05 ? opiniones : `${difNota > 0 ? '▲' : '▼'} ${coma(Math.abs(difNota))} · ${opiniones}`,
      clase: difNota === null || Math.abs(difNota) < 0.05 ? 'igual' : difNota > 0 ? 'sube' : 'baja', serie: d.meses.map((m) => m.nota ?? 0),
      ayuda: `Promedio de las notas (1 a 5) que dieron los clientes a las visitas realizadas ${enPeriodo}. Sale de Mantenciones.` },
  ];

  return (
    <>
      <section className="reporte-kpis" aria-label="Indicadores">
        {kpis.map((x) => (
          <div key={x.titulo} className="reporte-kpi">
            <span className="reporte-titulo"><span className="lab">{x.titulo}</span><Ayuda texto={x.ayuda} /></span>
            <div className="reporte-kpi-valor"><strong>{x.valor}</strong><Tendencia serie={x.serie} titulo={x.titulo} /></div>
            <span className={`reporte-delta ${x.clase}`}>{x.texto}</span>
          </div>
        ))}
      </section>

      <div className="reporte-fila1">
        <Ingresos meses={d.meses} />
        <div className="reporte-columna">
          <MetaCobro valor={k.cobrado.cuotas_pagadas} esperado={k.cobrado.esperado} mes={mes} />
          <ComoPagan medios={d.medios} enPeriodo={enPeriodo} />
        </div>
      </div>

      <div className="reporte-fila2">
        <Hallazgos h={d.hallazgos} />
        <Tecnicos tecnicos={d.tecnicos} enPeriodo={enPeriodo} />
        <Riesgo riesgo={d.riesgo} />
      </div>
    </>
  );
}

function Titulo({ texto, ayuda, sub }: { texto: string; ayuda: string; sub?: string }) {
  return (
    <div className="reporte-cab">
      <h2 className="reporte-titulo">{texto} <Ayuda texto={ayuda} /></h2>
      {sub && <p className="suave">{sub}</p>}
    </div>
  );
}

// Tendencia de 12 meses de un indicador (línea con área)
function Tendencia({ serie, titulo }: { serie: number[]; titulo: string }) {
  const min = Math.min(...serie), max = Math.max(...serie), r = max - min || 1;
  const sx = (i: number) => 2 + i * (92 / Math.max(serie.length - 1, 1));
  const sy = (v: number) => (max === min ? 16 : 28 - ((v - min) / r) * 24);
  const linea = serie.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`).join(' ');
  const u = serie.length - 1;
  return (
    <svg width="96" height="32" viewBox="0 0 96 32" role="img" aria-label={`${titulo}: tendencia de 12 meses`} className="reporte-spark">
      <path d={`${linea} L94 30 L2 30 Z`} fill={AMBAR} fillOpacity="0.12" />
      <path d={linea} fill="none" stroke={AMBAR} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={sx(u)} cy={sy(serie[u])} r="3" fill={AMBAR} stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

// Ingresos por mes: cobrado (línea con área) frente a esperado (punteada), con detalle del mes al pasar el puntero
function Ingresos({ meses }: { meses: Mes[] }) {
  const [sel, setSel] = useState(meses.length - 1);
  const tope = techo(Math.max(...meses.map((m) => Math.max(m.esperado, m.cobrado))));
  const X = (i: number) => 72 + i * (576 / Math.max(meses.length - 1, 1));
  const Y = (v: number) => 226 - (v / tope) * 210;
  const linea = (k: 'esperado' | 'cobrado') => meses.map((m, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(m[k]).toFixed(1)}`).join(' ');
  const m = meses[sel];
  const pctMes = m.esperado ? Math.round((m.cobrado / m.esperado) * 100) : null;
  // El globo va al lado contrario del mes elegido para no tapar la línea
  const gx = X(sel) > 400 ? X(sel) - 196 : X(sel) + 20;
  const paso = 576 / Math.max(meses.length - 1, 1);
  const primero = meses[0], ultimo = meses[meses.length - 1];
  return (
    <section className="tarjeta reporte-tarjeta reporte-ingresos">
      <div className="reporte-cab reporte-cab-fila">
        <div>
          <h2 className="reporte-titulo">Ingresos por mes <Ayuda texto="Esperado: lo que debían pagar los planes vigentes cada mes. Cobrado: lo que se pagó de esos meses. Sale de Suscripciones y Pagos." /></h2>
          <p className="suave">Lo cobrado frente a lo que debía entrar · últimos 12 meses</p>
        </div>
        <span className="reporte-leyendas">
          <span className="reporte-ley"><svg width="18" height="8" aria-hidden="true"><line x1="0" y1="4" x2="18" y2="4" stroke={AMBAR} strokeWidth="2.5" /></svg>Cobrado</span>
          <span className="reporte-ley"><svg width="18" height="8" aria-hidden="true"><line x1="0" y1="4" x2="18" y2="4" stroke={GRIS} strokeWidth="2" strokeDasharray="4 3" /></svg>Esperado</span>
        </span>
      </div>
      <svg viewBox="0 0 680 270" className="reporte-grafico" role="img" onMouseLeave={() => setSel(meses.length - 1)}
        aria-label={`Ingresos de ${primero.etiqueta} ${primero.mes.slice(0, 4)} a ${ultimo.etiqueta} ${ultimo.mes.slice(0, 4)}: en el último mes se cobró ${pesos(ultimo.cobrado)} de ${pesos(ultimo.esperado)} esperados`}>
        <defs><linearGradient id="relleno-cobrado" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={AMBAR} stopOpacity="0.22" /><stop offset="1" stopColor={AMBAR} stopOpacity="0" /></linearGradient></defs>
        {[0, 1, 2, 3].map((i) => {
          const v = (tope / 3) * i;
          return <g key={i}><line x1="56" y1={Y(v)} x2="664" y2={Y(v)} stroke="#EEF1F3" /><text x="48" y={Y(v) + 3} className="reporte-eje" textAnchor="end">{v === 0 ? '$0' : corto(v)}</text></g>;
        })}
        <path d={`${linea('cobrado')} L${X(meses.length - 1)} 226 L${X(0)} 226 Z`} fill="url(#relleno-cobrado)" />
        <path d={linea('esperado')} fill="none" stroke={GRIS} strokeWidth="2" strokeDasharray="5 4" />
        <path d={linea('cobrado')} fill="none" stroke={AMBAR} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {meses.map((x, i) => <text key={x.mes} x={X(i)} y="248" className="reporte-eje" textAnchor="middle" fontWeight={i === sel ? 600 : 400}>{x.etiqueta}</text>)}
        <line x1={X(sel)} y1="16" x2={X(sel)} y2="226" stroke="#1E1E1E" strokeOpacity="0.25" strokeDasharray="3 3" />
        <circle cx={X(sel)} cy={Y(m.esperado)} r="4" fill="#fff" stroke={GRIS} strokeWidth="2" />
        <circle cx={X(sel)} cy={Y(m.cobrado)} r="5" fill={AMBAR} stroke="#fff" strokeWidth="2" />
        <g transform={`translate(${gx} 24)`} pointerEvents="none">
          <rect width="176" height="70" rx="10" fill="#1E1E1E" />
          <text x="12" y="20" className="reporte-globo" fill="#C9CED2" fontSize="11">{mayuscula(MES_LARGO[Number(m.mes.slice(5, 7)) - 1])} {m.mes.slice(0, 4)}</text>
          <text x="12" y="40" className="reporte-globo" fill="#fff" fontSize="12">Cobrado  {pesos(m.cobrado)}</text>
          <text x="12" y="58" className="reporte-globo" fill="#fff" fontSize="12">Esperado {pesos(m.esperado)}{pctMes !== null ? ` · ${pctMes}%` : ''}</text>
        </g>
        {meses.map((x, i) => (
          <rect key={x.mes} x={X(i) - paso / 2} y="10" width={paso} height="245" fill="transparent" onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}>
            <title>{`${x.etiqueta}: cobrado ${pesos(x.cobrado)} · esperado ${pesos(x.esperado)}`}</title>
          </rect>
        ))}
      </svg>
    </section>
  );
}

// Avance hacia cobrar el 100% de lo esperado
function MetaCobro({ valor, esperado, mes }: { valor: number; esperado: number; mes: boolean }) {
  const pct = esperado ? Math.round((valor / esperado) * 100) : null;
  const falta = Math.max(esperado - valor, 0);
  return (
    <section className="tarjeta reporte-tarjeta">
      <Titulo texto={mes ? 'Cuotas del mes pagadas' : 'Cuotas del periodo pagadas'}
        ayuda={`De las cuotas que tocaba cobrar ${mes ? 'este mes' : 'en el periodo'}, cuánto ya está pagado. La meta es el 100%. Lo cobrado puede ser mayor porque también incluye pagos atrasados de meses anteriores.`} />
      <div className="reporte-meta-cifra"><strong>{pct === null ? '—' : `${pct}%`}</strong><span className="suave">{pesos(valor)} de {pesos(esperado)}</span></div>
      <div className="reporte-meta" role="img" aria-label={pct === null ? 'Sin cobros esperados' : `${pct} por ciento de la meta`}>
        <span style={{ width: `${Math.min(pct ?? 0, 100)}%` }} />
        <i />
      </div>
      <div className="reporte-meta-pie suave"><span>{pct === null ? 'Sin cuotas que tocaran' : falta ? `Falta ${pesos(falta)} por pagar` : 'Meta cumplida'}</span><span>Meta 100%</span></div>
    </section>
  );
}

// Medios de pago: anillo con su leyenda
function ComoPagan({ medios, enPeriodo }: { medios: Tablero['medios']; enPeriodo: string }) {
  const principales = medios.slice(0, 3);
  const resto = medios.slice(3);
  const filas = resto.length ? [...principales, { medio: 'otros', n: resto.reduce((a, m) => a + m.n, 0), monto: 0 }] : principales;
  const total = filas.reduce((a, m) => a + m.n, 0);
  const C = 2 * Math.PI * 46, separacion = filas.length > 1 ? 2 : 0;
  let acumulado = 0;
  return (
    <section className="tarjeta reporte-tarjeta reporte-dona">
      <svg width="112" height="112" viewBox="0 0 120 120" role="img" style={{ flex: 'none' }}
        aria-label={total ? `Medios de pago: ${filas.map((m) => `${MEDIOS[m.medio] ?? 'Otros'} ${Math.round((m.n / total) * 100)} por ciento`).join(', ')}` : 'Sin pagos'}>
        <g transform="rotate(-90 60 60)" fill="none" strokeWidth="16">
          {!total && <circle cx="60" cy="60" r="46" stroke="#F0F3F5" />}
          {filas.map((m, i) => {
            const parte = m.n / total;
            const el = <circle key={m.medio} cx="60" cy="60" r="46" stroke={COLORES_MEDIO[i]} strokeDasharray={`${Math.max(C * parte - separacion, 0.5).toFixed(1)} ${C.toFixed(1)}`} strokeDashoffset={(-C * acumulado).toFixed(1)} />;
            acumulado += parte;
            return el;
          })}
        </g>
        <text x="60" y="58" textAnchor="middle" fontSize="18" fontWeight="600" fill="#1E1E1E">{total}</text>
        <text x="60" y="74" textAnchor="middle" fontSize="10" fill="#66727C">{total === 1 ? 'pago' : 'pagos'}</text>
      </svg>
      <div className="reporte-dona-texto">
        <h2 className="reporte-titulo">Cómo pagan <Ayuda texto={`Pagos recibidos ${enPeriodo} agrupados por medio de pago. Sale de Pagos.`} /></h2>
        {total ? filas.map((m, i) => (
          <span key={m.medio} className="reporte-ley"><i style={{ background: COLORES_MEDIO[i] }} />{MEDIOS[m.medio] ?? 'Otros'} · {Math.round((m.n / total) * 100)}%</span>
        )) : <span className="suave">Sin pagos {enPeriodo}</span>}
      </div>
    </section>
  );
}

function Hallazgos({ h }: { h: Tablero['hallazgos'] }) {
  const fin = h.equipos.reduce((a, e) => a + e.n, 0);
  const tipos = mayuscula(h.equipos.map((e) => `${e.n} ${(EQUIPOS[e.tipo] ?? [e.tipo, e.tipo])[e.n === 1 ? 0 : 1]}`).join(', '));
  const lista = [
    h.sin_tarjeta > 0 && { fuerte: `${h.sin_tarjeta} de ${h.vigentes} ${h.vigentes === 1 ? 'plan paga' : h.sin_tarjeta === 1 ? 'planes paga' : 'planes pagan'} a mano.`, suave: 'Con tarjeta, el cobro llega solo.', a: '/admin/pagos', enlace: 'Ver pagos' },
    fin > 0 && { fuerte: `${fin === 1 ? '1 equipo termina' : `${fin} equipos terminan`} su vida útil en 6 meses.`, suave: `${tipos}. Conviene cotizar ahora.`, a: '/admin/instalaciones', enlace: 'Ver equipos' },
    h.sin_plan > 0 && { fuerte: `${h.sin_plan} ${h.sin_plan === 1 ? 'instalación' : 'instalaciones'} sin plan.`,
      suave: h.plan_mensual ? `Con el plan más barato serían ${pesos(h.sin_plan * h.plan_mensual)} más al mes.` : 'Ofrecer un plan de mantención.', a: '/admin/clientes', enlace: 'Ver' },
  ].filter(Boolean) as { fuerte: string; suave: string; a: string; enlace: string }[];
  return (
    <section className="tarjeta reporte-tarjeta">
      <Titulo texto="Lo que dicen los números" ayuda="Syntia los calcula con los pagos, equipos e instalaciones registrados. Se actualizan cada día." />
      {lista.length ? lista.map((x, i) => (
        <div key={x.fuerte} className="reporte-hallazgo">
          <span className="reporte-numero">{i + 1}</span>
          <span><strong>{x.fuerte}</strong> <span className="suave">{x.suave}</span> <Link to={x.a} className="enlace">{x.enlace} ›</Link></span>
        </div>
      )) : <p className="suave reporte-vacio">Todo en orden: no hay cobros a mano, equipos por cambiar ni instalaciones sin plan.</p>}
    </section>
  );
}

function Tecnicos({ tecnicos, enPeriodo }: { tecnicos: Tablero['tecnicos']; enPeriodo: string }) {
  const max = Math.max(...tecnicos.map((t) => t.visitas), 1);
  const primerNombre = (n: string) => n.split(' ')[0];
  return (
    <section className="tarjeta reporte-tarjeta">
      <div className="reporte-cab reporte-cab-fila">
        <h2 className="reporte-titulo">Visitas por técnico <Ayuda texto={`Visitas con informe enviado ${enPeriodo}. La nota es el promedio que dieron los clientes a sus visitas. Sale de Mantenciones.`} /></h2>
        {tecnicos.length > 0 && <span className="suave reporte-chico">nota de clientes</span>}
      </div>
      {tecnicos.length ? (
        <>
          {tecnicos.map((t) => (
            <div key={t.nombre} className="reporte-tecnico">
              <span title={t.nombre}>{t.nombre}</span>
              <span className="reporte-barra"><span style={{ width: `${Math.round((t.visitas / max) * 85)}%` }} /><strong>{t.visitas}</strong></span>
              <span className="num">{t.nota === null ? '—' : `★ ${coma(t.nota)}`}</span>
            </div>
          ))}
          <p className="suave reporte-chico">A tiempo: {tecnicos.map((t) => `${primerNombre(t.nombre)} ${t.visitas ? Math.round((t.a_tiempo / t.visitas) * 100) : 0}%`).join(' · ')}</p>
        </>
      ) : <p className="suave reporte-vacio">Sin visitas con informe {enPeriodo}.</p>}
    </section>
  );
}

function Riesgo({ riesgo }: { riesgo: Tablero['riesgo'] }) {
  const pago = riesgo.filter((r) => r.tipo === 'pago').reduce((a, r) => a + r.monto, 0);
  const vence = riesgo.filter((r) => r.tipo === 'vence').reduce((a, r) => a + r.monto, 0);
  const total = pago + vence;
  return (
    <section className="tarjeta reporte-tarjeta">
      <Titulo texto="Ingreso en riesgo" ayuda="Lo que deben los clientes con pago pendiente (todos los meses sin pagar, igual que en Inicio y Suscripciones), más el valor mensual de los planes que vencen en los próximos 30 días sin renovar." />
      <p className="reporte-riesgo-total">{pesos(total)}</p>
      {total > 0 ? (
        <>
          <div className="reporte-apilada" role="img" aria-label={`Pagos pendientes ${pesos(pago)}, planes por vencer ${pesos(vence)}`}>
            {pago > 0 && <span style={{ flex: pago, background: ROJO }} />}
            {vence > 0 && <span style={{ flex: vence, background: AMARILLO }} />}
          </div>
          <div className="reporte-apilada-ley suave">
            {pago > 0 && <span><i style={{ background: ROJO }} />Por cobrar {pesos(pago)}</span>}
            {vence > 0 && <span><i style={{ background: AMARILLO }} />Planes por vencer {pesos(vence)} al mes</span>}
          </div>
          {riesgo.slice(0, 5).map((r, i) => (
            <div key={`${r.cliente}-${i}`} className="reporte-riesgo-fila"><span><strong>{r.cliente}</strong> · {r.motivo.toLowerCase()}</span><span>{pesos(r.monto)}</span></div>
          ))}
          {riesgo.length > 5 && <Link to="/admin/suscripciones?vista=pendientes" className="enlace reporte-chico">Ver los {riesgo.length} ›</Link>}
        </>
      ) : <p className="suave reporte-vacio">Ningún pago pendiente ni plan por vencer en los próximos 30 días.</p>}
    </section>
  );
}
