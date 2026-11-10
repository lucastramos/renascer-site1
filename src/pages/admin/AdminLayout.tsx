import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Box, TicketPercent, ClipboardList, ExternalLink, LayoutDashboard, LogOut, Package, Users } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../contexts/AuthContext';

const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList, end: false },
  { to: '/admin/produtos', label: 'Produtos e preços', icon: Package, end: false },
  { to: '/admin/catalogo', label: 'Catálogo 3D', icon: Box, end: false },
  { to: '/admin/cupons', label: 'Cupons', icon: TicketPercent, end: false },
  { to: '/admin/clientes', label: 'Clientes', icon: Users, end: false },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-gold font-semibold text-black' : 'text-ink-soft hover:bg-muted hover:text-ink'
  }`;

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-line bg-panel md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-col md:border-b-0 md:border-r">
        <div className="flex h-16 items-center justify-between px-4 md:px-5">
          <Logo to="/admin" />
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:pb-0" aria-label="Painel">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              <l.icon className="h-4 w-4" /> {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden space-y-1 border-t border-line p-3 md:block">
          <p className="truncate px-3 pb-2 text-xs text-ink-soft">{profile?.full_name ?? profile?.email}</p>
          <NavLink to="/" className={linkClass({ isActive: false })}>
            <ExternalLink className="h-4 w-4" /> Ver loja
          </NavLink>
          <button
            type="button"
            className={`${linkClass({ isActive: false })} w-full`}
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">
        <Outlet />
      </main>
    </div>
  );
}
