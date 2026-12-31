import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays, addMonths, between, cleanAmount, dateKey, formatAmount, formatDateLabel, formatLongDate, formatTime, onDay,
  parseDoc, parseISO, putExpenses, ranges, removeExpenses, replaceAll, sortedDesc, sumOf, taka, titleCase, toLocalISO,
} from './lib.js';
import { Badge, Calendar, CountUp, DateSheet, ExpenseList, Icon, Sheet } from './ui.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const last7 = (expenses) => Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6))
  .map((d) => ({ label: d.toLocaleDateString('en-US', { weekday: 'short' }), value: sumOf(onDay(expenses, d)) }));

// Same day as picked, clock time from `time`.
const at = (day, time) =>
  toLocalISO(new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes(), time.getSeconds(), time.getMilliseconds()));

function AmountInput({ value, onChange, ...props }) {
  return (
    <span className="amount">
      <span>৳</span>
      <input {...props} inputMode="decimal" placeholder="0" value={value}
        onChange={(e) => cleanAmount(e.target.value) && onChange(e.target.value)} />
    </span>
  );
}

function QuickAdd({ change, date, setDate, toast }) {
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [picking, setPicking] = useState(false);
  const itemRef = useRef(null);

  const submit = (ev) => {
    ev.preventDefault();
    const name = item.trim();
    const value = Number(amount);
    if (!name || amount === '' || !Number.isFinite(value)) return;
    const now = new Date();
    const expense = { id: crypto.randomUUID(), item: name, amount: value, timestampISO: at(date ?? now, now) };
    change((doc) => putExpenses(doc, [expense]));
    setItem('');
    setAmount('');
    itemRef.current.focus();
    toast(`Added ${taka(value)}${date ? ` for ${formatDateLabel(date)}` : ''}`);
  };

  return (
    <>
    <form className="card quick" onSubmit={submit}>
      <div className="row between">
        <small>Logging for</small>
        <button type="button" className={date ? 'pill active' : 'pill'} onClick={() => setPicking(true)}>
          <Icon name="calendar" size={14} /> {date ? formatDateLabel(date) : 'Today'}
        </button>
      </div>
      <div className="fields">
        <label>Item
          <input ref={itemRef} placeholder="Enter Item Name..." value={item} autoCapitalize="words"
            onChange={(e) => setItem(titleCase(e.target.value))} />
        </label>
        <label>Amount<AmountInput value={amount} onChange={setAmount} /></label>
      </div>
      <button className="btn primary wide">+ Add Expense</button>
    </form>
      {picking && (
        <DateSheet selected={date ?? new Date()} onClose={() => setPicking(false)}
          onPick={(d) => { setDate(dateKey(d) === dateKey(new Date()) ? null : d); setPicking(false); }} />
      )}
    </>
  );
}

