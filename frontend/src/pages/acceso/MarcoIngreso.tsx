// Marco de las pantallas de acceso (igual al inicio de sesión): fondo con flechas y una tarjeta central con el logo.
// Lo usan Pedir acceso, ¿Olvidaste tu contraseña?, Nueva contraseña, Activar cuenta, Revisa tu correo y los textos legales.
import type { ReactNode } from 'react';
import { Logo } from '../../componentes';

export default function MarcoIngreso({ children, ancho = false }: { children: ReactNode; ancho?: boolean }) {
  return (
    <div className="ingreso">
      <div className="ingreso-fondo" aria-hidden="true">
        <svg className="ingreso-flechas" viewBox="0 0 300 240"><path d="M-60 20h90l100 100-100 100h-90l100-100z" fill="#FFE7A3" /><path d="M70 20h90l100 100-100 100H70l100-100z" fill="#FFE7A3" opacity="0.85" /></svg>
        <svg className="ingreso-barras" viewBox="0 0 120 100"><rect x="0" y="36" width="20" height="64" rx="3" /><rect x="30" y="0" width="20" height="100" rx="3" /><rect x="60" y="60" width="20" height="40" rx="3" /><rect x="90" y="22" width="20" height="78" rx="3" /></svg>
        <svg className="ingreso-puntos" viewBox="0 0 88 60">{[0, 1, 2].flatMap((f) => [0, 1, 2, 3].map((c) => <rect key={`${f}${c}`} x={c * 24} y={f * 24} width="12" height="12" rx="3" />))}</svg>
        <svg className="ingreso-contorno" viewBox="0 0 240 200"><path d="M10 10l100 90-100 90 30-90zM100 10l100 90-100 90 30-90z" fill="none" strokeWidth="9" strokeLinejoin="round" /></svg>
      </div>
      <main className={`ingreso-tarjeta acceso-tarjeta ${ancho ? 'ancha' : ''}`}>
        <div className="ingreso-logo"><Logo variante="linea" tamano={32} /></div>
        {children}
      </main>
    </div>
  );
}
