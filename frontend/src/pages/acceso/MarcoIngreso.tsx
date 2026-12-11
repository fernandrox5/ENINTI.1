// Marco de las pantallas de acceso (igual al inicio de sesión): fondo con flechas y una tarjeta central con el logo.
// Lo usan Pedir acceso, ¿Olvidaste tu contraseña?, Nueva contraseña, Activar cuenta, Revisa tu correo y los textos legales.
import type { ReactNode } from 'react';
import { Logo, MarcaSyntia } from '../../componentes';

export default function MarcoIngreso({ children, ancho = false }: { children: ReactNode; ancho?: boolean }) {
  return (
    <div className="ingreso">
      <div className="ingreso-fondo" aria-hidden="true">
        <MarcaSyntia className="ingreso-flechas" tamano={300} color="#FFE7A3" />
        <svg className="ingreso-barras" viewBox="0 0 120 100"><rect x="0" y="36" width="20" height="64" rx="3" /><rect x="30" y="0" width="20" height="100" rx="3" /><rect x="60" y="60" width="20" height="40" rx="3" /><rect x="90" y="22" width="20" height="78" rx="3" /></svg>
        <svg className="ingreso-puntos" viewBox="0 0 88 60">{[0, 1, 2].flatMap((f) => [0, 1, 2, 3].map((c) => <rect key={`${f}${c}`} x={c * 24} y={f * 24} width="12" height="12" rx="3" />))}</svg>
        <MarcaSyntia className="ingreso-contorno" tamano={240} color="#FBEBB8" />
      </div>
      <main className={`ingreso-tarjeta acceso-tarjeta ${ancho ? 'ancha' : ''}`}>
        <div className="ingreso-logo"><Logo variante="linea" tamano={32} /></div>
        {children}
      </main>
    </div>
  );
}
