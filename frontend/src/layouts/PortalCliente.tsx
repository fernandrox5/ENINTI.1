// Portal del cliente (según las maquetas): menú lateral con barra amarilla y cabecera con el título de la
// página y su cuenta. En el celular, barra inferior con Inicio, Instalaciones, Pagos, Mantenciones y Más.
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { CircleHelp, CreditCard, Home, Inbox, LayoutGrid, LogOut, Menu, Tag, User, Wrench } from 'lucide-react';
import { useSesion } from '../sesion';
import { Logo } from '../componentes';
import { iniciales } from '../formato';

const MENU = [
  { a: '/portal', texto: 'Inicio', icono: Home, fin: true, barra: true },
  { a: '/portal/instalaciones', texto: 'Mis instalaciones', corto: 'Instalaciones', icono: LayoutGrid, barra: true },
  { a: '/portal/pagos', texto: 'Pagos', icono: CreditCard, barra: true },
  { a: '/portal/mantenciones', texto: 'Mantenciones', icono: Wrench, barra: true },
  { a: '/portal/solicitudes', texto: 'Solicitudes', icono: Inbox },
  { a: '/portal/planes', texto: 'Planes', icono: Tag },
  { a: '/portal/perfil', texto: 'Mi perfil', icono: User },
];
const TITULOS: [RegExp, string][] = [
  [/^\/portal\/instalaciones/, 'Mis instalaciones'], [/^\/portal\/pagos/, 'Pagos'], [/^\/portal\/mantenciones/, 'Mantenciones'],
  [/^\/portal\/solicitudes/, 'Solicitudes'], [/^\/portal\/planes/, 'Planes'], [/^\/portal\/perfil/, 'Mi perfil'], [/^\/portal\/mas/, 'Más'],
];

export default function PortalCliente() {
  const { usuario, salir } = useSesion();
  const { pathname } = useLocation();
  const nombre = (usuario?.nombre ?? '').replace(/\[[^\]]*\]\s*/g, '').split(' ')[0];
  const titulo = TITULOS.find(([r]) => r.test(pathname))?.[1] ?? (nombre ? `Hola, ${nombre}` : 'Inicio');
  return (
    <div className="panel portal">
      <aside className="panel-menu solo-escritorio">
        <div className="panel-marca">
          <Link to="/portal" className="panel-logo" aria-label="Syntia, ir al inicio"><Logo variante="linea" tamano={28} /></Link>
        </div>
        <nav>
          {MENU.map(({ a, texto, icono: Icono, fin }) => (
            <NavLink key={a} to={a} end={fin} className={({ isActive }) => (isActive ? 'activo' : '')}>
              <span className="menu-icono"><Icono size={19} strokeWidth={1.9} /></span><span>{texto}</span>
            </NavLink>
          ))}
        </nav>
        <nav className="panel-menu-pie" aria-label="Cuenta">
          <Link to="/ayuda"><span className="menu-icono"><CircleHelp size={19} strokeWidth={1.9} /></span><span>Ayuda</span></Link>
          <button type="button" onClick={salir}><span className="menu-icono"><LogOut size={19} strokeWidth={1.9} /></span><span>Cerrar sesión</span></button>
        </nav>
      </aside>

      <div className="panel-contenido">
        <header className="panel-barra">
          <span className="solo-celular"><Logo variante="linea" tamano={24} texto={false} /></span>
          <h1 className="panel-titulo">{titulo}</h1>
          <Link to="/portal/perfil" className="panel-usuario" aria-label="Mi perfil"><span className="avatar">{iniciales(usuario?.nombre)}</span></Link>
        </header>
        <main className="panel-pagina portal-pagina">
          <Outlet />
        </main>
      </div>

      <nav className="portal-barra solo-celular" aria-label="Menú principal">
        {MENU.filter((m) => m.barra).map(({ a, texto, corto, icono: Icono, fin }) => (
          <NavLink key={a} to={a} end={fin} className={({ isActive }) => (isActive ? 'activo' : '')}>
            <span className="icono"><Icono size={22} strokeWidth={1.8} /></span>{corto ?? texto}
          </NavLink>
        ))}
        <NavLink to="/portal/mas" className={({ isActive }) => (isActive ? 'activo' : '')}>
          <span className="icono"><Menu size={22} strokeWidth={1.8} /></span>Más
        </NavLink>
      </nav>
    </div>
  );
}
