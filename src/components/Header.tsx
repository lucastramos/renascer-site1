import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogIn, LogOut, Menu, ShoppingCart, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { CATEGORIES } from '../lib/categories';
import { Logo } from './Logo';

const LINKS = [
  { to: '/', label: 'Início', end: true },
  ...CATEGORIES.map((c) => ({ to: `/produtos/${c.slug}`, label: c.label, end: false })),
  { to: '/meus-pedidos', label: 'Meus Pedidos', end: false },
  { to: '/revendedor', label: 'Revendedor', end: false },
  { to: '/contato', label: 'Contato', end: false },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-brand-400/10 text-brand-700' : 'text-ink-soft hover:bg-muted hover:text-ink'
  }`;

export function Header() {
  const { session, profile, isAdmin, signOut } = useAuth();
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-2 sm:gap-4">
        <Logo />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Principal">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          {isAdmin && (
            <Link to="/admin" className="btn-ghost hidden sm:inline-flex" title="Painel do proprietário">
              <LayoutDashboard className="h-4 w-4" /> Painel
            </Link>
          )}
          <Link to="/carrinho" className="btn-ghost relative px-3" aria-label={`Carrinho (${count} itens)`}>
            <ShoppingCart className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[11px] font-bold text-black">
                {count}
              </span>
            )}
          </Link>
          {session ? (
            <button type="button" onClick={handleSignOut} className="btn-ghost hidden px-3 sm:inline-flex" title="Sair">
              <span className="max-w-[120px] truncate text-sm">{profile?.full_name?.split(' ')[0] ?? 'Conta'}</span>
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <Link to="/entrar" className="btn-primary hidden sm:inline-flex">
              <LogIn className="h-4 w-4" /> Entrar
            </Link>
          )}
          <button
            type="button"
            className="btn-ghost px-3 lg:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-label="Abrir menu"
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-line bg-panel lg:hidden" aria-label="Menu móvel">
          <div className="container-page flex flex-col gap-1 py-3">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={(a) => `${linkClass(a)} py-3 text-base`}>
                {l.label}
              </NavLink>
            ))}
            {session && (
              <NavLink to="/enderecos" className={(a) => `${linkClass(a)} py-3 text-base`}>
                Meus endereços
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={(a) => `${linkClass(a)} py-3 text-base`}>
                Painel do proprietário
              </NavLink>
            )}
            <div className="mt-2 border-t border-line pt-3">
              {session ? (
                <button type="button" onClick={handleSignOut} className="btn-secondary w-full">
                  <LogOut className="h-4 w-4" /> Sair
                </button>
              ) : (
                <Link to="/entrar" className="btn-primary w-full">
                  <LogIn className="h-4 w-4" /> Entrar ou criar conta
                </Link>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
