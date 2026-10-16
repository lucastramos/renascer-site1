import { Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { config } from '../lib/config';

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-400 text-ink">
        <Printer className="h-5 w-5" />
      </span>
      <span className="text-base">{config.businessName}</span>
    </Link>
  );
}
