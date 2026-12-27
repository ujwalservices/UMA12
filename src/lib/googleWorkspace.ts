import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/forms.body.readonly',
] as const;

const firebaseWebConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isGoogleWorkspaceConfigured = Boolean(
  firebaseWebConfig.apiKey && firebaseWebConfig.authDomain && firebaseWebConfig.projectId
);

let firebaseApp: FirebaseApp | null = null;
let authInstance: Auth | null = null;

function ensureAuth(): Auth | null {
  if (!isGoogleWorkspaceConfigured) return null;
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseWebConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(firebaseApp);
  }
  return authInstance;
}

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onSuccess: (user: User, token: string) => void,
  onSignedOut: () => void
): () => void {
  const auth = ensureAuth();
  if (!auth) {
    onSignedOut();
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onSignedOut();
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  const auth = ensureAuth();
  if (!auth) {
    throw new Error('Add VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, and VITE_FIREBASE_PROJECT_ID in .env to enable Google Workspace sign-in.');
  }
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google access token was not returned. Please allow popups and retry.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleWorkspace(): Promise<void> {
  const auth = ensureAuth();
  if (auth) await auth.signOut();
  cachedAccessToken = null;
}

async function gFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    const err = new Error('Google session expired. Please sign in again.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string } | string;
  };
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : data?.error?.message || `Google API HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export async function listDriveFiles(
  token: string,
  options?: { query?: string; mimeType?: string; pageSize?: number }
): Promise<GoogleDriveFile[]> {
  const filters: string[] = ['trashed = false'];
  if (options?.mimeType) filters.push(`mimeType = '${options.mimeType.replace(/'/g, "\\'")}'`);
  if (options?.query?.trim()) filters.push(`name contains '${options.query.trim().replace(/'/g, "\\'")}'`);
  const params = new URLSearchParams({
    q: filters.join(' and '),
    pageSize: String(options?.pageSize ?? 20),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
  });
  const data = await gFetch<{ files?: GoogleDriveFile[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    token
  );
  return data.files || [];
}

export async function readGoogleSheetValues(
  token: string,
  spreadsheetId: string,
  range = 'A1:F20'
): Promise<{ range?: string; values?: string[][] }> {
  return gFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    token
  );
}

export async function appendGoogleSheetRow(
  token: string,
  spreadsheetId: string,
  range: string,
  rowValues: string[]
): Promise<void> {
  await gFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
    token,
    { method: 'POST', body: JSON.stringify({ values: [rowValues] }) }
  );
}

export async function readGoogleDocText(
  token: string,
  documentId: string
): Promise<{ title: string; text: string }> {
  const doc = await gFetch<{
    title?: string;
    body?: { content?: Array<{ paragraph?: { elements?: Array<{ textRun?: { content?: string } }> } }> };
  }>(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`, token);
  const text = (doc.body?.content || [])
    .flatMap((c) => c.paragraph?.elements || [])
    .map((el) => el.textRun?.content || '')
    .join('')
    .slice(0, 4000)
    .trim();
  return { title: doc.title || 'Untitled Doc', text };
}

export async function createGoogleDoc(
  token: string,
  title: string
): Promise<{ documentId: string; title: string }> {
  return gFetch('https://docs.googleapis.com/v1/documents', token, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() || 'Uma Document' }),
  });
}

export interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  snippet: string;
  date: string;
}

export async function listRecentGmail(token: string, maxResults = 10): Promise<GmailMessageSummary[]> {
  const list = await gFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    token
  );
  const ids = (list.messages || []).slice(0, maxResults);
  return Promise.all(
    ids.map(async ({ id }) => {
      const msg = await gFetch<{
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      );
      const getH = (n: string) =>
        msg.payload?.headers?.find((h) => h.name?.toLowerCase() === n.toLowerCase())?.value || '';
      return {
        id,
        subject: getH('Subject') || '(No Subject)',
        from: getH('From') || 'Unknown sender',
        date: getH('Date') || '',
        snippet: msg.snippet || '',
      };
    })
  );
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage(
  token: string,
  to: string,
  subject: string,
  body: string
): Promise<void> {
  const safeTo = to.replace(/[\r\n]/g, '').trim();
  const safeSubject = subject.replace(/[\r\n]/g, '').trim();
  const rawMime = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    body,
  ].join('\r\n');
  await gFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', token, {
    method: 'POST',
    body: JSON.stringify({ raw: toBase64Url(rawMime) }),
  });
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  start: string;
  htmlLink?: string;
}

export async function listUpcomingCalendarEvents(token: string): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '12',
  });
  const data = await gFetch<{
    items?: Array<{ id: string; summary?: string; htmlLink?: string; start?: { dateTime?: string; date?: string } }>;
  }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, token);
  return (data.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled Event)',
    start: ev.start?.dateTime || ev.start?.date || '',
    htmlLink: ev.htmlLink,
  }));
}

export async function createGoogleCalendarEvent(
  token: string,
  summary: string,
  startIso: string,
  endIso: string
): Promise<void> {
  await gFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', token, {
    method: 'POST',
    body: JSON.stringify({ summary: summary.trim(), start: { dateTime: startIso }, end: { dateTime: endIso } }),
  });
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  status: string;
  due?: string;
}

export async function listGoogleTasks(token: string): Promise<GoogleTaskItem[]> {
  const data = await gFetch<{ items?: GoogleTaskItem[] }>(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=false&maxResults=20',
    token
  );
  return data.items || [];
}

export async function createGoogleTask(token: string, title: string): Promise<void> {
  await gFetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', token, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() }),
  });
}

export interface GoogleContactItem {
  resourceName: string;
  name: string;
  email?: string;
  phone?: string;
}

export async function listGoogleContacts(token: string): Promise<GoogleContactItem[]> {
  const data = await gFetch<{
    connections?: Array<{
      resourceName: string;
      names?: Array<{ displayName?: string }>;
      emailAddresses?: Array<{ value?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
    }>;
  }>(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=25',
    token
  );
  return (data.connections || []).map((c) => ({
    resourceName: c.resourceName,
    name: c.names?.[0]?.displayName || 'Unnamed Contact',
    email: c.emailAddresses?.[0]?.value,
    phone: c.phoneNumbers?.[0]?.value,
  }));
}
