/** Dates and durations in words a person would use. All in the phone's own time zone. */

const DAY = 86_400_000;

export function timeAgo(ms: number, now = Date.now()): string {
  const diff = Math.max(0, now - ms);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(diff / DAY);
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return fmtDate(ms);
}

export function fmtDate(ms: number): string {
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function fmtDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** 3725 -> "1:02:05", 95 -> "1:35". */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** 3725 -> "1h 2min", 95 -> "1min 35s". */
export function fmtLength(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return m ? `${h}h ${m}min` : `${h}h`;
  if (m) return s % 60 && m < 10 ? `${m}min ${s % 60}s` : `${m}min`;
  return `${s}s`;
}

/** "1:30" -> 90, "1:02:05" -> 3725. A bare number is seconds, or minutes when `bareIsMinutes`. */
export function parseClock(text: string, bareIsMinutes = false): number | null {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+(?:[.,]\d+)?$|^\d+(?::\d{1,2}){1,2}$/.test(t)) return null;
  if (!t.includes(':')) {
    const n = Number(t.replace(',', '.'));
    return Math.round(bareIsMinutes ? n * 60 : n);
  }
  return t.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Midnight at the start of the Monday of that week. */
export function weekStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export function addDays(ms: number, days: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Value for an <input type="datetime-local">. */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${dayKey(ms)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function defaultWorkoutTitle(ms: number): string {
  const h = new Date(ms).getHours();
  if (h < 5) return 'Night workout';
  if (h < 12) return 'Morning workout';
  if (h < 17) return 'Afternoon workout';
  return 'Evening workout';
}

export function trimNumber(n: number, digits = 2): string {
  return String(Math.round(n * 10 ** digits) / 10 ** digits);
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
