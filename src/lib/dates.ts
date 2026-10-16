const pad = (n: number) => String(n).padStart(2, '0');

export const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const endOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Data local no formato YYYY-MM-DD (usado em <input type="date">). */
export const toInputDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseInputDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
};

export const shortLabel = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;

export function eachDay(from: Date, to: Date, max = 400): Date[] {
  const days: Date[] = [];
  let cur = startOfDay(from);
  const end = startOfDay(to);
  while (cur <= end && days.length < max) {
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}
