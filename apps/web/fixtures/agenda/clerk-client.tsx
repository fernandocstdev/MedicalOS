'use client';

// Sustituto de @clerk/nextjs SOLO para el banco de pruebas (pnpm dev:agenda-fixture). Nunca se usa en
// un arranque normal: lo activa next.config.mjs con AGENDA_FIXTURE=1 y NODE_ENV=development.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const STATES = [['demo', 'Demo'], ['peor', 'Peor caso'], ['vacia', 'Vacía'], ['una', 'Una cita'], ['mil', '1,000 citas']] as const;

function Toggle() {
  const [host, setHost] = useState<string>();
  useEffect(() => setHost(window.location.hostname.split('.')[0]), []);
  if (!host) return null;
  return createPortal(
    <nav aria-label="Datos de prueba" style={{ position: 'fixed', bottom: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, display: 'flex', gap: 2, padding: 3, borderRadius: 999, background: '#d4d4d8', font: '12px system-ui', whiteSpace: 'nowrap' }}>
      {STATES.map(([slug, label]) => (
        <button key={slug} type="button" aria-pressed={host === slug}
          onClick={() => { const { port, pathname, search } = window.location; window.location.href = `http://${slug}.localhost:${port}${pathname}${search}`; }}
          style={{ padding: '3px 8px', borderRadius: 999, color: '#18181b', background: host === slug ? '#fff' : 'transparent' }}>{label}</button>
      ))}
    </nav>, document.body);
}

export const ClerkProvider = ({ children }: { children: ReactNode }) => <>{children}<Toggle /></>;
export const UserButton = () => <span style={{ width: 28, height: 28, borderRadius: 99, background: '#a1a1aa' }} />;
const Empty = () => null;
export { Empty as SignIn, Empty as SignUp, Empty as OrganizationList };
export const SignOutButton = ({ children }: { children: ReactNode }) => <>{children}</>;
export const useAuth = () => ({ isLoaded: true, isSignedIn: true });
export const useClerk = () => ({ setActive: async () => {} });
export const useUser = () => ({});
export const useOrganizationList = () => ({});
