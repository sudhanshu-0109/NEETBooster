export function formatDuration(totalSec = 0) {
  const sec = Math.max(0, Math.round(Number(totalSec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatClock(totalSec = 0) {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function subjectPillClass(subject) {
  switch (subject) {
    case 'Physics': return 'pill-phy';
    case 'Chemistry': return 'pill-chem';
    case 'Botany':
    case 'Botany Diagram': return 'pill-bot';
    case 'Zoology':
    case 'Zoology Diagram': return 'pill-zoo';
    default: return '';
  }
}

export function subjectColorVar(subject) {
  switch (subject) {
    case 'Physics': return 'var(--phy)';
    case 'Chemistry': return 'var(--chem)';
    case 'Botany':
    case 'Botany Diagram': return 'var(--bot)';
    case 'Zoology':
    case 'Zoology Diagram': return 'var(--zoo)';
    default: return 'var(--accent)';
  }
}

export function formatShortDate(input) {
  if (!input) return '—';
  const d = typeof input === 'number' ? new Date(input) : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
