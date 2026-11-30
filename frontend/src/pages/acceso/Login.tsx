// Ingreso (Supabase Auth) con el diseño "Syntia · login amarillo": panel amarillo con el logo, el mensaje y la foto
// de una instalación; a la derecha el formulario. "Recordarme" mantiene la sesión 15 días.
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, type Sesion } from '../../api';
import { useSesion } from '../../sesion';

// Logo de Syntia del diseño (la "S" de trazo)
function LogoS({ tamano = 54, color = '#22262C' }: { tamano?: number; color?: string }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 100 100" fill="none" role="img" aria-label="Syntia">
      <path d="M74 32A20 20 0 1 0 50 50A20 20 0 1 1 26 68" stroke={color} strokeWidth="15" strokeLinecap="round" />
    </svg>
  );
}

// "VANTAGE" con las A como triángulos abiertos
const A = () => <svg width="8.9" height="10.1" viewBox="0 0 160 182" fill="none" aria-hidden="true"><path d="M8 175L80 14L152 175" stroke="#fff" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export default function Login() {
  const { usuario, entrar } = useSesion();
  const navegar = useNavigate();
  const mensaje = (useLocation().state as { mensaje?: string } | null)?.mensaje;
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [recordar, setRecordar] = useState(true);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to="/inicio" replace />;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!correo.trim() || !password) return setError('Ingresa tu correo y tu contraseña');
    setEnviando(true);
    try {
      const sesion = await api<Sesion>('/auth/login', { method: 'POST', body: { correo, password } });
      entrar(sesion, recordar);
      navegar('/inicio', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="lg-pantalla">
      <section className="lg-panel">
        <svg className="lg-anillo" width="430" height="430" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path d="M74 32A20 20 0 1 0 50 50A20 20 0 1 1 26 68" stroke="#F7D98E" strokeWidth="15" strokeLinecap="round" />
        </svg>
        <div className="lg-arriba">
          <div className="lg-marca"><LogoS /><span>Syntia</span></div>
          <div className="lg-mensaje">
            <h1>Tus clientes y sus instalaciones, en un solo lugar</h1>
            <p>La ficha de cada cliente con sus instalaciones, suscripciones y mantenciones de Eninti, siempre al día.</p>
          </div>
        </div>
        <figure className="lg-foto">
          <img src="/ingreso-foto.jpg" alt="Paneles solares instalados sobre una cubierta metálica al atardecer" />
          <span className="lg-calido" />
          <span className="lg-degradado" />
          <span className="lg-sombra" />
          <figcaption className="lg-pie">
            <span className="lg-quien"><b>Eninti</b><span>Energía solar · Zona norte</span></span>
            <span className="lg-por">by <span className="lg-vantage" role="img" aria-label="VANTAGE">V<A />NT<A />GE</span></span>
          </figcaption>
        </figure>
      </section>

      <section className="lg-lado">
        <main className="lg-caja">
          <h2>Hola de nuevo</h2>
          <p className="lg-intro">Inicia sesión para continuar con la administración de Eninti.</p>

          <form onSubmit={enviar} noValidate>
            <label className="lg-etiqueta" htmlFor="lg-correo">Correo electrónico</label>
            <div className="lg-campo">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 7l9 6 9-6" /></svg>
              <input id="lg-correo" type="email" autoComplete="username" inputMode="email" placeholder="nombre@eninti.cl" maxLength={60} required
                value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </div>

            <label className="lg-etiqueta" htmlFor="lg-clave">Contraseña</label>
            <div className="lg-campo">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              <input id="lg-clave" type={mostrar ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" maxLength={128} required
                value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="lg-mostrar" onClick={() => setMostrar(!mostrar)}
                aria-label={mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{mostrar ? 'Ocultar' : 'Mostrar'}</button>
            </div>

            <div className="lg-fila">
              <label title="Tu sesión queda abierta 15 días en este equipo">
                <input type="checkbox" className="lg-oculto" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
                <span className={`lg-check ${recordar ? 'on' : ''}`} aria-hidden="true">
                  {recordar && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#22262C" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
                </span>
                Recordarme
              </label>
              <Link to="/recuperar">¿Olvidaste tu contraseña?</Link>
            </div>

            {mensaje && !error && <p className="lg-aviso ok" role="status">{mensaje}</p>}
            {error && <p className="lg-aviso error" role="alert">{error}</p>}

            <button className="lg-boton" disabled={enviando}>{enviando ? 'Ingresando…' : 'Continuar'}</button>
          </form>

          <div className="lg-separador">o</div>
          <Link to="/acceso" className="lg-boton2">¿Primera vez? Pide tu acceso</Link>

          <p className="lg-legal">Al continuar aceptas los <Link to="/terminos">Términos de uso</Link> y la <Link to="/privacidad">Política de privacidad</Link>.</p>
        </main>
      </section>
    </div>
  );
}
