// Pure logic: data format, merging, dates, money. No browser or React APIs here.
const pad = (n, w = 2) => String(n).padStart(w, '0');

// Local time without "Z", the same shape Dart's toIso8601String writes.
export const toLocalISO = (d) =>
  `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
export const parseISO = (s) => new Date(s.replace(/(\.\d{3})\d+/, '$1')); // Flutter writes microseconds

export const emptyDoc = () => ({ app: 'Khoroch', version: 1, expenses: [], deleted: {} });

function cleanExpense(e) {
  if (!e || typeof e.id !== 'string' || typeof e.item !== 'string' || !Number.isFinite(e.amount) || e.amount < 0 ||
      typeof e.timestampISO !== 'string' || Number.isNaN(parseISO(e.timestampISO).getTime())) {
    throw new Error('Not a valid Khoroch backup file');
  }
  return { id: e.id, item: e.item, amount: e.amount, timestampISO: e.timestampISO, updatedAt: Number(e.updatedAt) || 0 };
}

// Accepts a Drive file, a web export or a Flutter export. Throws rather than dropping bad rows.
export function parseDoc(raw) {
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.expenses)) throw new Error('Not a valid Khoroch backup file');
  return { ...emptyDoc(), expenses: data.expenses.map(cleanExpense), deleted: { ...data.deleted } };
}

// Per expense: newest edit wins; a delete wins unless the expense was changed after it.
export function mergeDocs(a, b) {
  const deleted = { ...a.deleted };
  for (const [id, at] of Object.entries(b.deleted)) deleted[id] = Math.max(at, deleted[id] ?? 0);
  const byId = new Map();
  for (const e of [...a.expenses, ...b.expenses]) {
    const old = byId.get(e.id);
    if (!old || e.updatedAt > old.updatedAt) byId.set(e.id, e);
  }
  const expenses = [...byId.values()].filter((e) => !(e.id in deleted) || e.updatedAt > deleted[e.id]);
  return { ...emptyDoc(), expenses, deleted };
}

// A change stamp that is always later than whatever it replaces, even with a slow device clock.
const stamp = (doc, id) =>
  Math.max(Date.now(), (doc.expenses.find((e) => e.id === id)?.updatedAt ?? 0) + 1, (doc.deleted[id] ?? 0) + 1);

export function putExpenses(doc, list) {
  const byId = new Map(doc.expenses.map((e) => [e.id, e]));
  for (const e of list) byId.set(e.id, { ...e, updatedAt: stamp(doc, e.id) });
  return { ...doc, expenses: [...byId.values()] };
}

export function removeExpenses(doc, ids) {
  const gone = new Set(ids);
  const deleted = { ...doc.deleted };
  for (const id of gone) deleted[id] = stamp(doc, id);
  return { ...doc, expenses: doc.expenses.filter((e) => !gone.has(e.id)), deleted };
}

export const replaceAll = (doc, list) => {
  const keep = new Set(list.map((e) => e.id));
  return putExpenses(removeExpenses(doc, doc.expenses.map((e) => e.id).filter((id) => !keep.has(id))), list);
};

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const sumOf = (list) => list.reduce((s, e) => s + e.amount, 0);
export const sortedDesc = (list) => [...list].sort((a, b) => parseISO(b.timestampISO) - parseISO(a.timestampISO));
export const onDay = (list, d) => list.filter((e) => e.timestampISO.slice(0, 10) === dateKey(d));
export const between = (list, from, to) =>
  list.filter((e) => {
    const t = parseISO(e.timestampISO);
    return t >= from && (!to || t < to);
  });

export function ranges(list, now = new Date()) {
  const today = startOfDay(now);
  const week = addDays(today, -today.getDay()); // weeks start on Sunday
  const month = addMonths(today, 0);
  return {
    today: onDay(list, today),
    yesterday: onDay(list, addDays(today, -1)),
    last7: between(list, addDays(today, -6)),
    week: between(list, week),
    lastWeek: between(list, addDays(week, -7), week),
    month: between(list, month),
    lastMonth: between(list, addMonths(today, -1), month),
    year: between(list, new Date(today.getFullYear(), 0, 1)),
    all: list,
  };
}

export const formatAmount = (n) => {
  const digits = Math.round(n * 100) % 100 === 0 ? 0 : 2;
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
export const taka = (n) => `৳${formatAmount(n)}`;
export const titleCase = (s) => s.split(' ').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
export const cleanAmount = (s) => /^\d*(\.\d{0,2})?$/.test(s);

export const formatTime = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const formatLongDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
export function formatDateLabel(d) {
  const now = new Date();
  if (dateKey(d) === dateKey(now)) return 'Today';
  if (dateKey(d) === dateKey(addDays(now, -1))) return 'Yesterday';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}

const palette = [['#B5654A', '#D6935C'], ['#7C8F6B', '#A8B896'], ['#C9895A', '#E3B67E'], ['#8C6A4F', '#B5654A'], ['#A98548', '#D3A34C'], ['#6B4A36', '#9C6B4A']];
export function avatarGradient(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) & 0x7fffffff;
  const [a, b] = palette[h % palette.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}
