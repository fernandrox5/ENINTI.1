// CP-SES · "Recordar sesión": dura 15 días desde que se ingresa, aunque el token se renueve; sin marcarlo, solo la pestaña.
import { beforeEach, describe, expect, it } from 'vitest';

class Almacen {
  private datos = new Map<string, string>();
  getItem(k: string) { return this.datos.has(k) ? this.datos.get(k)! : null; }
  setItem(k: string, v: string) { this.datos.set(k, String(v)); }
  removeItem(k: string) { this.datos.delete(k); }
  clear() { this.datos.clear(); }
}
const local = new Almacen();
const sesionNav = new Almacen();
Object.assign(globalThis, { localStorage: local, sessionStorage: sesionNav });

const { leerSesion, guardarSesion, DIAS_RECORDAR } = await import('./api');
const DIA = 24 * 60 * 60 * 1000;
const base = { token: 't1', refresh_token: 'r1', usuario: { id: 'u', nombre: 'Prueba', rol: 'admin' as const } };
const t0 = Date.UTC(2026, 10, 1, 12);

beforeEach(() => { local.clear(); sesionNav.clear(); });

describe('CP-SES · Recordar sesión', () => {
  it('CP-SES-01 · Con "Recordar" la sesión sigue abierta el día 14', () => {
    guardarSesion(base, true, t0);
    expect(DIAS_RECORDAR).toBe(15);
    expect(leerSesion(t0 + 14 * DIA)?.token).toBe('t1');
  });

  it('CP-SES-02 · Pasados los 15 días se cierra y se borra', () => {
    guardarSesion(base, true, t0);
    expect(leerSesion(t0 + 15 * DIA + 1000)).toBeNull();
    expect(local.getItem('syntia_sesion')).toBeNull();
  });

  it('CP-SES-03 · Renovar el token no alarga los 15 días', () => {
    guardarSesion(base, true, t0);
    guardarSesion({ ...base, token: 't2' }, undefined, t0 + 10 * DIA);
    expect(leerSesion(t0 + 14 * DIA)?.token).toBe('t2');
    expect(leerSesion(t0 + 16 * DIA)).toBeNull();
  });

  it('CP-SES-04 · Sin "Recordar" se guarda solo en la pestaña (sessionStorage), no en el navegador', () => {
    guardarSesion(base, false, t0);
    expect(local.getItem('syntia_sesion')).toBeNull();
    expect(sesionNav.getItem('syntia_sesion')).not.toBeNull();
  });

  it('CP-SES-05 · Cerrar sesión borra todo', () => {
    guardarSesion(base, true, t0);
    guardarSesion(null);
    expect(leerSesion(t0)).toBeNull();
  });

  it('CP-SES-06 · Un valor dañado o manipulado en el navegador no abre sesión', () => {
    local.setItem('syntia_sesion', '{"token":');
    expect(leerSesion(t0)).toBeNull();
    local.setItem('syntia_sesion', JSON.stringify({ token: 'x' }));
    expect(leerSesion(t0)).toBeNull();
  });
});
