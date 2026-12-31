// Google sign-in (Identity Services token flow) and the one Drive file we keep.
import { emptyDoc, mergeDocs, parseDoc } from './lib.js';

export const CLIENT_ID = '132179949352-tdut995tk7gqkboqdkse1add9r8874tr.apps.googleusercontent.com';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SESSION = 'khoroch:session';
const FILE = 'khoroch.json';

export class AuthError extends Error {}

export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION));
  } catch {
    return null;
  }
}
export const clearSession = () => localStorage.removeItem(SESSION);

// Must be called straight from a click, or the browser blocks Google's popup.
export function signIn(hint) {
  return new Promise((resolve, reject) => {
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth) return reject(new Error('Google sign-in is still loading. Check your connection and try again.'));
    oauth
      .initTokenClient({
        client_id: CLIENT_ID,
        scope: `openid email profile ${DRIVE_SCOPE}`,
        login_hint: hint,
        error_callback: () => reject(new Error('Sign-in was cancelled or the popup was blocked.')),
        callback: async (res) => {
          try {
            if (res.error) throw new Error('Google sign-in failed.');
            if (!oauth.hasGrantedAllScopes(res, DRIVE_SCOPE)) {
              throw new Error('Please tick the Google Drive box so your expenses can be saved.');
            }
            const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${res.access_token}` },
            });
            if (!r.ok) throw new Error("Couldn't read your Google profile.");
            const { sub, email, name } = await r.json();
            const session = { token: res.access_token, expiresAt: Date.now() + res.expires_in * 1000, user: { sub, email, name } };
            localStorage.setItem(SESSION, JSON.stringify(session));
            resolve(session);
          } catch (e) {
            reject(e);
          }
        },
      })
      .requestAccessToken();
  });
}

async function drive(session, url, options = {}) {
  if (Date.now() > session.expiresAt - 30_000) throw new AuthError('expired');
  const res = await fetch(`https://www.googleapis.com/${url}`, {
    ...options,
    headers: { Authorization: `Bearer ${session.token}`, ...options.headers },
  });
  if (res.status === 401) throw new AuthError('expired');
  if (!res.ok) throw new Error(`Drive error ${res.status}`);
  return res;
}

// Download, merge with this device's copy, upload. Returns the merged document.
export async function syncWithDrive(session, local) {
  const query = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${FILE}'`, fields: 'files(id)', orderBy: 'createdTime' });
  const { files } = await (await drive(session, `drive/v3/files?${query}`)).json();

  // Two devices signing in for the first time together can create two files, so read them all.
  let remote = emptyDoc();
  for (const f of files) {
    const text = await (await drive(session, `drive/v3/files/${f.id}?alt=media`)).text();
    if (text) remote = mergeDocs(remote, parseDoc(text)); // a damaged file throws: never overwrite it
  }
  const merged = mergeDocs(local, remote);

  let id = files[0]?.id;
  if (!id) {
    const created = await drive(session, 'drive/v3/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FILE, parents: ['appDataFolder'] }),
    });
    ({ id } = await created.json());
  }
  await drive(session, `upload/drive/v3/files/${id}?uploadType=media`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(merged),
  });
  return merged;
}
