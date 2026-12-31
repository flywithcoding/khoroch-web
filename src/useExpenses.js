// Saves to this browser first, then syncs to Drive, so a failed upload never loses an entry.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthError, syncWithDrive } from './google.js';
import { emptyDoc, mergeDocs, parseDoc } from './lib.js';

export const cacheKey = (sub) => `khoroch:data:${sub}`;
export const dirtyKey = (sub) => `khoroch:dirty:${sub}`;

export function useExpenses(session) {
  const { sub } = session.user;
  const [initial] = useState(() => {
    const raw = localStorage.getItem(cacheKey(sub));
    try {
      return raw ? parseDoc(raw) : emptyDoc();
    } catch {
      localStorage.setItem(`${cacheKey(sub)}:damaged`, raw); // keep it for recovery
      return emptyDoc();
    }
  });
  const [doc, setDoc] = useState(initial);
  const [status, setStatus] = useState('syncing'); // syncing | saved | offline | expired
  const docRef = useRef(initial);
  const sessionRef = useRef(session);
  const running = useRef(false);
  const again = useRef(false);
  const alive = useRef(true);
  sessionRef.current = session;

  const store = useCallback((next) => {
    docRef.current = next;
    setDoc(next);
    try {
      localStorage.setItem(cacheKey(sub), JSON.stringify(next));
    } catch {
      // Storage full or blocked: Drive still gets the data.
    }
  }, [sub]);

  const sync = useCallback(async () => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setStatus('syncing');
    try {
      do {
        again.current = false;
        const merged = await syncWithDrive(sessionRef.current, docRef.current);
        if (!alive.current) return;
        store(mergeDocs(docRef.current, merged)); // keep edits made during the upload
      } while (again.current);
      localStorage.removeItem(dirtyKey(sub));
      setStatus('saved');
    } catch (e) {
      console.error(e);
      if (alive.current) setStatus(e instanceof AuthError ? 'expired' : 'offline');
    } finally {
      running.current = false;
    }
  }, [store, sub]);

  const change = useCallback((fn) => {
    localStorage.setItem(dirtyKey(sub), '1');
    store(fn(docRef.current));
    sync();
  }, [store, sync, sub]);

  useEffect(() => {
    alive.current = true;
    sync();
    const wake = () => document.visibilityState === 'visible' && sync();
    const otherTab = (e) => {
      if (e.key === cacheKey(sub) && e.newValue) store(mergeDocs(docRef.current, parseDoc(e.newValue)));
    };
    window.addEventListener('online', sync);
    window.addEventListener('storage', otherTab);
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive.current = false;
      window.removeEventListener('online', sync);
      window.removeEventListener('storage', otherTab);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [sync, store, sub, session.token]);

  return { expenses: doc.expenses, change, status, sync };
}
