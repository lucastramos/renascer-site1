import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  ClipboardList,
  ExternalLink,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  TicketPercent,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../contexts/AuthContext';

const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList, end: false },
  { to: '/admin/produtos', label: 'Produtos e preços', icon: Package, end: false },
  { to: '/admin/catalogo', label: 'Catálogo 3D', icon: Box, end: false },
  { to: '/admin/cupons', label: 'Cupons', icon: TicketPercent, end: false },
  { to: '/admin/imagens', label: 'Imagens do site', icon: Image, end: false },
  { to: '/admin/clientes', label: 'Clientes', icon: Users, end: false },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-gold font-semibold text-black' : 'text-ink-soft hover:bg-muted hover:text-ink'
  }`;

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Fecha o menu do celular ao trocar de página
  useEffect(() => setOpen(false), [location.pathname]);

  const current =
    [...LINKS].reverse().find((l) => (l.end ? location.pathname === l.to : location.pathname.startsWith(l.to))) ?? LINKS[0];

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const footer = (
    <>
      <p className="truncate px-3 pb-2 text-xs text-ink-soft">{profile?.full_name ?? profile?.email}</p>
      <NavLink to="/" className={linkClass({ isActive: false })}>
        <ExternalLink className="h-4 w-4" /> Ver loja
      </NavLink>
      <button type="button" className={`${linkClass({ isActive: false })} w-full`} onClick={handleSignOut}>
        <LogOut className="h-4 w-4" /> Sair
      </button>
    </>
  );

  return (
    <div className="min-h-screen md:flex">
      {/* Celular: barra fixa no topo com o menu */}
      <header className="sticky top-0 z-30 border-b border-line bg-panel/95 backdrop-blur md:hidden">
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <Logo to="/admin" />
          <button
            type="button"
            className="btn-secondary shrink-0 px-3"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? 'Fechar menu do painel' : 'Abrir menu do painel'}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            <span className="max-w-[6.5rem] truncate">{open ? "Fechar" : current.label}</span>
          </button>
        </div>
        {open && (
          <nav
            className="max-h-[calc(100dvh-4rem)] space-y-1 overflow-y-auto overscroll-contain border-t border-line px-3 py-3"
            aria-label="Menu do painel"
          >
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={(a) => `${linkClass(a)} py-3 text-base`}>
                <l.icon className="h-5 w-5" /> {l.label}
              </NavLink>
            ))}
            <div className="mt-2 space-y-1 border-t border-line pt-3">{footer}</div>
          </nav>
        )}
      </header>

      {/* Computador: barra lateral */}
      <aside className="hidden border-r border-line bg-panel md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-col">
        <div className="flex h-16 items-center px-5">
          <Logo to="/admin" />
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3" aria-label="Painel">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              <l.icon className="h-4 w-4" /> {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-line p-3">{footer}</div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
