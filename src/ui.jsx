import { useEffect, useRef, useState } from 'react';
import { addDays, addMonths, avatarGradient, dateKey, formatDateLabel, formatTime, parseISO, taka } from './lib.js';

const paths = {
  home: 'M3 11 12 3l9 8v10h-6v-6H9v6H3z',
  stats: 'M4 20V11h4v9zM10 20V4h4v16zM16 20v-6h4v6z',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
  download: 'M12 3v12m-5-5 5 5 5-5M4 21h16',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 21h16',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2',
};
export const Icon = ({ name, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
);

export function Sheet({ onClose, center, label, children }) {
  const ref = useRef(null);
  useEffect(() => ref.current.showModal(), []);
  // A native <dialog> gives focus trapping, Escape and stacking for free.
  return (
    <dialog ref={ref} className={center ? 'sheet center' : 'sheet'} aria-label={label}
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}

export const Badge = ({ rank, item, big }) => (
  <span className={big ? 'badge big' : 'badge'} style={{ background: avatarGradient(item) }}>{rank}</span>
);

export function ExpenseList({ list, ranks, showDate, onOpen }) {
  return (
    <ul className="list">
      {list.map((e) => {
        const d = parseISO(e.timestampISO);
        return (
          <li key={e.id}>
            <button className="tile" onClick={() => onOpen(e.id)}>
              <Badge rank={ranks.get(e.id)} item={e.item} />
              <span className="grow">
                <strong>{e.item}</strong>
                <small>{showDate ? `${formatDateLabel(d)} · ` : ''}{formatTime(d)}</small>
              </span>
              <b>{taka(e.amount)}</b>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function Calendar({ selected, dots, noFuture, onSelect }) {
  const [month, setMonth] = useState(() => addMonths(selected ?? new Date(), 0));
  const [dir, setDir] = useState(1);
  const touch = useRef(null);
  const shift = (n) => {
    setDir(n);
    setMonth((m) => addMonths(m, n));
  };
  const today = dateKey(new Date());
  const days = addDays(addMonths(month, 1), -1).getDate();

  return (
    <div
      onTouchStart={(e) => (touch.current = [e.touches[0].clientX, e.touches[0].clientY])}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touch.current[0];
        const dy = e.changedTouches[0].clientY - touch.current[1];
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1);
      }}
    >
      <div className="row between">
        <button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <strong>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
        <button className="icon-btn" aria-label="Next month" onClick={() => shift(1)}>›</button>
      </div>
      <div className={`cal ${dir > 0 ? 'from-right' : 'from-left'}`} key={dateKey(month)}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => <span key={i} className="weekday">{w}</span>)}
        {Array.from({ length: month.getDay() }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = addDays(month, i);
          const key = dateKey(d);
          const cls = ['day', key === today && 'today', selected && key === dateKey(selected) && 'selected', dots?.has(key) && 'dot'];
          return (
            <button key={key} className={cls.filter(Boolean).join(' ')} aria-label={d.toDateString()}
              disabled={noFuture && key > today} onClick={() => onSelect(d)}>
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DateSheet({ selected, onPick, onClose }) {
  return (
    <Sheet onClose={onClose} label="Pick a date">
      <Calendar selected={selected} noFuture onSelect={onPick} />
      <button className="btn wide" onClick={() => onPick(new Date())}>Jump to Today</button>
    </Sheet>
  );
}

export function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let frame = requestAnimationFrame(function step(t) {
      const p = Math.min(1, Math.max(0, (t - start) / 500));
      from.current = a + (value - a) * (1 - (1 - p) ** 3);
      setShown(p === 1 ? value : Math.round(from.current));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}
