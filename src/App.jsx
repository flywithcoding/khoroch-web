import { useEffect, useMemo, useRef, useState } from 'react';
import { CLIENT_ID, clearSession, loadSession, signIn } from './google.js';
import { sortedDesc } from './lib.js';
import { Dashboard, DetailSheet, History, Settings, Stats } from './screens.jsx';
import { Icon } from './ui.jsx';
import { cacheKey, dirtyKey, useExpenses } from './useExpenses.js';

const TABS = [['home', 'Dashboard'], ['stats', 'Stats'], ['calendar', 'History'], ['settings', 'Settings']];

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [theme, setTheme] = useState(() => localStorage.getItem('khoroch:theme') || 'dark');
  const [error, setError] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('khoroch:theme', theme);
  }, [theme]);

  const login = (hint) => {
    setError('');
    signIn(hint).then(setSession, (e) => setError(e.message));
  };

  if (!session) {
    return (
      <main className="login">
        <img src="/logo.png" alt="" width="96" height="96" />
        <h1>Khoroch</h1>
        <p className="sub">Your daily expenses, saved privately in your own Google Drive.</p>
        {CLIENT_ID ? (
          <button className="btn primary" onClick={() => login()}>Sign in with Google</button>
        ) : (
          <p role="alert">Setup needed: add VITE_GOOGLE_CLIENT_ID in Vercel, then redeploy (see README).</p>
        )}
        {error && <p role="alert">{error}</p>}
      </main>
    );
  }

  const signOut = () => {
    const { sub } = session.user;
    // Keep the local copy only if it has changes that never reached Drive.
    if (!localStorage.getItem(dirtyKey(sub))) localStorage.removeItem(cacheKey(sub));
    clearSession();
    setSession(null);
  };

  return (
    <Shell key={session.user.sub} session={session} reconnect={() => login(session.user.email)} error={error}
      signOut={signOut} theme={theme} toggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
  );
}

function Shell({ session, reconnect, error, signOut, theme, toggleTheme }) {
  const { expenses, change, status, sync } = useExpenses(session);
  const [tab, setTab] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [note, setNote] = useState(null);
  const timer = useRef(0);
  const [, setDay] = useState(new Date().toDateString());

  // Re-render after midnight so "Today" stays right in a tab left open.
  useEffect(() => {
    const id = setInterval(() => setDay(new Date().toDateString()), 60_000);
    return () => clearInterval(id);
  }, []);

  const toast = (message, action) => {
    clearTimeout(timer.current);
    setNote({ message, action });
    timer.current = setTimeout(() => setNote(null), action ? 4000 : 3000);
  };

  const ranks = useMemo(() => new Map(sortedDesc(expenses).map((e, i) => [e.id, i + 1])), [expenses]);
  const open = expenses.find((e) => e.id === openId);
  const props = { expenses, ranks, change, toast, onOpen: setOpenId };
  const screens = [
    <Dashboard {...props} />,
    <Stats {...props} active={tab === 1} />,
    <History {...props} />,
    <Settings {...props} user={session.user} signOut={signOut} theme={theme} toggleTheme={toggleTheme} />,
  ];

  return (
    <div className="app">
      {status === 'expired' && (
        <button className="banner" onClick={reconnect}>Google session ended. Tap to reconnect and sync.</button>
      )}
      {status === 'offline' && <button className="banner" onClick={sync}>Saved on this device only. Tap to retry Drive.</button>}
      {error && <div className="banner" role="alert">{error}</div>}
      <main className="panes">
        {screens.map((screen, i) => (
          <div key={i} className={i === tab ? 'pane on' : 'pane'}>{screen}</div>
        ))}
      </main>
      <div className="sync" role="status">{status === 'syncing' ? 'Syncing…' : status === 'saved' ? '✓ Saved to Drive' : ''}</div>
      <nav>
        {TABS.map(([icon, label], i) => (
          <button key={label} className={i === tab ? 'on' : ''} aria-current={i === tab ? 'page' : undefined} onClick={() => setTab(i)}>
            <Icon name={icon} size={22} />
            {label}
          </button>
        ))}
      </nav>
      {note && (
        <div className="toast" role="status">
          <span className="grow">{note.message}</span>
          {note.action && <button onClick={() => { note.action.run(); setNote(null); }}>{note.action.label}</button>}
        </div>
      )}
      {open && <DetailSheet key={open.id} expense={open} rank={ranks.get(open.id)} change={change} toast={toast} onClose={() => setOpenId(null)} />}
    </div>
  );
}