export function Dashboard({ expenses, ranks, change, onOpen, toast }) {
  const [filter, setFilter] = useState('today');
  const [date, setDate] = useState(null);
  const hero = useRef(null);
  const r = ranges(expenses);
  const today = sumOf(r.today);
  const yesterday = sumOf(r.yesterday);
  const week = last7(expenses);
  const max = Math.max(1, ...week.map((d) => d.value));
  const list = sortedDesc(r[filter]);
  useEffect(() => {
    hero.current.animate({ transform: ['none', 'scale(1.025)', 'none'] }, 420);
  }, [today]);

  let trend = 'No spending yet';
  if (yesterday) {
    const pct = Math.round(((today - yesterday) / yesterday) * 100);
    trend = `${pct > 0 ? '↑' : pct < 0 ? '↓' : '→'} ${Math.abs(pct)}% vs yesterday`;
  } else if (today) trend = 'No data for yesterday';

  return (
    <>
      <header className="brand">
        <span className="logo">৳</span>
        <span>
          <strong>Khoroch</strong>
          <small>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</small>
        </span>
      </header>

      <section className="hero" ref={hero}>
        <div className="row between">
          <span>Today's Spending</span>
          <span className="chip">{plural(r.today.length, 'txn')}</span>
        </div>
        <div className="total">৳ <CountUp value={today} /></div>
        <div className="row between trend">
          <span>{trend}</span>
          <span className="spark" aria-hidden="true">
            {week.map((d, i) => <i key={i} style={{ height: Math.max(3, (d.value / max) * 26) }} />)}
          </span>
        </div>
      </section>

      <QuickAdd change={change} date={date} setDate={setDate} toast={toast} />

      <h2>Today</h2>
      <div className="pills">
        {[['today', 'Today'], ['week', 'This Week'], ['month', 'This Month'], ['all', 'All Time']].map(([key, label]) => (
          <button key={key} className={filter === key ? 'pill active' : 'pill'} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      {list.length ? (
        <ExpenseList list={list} ranks={ranks} showDate={filter !== 'today'} onOpen={onOpen} />
      ) : (
        <div className="empty">
          <strong>Nothing spent yet</strong>
          <small>Add your first expense above and it'll show up here.</small>
        </div>
      )}
    </>
  );
}

function Bars({ title, note, data, grown, sage }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <section className="card">
      <div className="row between"><strong>{title}</strong><small>{note}</small></div>
      <div className={sage ? 'bars sage' : 'bars'} role="img" aria-label={data.map((d) => `${d.label} ${taka(d.value)}`).join(', ')}>
        {data.map((d, i) => (
          <div key={i} title={taka(d.value)}>
            <span><i className={d.value ? '' : 'none'} style={d.value ? { height: grown ? `${Math.max(4, (d.value / max) * 100)}%` : 0 } : undefined} /></span>
            <small>{d.label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Stats({ expenses, active }) {
  const [grown, setGrown] = useState(false); // charts grow once, when first seen
  useEffect(() => {
    if (!active) return;
    const id = setTimeout(() => setGrown(true), 30);
    return () => clearTimeout(id);
  }, [active]);

  const r = ranges(expenses);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(new Date(), i - 5))
    .map((m) => ({ label: m.toLocaleDateString('en-US', { month: 'short' }), value: sumOf(between(expenses, m, addMonths(m, 1))) }));
  const cards = [['Today', r.today], ['Yesterday', r.yesterday], ['Last 7 Days', r.last7], ['This Week', r.week],
    ['Last Week', r.lastWeek], ['This Month', r.month], ['Last Month', r.lastMonth], ['This Year', r.year]];

  return (
    <>
      <h1>Statistics</h1>
      <p className="sub">Your spending, broken down</p>
      <div className="grid">
        {cards.map(([label, list]) => (
          <div className="stat" key={label}><small>{label}</small><b>{taka(sumOf(list))}</b></div>
        ))}
        <div className="stat lifetime"><small>Lifetime</small><b>{taka(sumOf(expenses))}</b></div>
      </div>
      <Bars title="Last 7 Days" note={taka(sumOf(r.last7))} data={last7(expenses)} grown={grown} />
      <Bars title="Monthly Trend" note="Last 6 months" data={months} grown={grown} sage />
    </>
  );
}

export function History({ expenses, ranks, onOpen }) {
  const [day, setDay] = useState(null);
  const dots = useMemo(() => new Set(expenses.map((e) => e.timestampISO.slice(0, 10))), [expenses]);
  const list = day ? sortedDesc(onDay(expenses, day)) : [];
  return (
    <>
      <h1>History</h1>
      <p className="sub">Browse any day, any time</p>
      <section className="card">
        <Calendar selected={day} dots={dots} onSelect={(d) => setDay(day && dateKey(day) === dateKey(d) ? null : d)} />
      </section>
      {day ? (
        <section className="card">
          <div className="row between">
            <span><strong>{formatLongDate(day)}</strong><br /><small>{plural(list.length, 'transaction')}</small></span>
            <b className="accent">{taka(sumOf(list))}</b>
          </div>
          <ExpenseList list={list} ranks={ranks} onOpen={onOpen} />
        </section>
      ) : (
        <div className="empty"><small>Tap a day to see what you spent</small></div>
      )}
    </>
  );
}

export function Settings({ expenses, change, user, theme, toggleTheme, signOut, toast }) {
  const [imported, setImported] = useState(null);
  const [resetting, setResetting] = useState(false);

  const exportJson = () => {
    const payload = { app: 'Khoroch', version: 1, exportedAt: toLocalISO(new Date()), expenses };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `khoroch-backup-${dateKey(new Date())}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Backup downloaded');
  };

  const pickFile = async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
      setImported(parseDoc(await file.text()).expenses);
    } catch {
      toast("That doesn't look like a Khoroch backup file");
    }
  };

  const apply = (replace) => {
    change((doc) => (replace ? replaceAll(doc, imported) : putExpenses(doc, imported)));
    toast(`Imported ${plural(imported.length, 'expense')}`);
    setImported(null);
  };

  const row = (icon, title, subtitle) => (
    <>
      <Icon name={icon} />
      <span className="grow"><strong>{title}</strong><small>{subtitle}</small></span>
    </>
  );

  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Make it yours</p>
      <section className="card menu">
        <div className="item">
          {row('sun', 'Appearance', 'Light or dark, your call')}
          <button className="switch" role="switch" aria-checked={theme === 'dark'} aria-label="Dark mode" onClick={toggleTheme}>
            <i>{theme === 'dark' ? '☾' : '☀'}</i>
          </button>
        </div>
      </section>
      <section className="card menu">
        <small className="heading">ACCOUNT</small>
        <button className="item" onClick={signOut}>{row('logout', 'Sign out', user.email)}</button>
      </section>
      <section className="card menu">
        <small className="heading">DATA</small>
        <button className="item" onClick={exportJson}>{row('download', 'Export JSON', 'Save a full backup file')}</button>
        <label className="item">
          {row('upload', 'Import JSON', 'Restore from a backup file')}
          <input type="file" accept=".json,application/json" className="sr-only" onChange={pickFile} />
        </label>
        <button className="item danger" onClick={() => setResetting(true)}>{row('trash', 'Reset App', 'Erase all expenses permanently')}</button>
      </section>
      <p className="footer">Khoroch • Made with ❤️ by Mohammad Abir</p>

      {imported && (
        <Sheet center label="Import backup" onClose={() => setImported(null)}>
          <h3>Import {plural(imported.length, 'expense')}?</h3>
          <p className="sub">Merge keeps what you already have. Replace erases it first, on all your devices.</p>
          <div className="row"><button className="btn grow" onClick={() => apply(false)}>Merge</button>
            <button className="btn grow danger" onClick={() => apply(true)}>Replace</button></div>
          <button className="btn wide" onClick={() => setImported(null)}>Cancel</button>
        </Sheet>
      )}
      {resetting && (
        <Sheet center label="Reset the app" onClose={() => setResetting(false)}>
          <h3>Reset the app?</h3>
          <p className="sub">This permanently erases every recorded expense, on this device and in your Google Drive.</p>
          <div className="row">
            <button className="btn grow" onClick={() => setResetting(false)}>Cancel</button>
            <button className="btn grow danger" onClick={() => {
              change((doc) => removeExpenses(doc, doc.expenses.map((e) => e.id)));
              setResetting(false);
              toast('All expenses cleared');
            }}>Reset</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

export function DetailSheet({ expense, rank, change, onClose, toast }) {
  const original = parseISO(expense.timestampISO);
  const [editing, setEditing] = useState(false);
  const [item, setItem] = useState(expense.item);
  const [amount, setAmount] = useState(String(expense.amount));
  const [date, setDate] = useState(original);
  const [picking, setPicking] = useState(false);

  const save = (ev) => {
    ev.preventDefault();
    const name = item.trim();
    if (!name || amount === '' || !Number.isFinite(Number(amount))) return;
    const timestampISO = dateKey(date) === dateKey(original) ? expense.timestampISO : at(date, original);
    change((doc) => putExpenses(doc, [{ ...expense, item: name, amount: Number(amount), timestampISO }]));
    onClose();
  };

  const remove = () => {
    change((doc) => removeExpenses(doc, [expense.id]));
    toast('Expense deleted', { label: 'Undo', run: () => change((doc) => putExpenses(doc, [expense])) });
    onClose();
  };

  return (
    <Sheet onClose={onClose} label="Expense details">
      <button className="icon-btn close" aria-label="Close" onClick={onClose}>✕</button>
      <Badge big rank={rank} item={expense.item} />
      {editing ? (
        <form onSubmit={save}>
          <label>Item<input value={item} onChange={(e) => setItem(e.target.value)} /></label>
          <div className="row">
            <label className="grow">Amount<AmountInput value={amount} onChange={setAmount} /></label>
            <label className="grow">Date
              <button type="button" className="btn" aria-label={`Date: ${formatDateLabel(date)}`} onClick={() => setPicking(true)}>{formatDateLabel(date)}</button>
            </label>
          </div>
          <div className="row">
            <button type="button" className="btn grow" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn grow primary">Save</button>
          </div>
        </form>
      ) : (
        <>
          <h3>{expense.item}</h3>
          <div className="big-amount">৳{formatAmount(expense.amount)}</div>
          <p className="sub">{formatTime(original)} · {formatLongDate(original)}</p>
          <div className="row">
            <button className="btn grow" onClick={() => setEditing(true)}>Edit</button>
            <button className="btn grow danger" onClick={remove}>Delete</button>
          </div>
        </>
      )}
      {picking && <DateSheet selected={date} onClose={() => setPicking(false)} onPick={(d) => { setDate(d); setPicking(false); }} />}
    </Sheet>
  );
}
