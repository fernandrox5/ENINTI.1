// Ingreso (Supabase Auth): tarjeta central sobre fondo con las flechas de Syntia
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { api, type Sesion } from '../../api';
import { useSesion } from '../../sesion';
import { Logo } from '../../componentes';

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
    <div className="ingreso">
      {/* Decoración: flechas, barras y puntos (no se leen en voz alta) */}
      <div className="ingreso-fondo" aria-hidden="true">
        <svg className="ingreso-flechas" viewBox="0 0 300 240"><path d="M-60 20h90l100 100-100 100h-90l100-100z" fill="#FFE7A3" /><path d="M70 20h90l100 100-100 100H70l100-100z" fill="#FFE7A3" opacity="0.85" /></svg>
        <svg className="ingreso-barras" viewBox="0 0 120 100"><rect x="0" y="36" width="20" height="64" rx="3" /><rect x="30" y="0" width="20" height="100" rx="3" /><rect x="60" y="60" width="20" height="40" rx="3" /><rect x="90" y="22" width="20" height="78" rx="3" /></svg>
        <svg className="ingreso-puntos" viewBox="0 0 88 60">{[0, 1, 2].flatMap((f) => [0, 1, 2, 3].map((c) => <rect key={`${f}${c}`} x={c * 24} y={f * 24} width="12" height="12" rx="3" />))}</svg>
        <svg className="ingreso-contorno" viewBox="0 0 240 200"><path d="M10 10l100 90-100 90 30-90zM100 10l100 90-100 90 30-90z" fill="none" strokeWidth="9" strokeLinejoin="round" /></svg>
      </div>

      <main className="ingreso-tarjeta">
        <div className="ingreso-logo"><Logo variante="linea" tamano={32} /></div>
        <form className="ingreso-form" onSubmit={enviar} noValidate>
          <h1>Iniciar sesión</h1>

          <label className="ingreso-campo">
            <span className="ingreso-etiqueta">Correo electrónico</span>
            <span className="ingreso-caja">
              <Mail size={18} aria-hidden="true" />
              <input type="email" autoComplete="email" inputMode="email" placeholder="nombre@correo.cl" required
                value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </span>
          </label>

          <label className="ingreso-campo">
            <span className="ingreso-etiqueta">Contraseña</span>
            <span className="ingreso-caja">
              <Lock size={18} aria-hidden="true" />
              <input type={mostrar ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" required
                value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="ingreso-mostrar" onClick={() => setMostrar(!mostrar)}
                aria-label={mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{mostrar ? 'Ocultar' : 'Mostrar'}</button>
            </span>
          </label>

          <div className="ingreso-opciones">
            <label className="check">
              <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
              <span>Recordar sesión por 15 días</span>
            </label>
            <Link to="/recuperar" className="ingreso-enlace">Recuperar contraseña</Link>
          </div>

          {mensaje && !error && <p className="aviso aviso-ok" role="status">{mensaje}</p>}
          {error && <p className="aviso aviso-error" role="alert">{error}</p>}

          <button className="boton primario" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>

          <div className="ingreso-separador"><span>o</span></div>

          <Link to="/acceso" className="boton secundario ingreso-acceso">¿Primera vez? <strong>Pedir acceso</strong></Link>

          <p className="ingreso-legal">
            Al ingresar se aceptan los <Link to="/terminos">Términos de uso</Link> y la <Link to="/privacidad">Política de privacidad</Link>.
          </p>
        </form>
      </main>
    </div>
  );
}
