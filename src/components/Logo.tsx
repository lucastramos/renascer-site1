import { Link } from 'react-router-dom';
import { config } from '../lib/config';

/** Marca da Gráfica Renascer: monograma "R" + nome em dourado. */
export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label={config.businessName}>
      <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand-400/80 bg-canvas shadow-gold transition group-hover:border-brand-500">
        <span className="text-gold font-display text-xl font-extrabold leading-none">R</span>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[10px] font-medium uppercase tracking-[0.35em] text-ink-soft">Gráfica</span>
        <span className="text-gold font-display text-lg font-extrabold uppercase tracking-wide">Renascer</span>
      </span>
    </Link>
  );
}
