import { formatDateTime } from '../lib/format';
import type { StatusHistoryEntry } from '../types';

export function OrderTimeline({ history }: { history: StatusHistoryEntry[] }) {
  if (history.length === 0) return <p className="text-sm text-ink-soft">Sem histórico registrado.</p>;
  return (
    <ol className="relative space-y-4 border-l border-gray-200 pl-5">
      {history.map((h, i) => (
        <li key={h.id} className="relative">
          <span
            className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white ${
              i === history.length - 1 ? 'bg-brand-400' : 'bg-gray-300'
            }`}
          />
          <p className="text-sm font-medium">{h.status}</p>
          <p className="text-xs text-ink-soft">{formatDateTime(h.changed_at)}</p>
        </li>
      ))}
    </ol>
  );
}
