import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Inbox, Info, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`h-4 w-4 animate-spin ${className}`} aria-hidden />;
}

export function LoadingState({ label = 'Carregando...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-ink-soft" role="status">
      <Spinner className="h-7 w-7 text-brand-500" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-12 text-center" role="alert">
      <AlertCircle className="h-8 w-8 text-red-400" />
      <p className="max-w-md text-sm text-ink-soft">{message}</p>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> Tentar novamente
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-3 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-400/10 text-brand-600">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="max-w-md text-sm text-ink-soft">{description}</p>}
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const ALERT_STYLES = {
  info: { box: 'border-blue-500/30 bg-blue-500/10 text-blue-200', Icon: Info },
  success: { box: 'border-green-500/30 bg-green-500/10 text-green-200', Icon: CheckCircle2 },
  warning: { box: 'border-brand-400/40 bg-brand-400/10 text-brand-700', Icon: TriangleAlert },
  error: { box: 'border-red-500/30 bg-red-500/10 text-red-200', Icon: AlertCircle },
};

export function Alert({
  variant = 'info',
  children,
}: {
  variant?: keyof typeof ALERT_STYLES;
  children: ReactNode;
}) {
  const { box, Icon } = ALERT_STYLES[variant];
  return (
    <div className={`flex gap-2.5 rounded-xl border px-4 py-3 text-sm ${box}`} role={variant === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
