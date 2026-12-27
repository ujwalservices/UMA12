import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  CheckSquare,
  Compass,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  HardDrive,
  LogOut,
  Mail,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Send,
  Users,
} from 'lucide-react';
import {
  appendGoogleSheetRow,
  createGoogleCalendarEvent,
  createGoogleDoc,
  createGoogleTask,
  initGoogleAuth,
  isGoogleWorkspaceConfigured,
  listDriveFiles,
  listGoogleContacts,
  listGoogleTasks,
  listRecentGmail,
  listUpcomingCalendarEvents,
  readGoogleDocText,
  readGoogleSheetValues,
  sendGmailMessage,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
  type GmailMessageSummary,
  type GoogleCalendarEvent,
  type GoogleContactItem,
  type GoogleDriveFile,
  type GoogleTaskItem,
} from '../lib/googleWorkspace';
import { sanitizeExternalHref } from '../utils/webSafety';
import { apiUrl, readJsonResponse } from '../lib/apiBase';
import { ConfirmActionModal } from './ConfirmActionModal';
import { MarkdownBlock } from './MarkdownBlock';

export type AppsSubTab = 'google' | 'microsoft' | 'browser';
type GoogleSection = 'drive' | 'sheets' | 'docs' | 'slides' | 'gmail' | 'calendar' | 'tasks' | 'contacts' | 'forms';
type MsSection = 'onedrive' | 'excel' | 'mail' | 'calendar' | 'todo';

interface MsDriveItem {
  id: string;
  name: string;
  webUrl?: string;
  folder?: Record<string, unknown>;
}

interface MsMailItem {
  id: string;
  subject?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  bodyPreview?: string;
}

interface MsEventItem {
  id: string;
  subject?: string;
  start?: { dateTime?: string };
}

interface MsTodoItem {
  id: string;
  title?: string;
}

interface BrowseResult {
  mode: 'surf' | 'url';
  url?: string;
  query?: string;
  title: string;
  summary: string;
  excerpt: string;
  headings: string[];
  links: Array<{ title: string; url: string }>;
  citations: Array<{ title: string; url: string }>;
}

interface ConfirmSpec {
  title: string;
  description: string;
  confirmLabel: string;
  action: () => Promise<void>;
}

interface AppsBrowserHubProps {
  initialSubTab?: AppsSubTab;
  initialBrowseInput?: string;
  onClearInitial?: () => void;
}

export const AppsBrowserHub: React.FC<AppsBrowserHubProps> = ({
  initialSubTab,
  initialBrowseInput,
  onClearInitial,
}) => {
  const [subTab, setSubTab] = useState<AppsSubTab>(initialSubTab || 'google');
  const [confirmSpec, setConfirmSpec] = useState<ConfirmSpec | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [gChecking, setGChecking] = useState(true);
  const [gUser, setGUser] = useState<User | null>(null);
  const [gToken, setGToken] = useState<string | null>(null);
  const [gSigningIn, setGSigningIn] = useState(false);
  const [gNotice, setGNotice] = useState('');
  const [gSection, setGSection] = useState<GoogleSection>('drive');
  const [gLoading, setGLoading] = useState(false);
  const [gError, setGError] = useState('');
  const [gSearch, setGSearch] = useState('');

  const [gFiles, setGFiles] = useState<GoogleDriveFile[]>([]);
  const [gMail, setGMail] = useState<GmailMessageSummary[]>([]);
  const [gEvents, setGEvents] = useState<GoogleCalendarEvent[]>([]);
  const [gTasks, setGTasks] = useState<GoogleTaskItem[]>([]);
  const [gContacts, setGContacts] = useState<GoogleContactItem[]>([]);
  const [gPreviewTitle, setGPreviewTitle] = useState('');
  const [gPreviewText, setGPreviewText] = useState('');
  const [gPreviewRows, setGPreviewRows] = useState<string[][]>([]);
  const [gActiveSheetId, setGActiveSheetId] = useState('');
  const [gAppendText, setGAppendText] = useState('');

  const [gNewDocTitle, setGNewDocTitle] = useState('');
  const [gNewTaskTitle, setGNewTaskTitle] = useState('');
  const [gEventTitle, setGEventTitle] = useState('');
  const [gEventStart, setGEventStart] = useState('');
  const [gMailTo, setGMailTo] = useState('');
  const [gMailSubject, setGMailSubject] = useState('');
  const [gMailBody, setGMailBody] = useState('');

  const [msConfigured, setMsConfigured] = useState(false);
  const [msConnected, setMsConnected] = useState(false);
  const [msConnecting, setMsConnecting] = useState(false);
  const [msNotice, setMsNotice] = useState('');
  const [msProfileName, setMsProfileName] = useState('');
  const [msSection, setMsSection] = useState<MsSection>('onedrive');
  const [msLoading, setMsLoading] = useState(false);
  const [msError, setMsError] = useState('');
  const [msSearch, setMsSearch] = useState('');
  const [msFiles, setMsFiles] = useState<MsDriveItem[]>([]);
  const [msMail, setMsMail] = useState<MsMailItem[]>([]);
  const [msEvents, setMsEvents] = useState<MsEventItem[]>([]);
  const [msTodos, setMsTodos] = useState<MsTodoItem[]>([]);
  const [msTodoListId, setMsTodoListId] = useState('');
  const [msNewTodo, setMsNewTodo] = useState('');
  const [msMailTo, setMsMailTo] = useState('');
  const [msMailSubject, setMsMailSubject] = useState('');
  const [msMailBody, setMsMailBody] = useState('');

  const [msExcelItemId, setMsExcelItemId] = useState('');
  const [msExcelItemName, setMsExcelItemName] = useState('');
  const [msExcelSheets, setMsExcelSheets] = useState<Array<{ id: string; name: string }>>([]);
  const [msExcelSheetName, setMsExcelSheetName] = useState('');
  const [msExcelRange, setMsExcelRange] = useState('A1:F12');
  const [msExcelRows, setMsExcelRows] = useState<unknown[][]>([]);
  const [msExcelEditAddr, setMsExcelEditAddr] = useState('A1');
  const [msExcelEditVal, setMsExcelEditVal] = useState('');

  const msPopupRef = useRef<Window | null>(null);
  const msPollRef = useRef<number | null>(null);

  const [browseInput, setBrowseInput] = useState(initialBrowseInput || '');
  const [browseMode, setBrowseMode] = useState<'surf' | 'url'>('surf');
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseError, setBrowseError] = useState('');
  const [browseResult, setBrowseResult] = useState<BrowseResult | null>(null);
  const [browseHistory, setBrowseHistory] = useState<BrowseResult[]>([]);

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
    if (initialBrowseInput) {
      const looksLikeUrl = /^(https?:\/\/)?[\w-]+\.[a-z]{2,}(\/|$)/i.test(initialBrowseInput.trim()) && !initialBrowseInput.includes(' ');
      setSubTab('browser');
      setBrowseInput(initialBrowseInput);
      setBrowseMode(looksLikeUrl ? 'url' : 'surf');
    }
    if (initialSubTab || initialBrowseInput) onClearInitial?.();
  }, [initialSubTab, initialBrowseInput, onClearInitial]);

  useEffect(() => {
    return initGoogleAuth(
      (user, token) => {
        setGUser(user);
        setGToken(token);
        setGChecking(false);
      },
      () => {
        setGUser(null);
        setGToken(null);
        setGChecking(false);
      }
    );
  }, []);

  const refreshMsStatus = useCallback(async () => {
    try {
      const r = await fetch(apiUrl('/api/ms/auth/status'), { credentials: 'include' });
      if (!r.ok) return;
      const data = await readJsonResponse<{ configured?: boolean; connected?: boolean }>(r);
      setMsConfigured(Boolean(data.configured));
      setMsConnected(Boolean(data.connected));
      if (data.connected) {
        const pr = await fetch(apiUrl('/api/ms/profile'), { credentials: 'include' });
        if (pr.ok) {
          const p = await readJsonResponse<{ displayName?: string; mail?: string; userPrincipalName?: string }>(pr);
          setMsProfileName(p.displayName || p.mail || p.userPrincipalName || 'Microsoft Account');
        }
      } else {
        setMsProfileName('');
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    refreshMsStatus();
  }, [refreshMsStatus]);

  useEffect(() => {
    const stopPoll = () => {
      if (msPollRef.current !== null) {
        window.clearInterval(msPollRef.current);
        msPollRef.current = null;
      }
    };
    const onMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!msPopupRef.current || event.source !== msPopupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPoll();
        msPopupRef.current = null;
        setMsConnecting(false);
        setMsNotice('Microsoft 365 connected!');
        refreshMsStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPoll();
        msPopupRef.current = null;
        setMsConnecting(false);
        setMsNotice(String(event.data?.error || 'Microsoft connection failed.'));
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
      stopPoll();
    };
  }, [refreshMsStatus]);

  const loadGoogleSection = useCallback(
    async (sec: GoogleSection, tokenOverride?: string) => {
      const tok = tokenOverride || gToken;
      if (!tok) return;
      setGLoading(true);
      setGError('');
      setGPreviewText('');
      setGPreviewRows([]);
      setGPreviewTitle('');
      try {
        if (sec === 'drive') setGFiles(await listDriveFiles(tok, { query: gSearch, pageSize: 20 }));
        else if (sec === 'sheets') setGFiles(await listDriveFiles(tok, { query: gSearch, mimeType: 'application/vnd.google-apps.spreadsheet' }));
        else if (sec === 'docs') setGFiles(await listDriveFiles(tok, { query: gSearch, mimeType: 'application/vnd.google-apps.document' }));
        else if (sec === 'slides') setGFiles(await listDriveFiles(tok, { query: gSearch, mimeType: 'application/vnd.google-apps.presentation' }));
        else if (sec === 'forms') setGFiles(await listDriveFiles(tok, { query: gSearch, mimeType: 'application/vnd.google-apps.form' }));
        else if (sec === 'gmail') setGMail(await listRecentGmail(tok, 10));
        else if (sec === 'calendar') setGEvents(await listUpcomingCalendarEvents(tok));
        else if (sec === 'tasks') setGTasks(await listGoogleTasks(tok));
        else if (sec === 'contacts') setGContacts(await listGoogleContacts(tok));
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          setGToken(null);
          setGUser(null);
        }
        setGError(e.message || 'Could not load Google Workspace data.');
      } finally {
        setGLoading(false);
      }
    },
    [gSearch, gToken]
  );

  useEffect(() => {
    if (subTab === 'google' && gToken) loadGoogleSection(gSection);
  }, [subTab, gToken, gSection, loadGoogleSection]);

  const loadMsSection = useCallback(
    async (sec: MsSection) => {
      if (!msConnected) return;
      setMsLoading(true);
      setMsError('');
      try {
        if (sec === 'onedrive' || sec === 'excel') {
          const q = sec === 'excel' ? (msSearch.trim() || '.xlsx') : msSearch.trim();
          const url = q ? `/api/ms/drive?q=${encodeURIComponent(q)}` : '/api/ms/drive';
          const r = await fetch(apiUrl(url), { credentials: 'include' });
          const d = await readJsonResponse<{ value?: MsDriveItem[]; error?: { message?: string } | string }>(r);
          if (!r.ok) {
            if (r.status === 401) setMsConnected(false);
            throw new Error(typeof d.error === 'string' ? d.error : d.error?.message || 'OneDrive error');
          }
          const items = d.value || [];
          setMsFiles(sec === 'excel' ? items.filter((f) => /\.xlsx?$/i.test(f.name)) : items);
        } else if (sec === 'mail') {
          const r = await fetch(apiUrl('/api/ms/mail'), { credentials: 'include' });
          const d = await readJsonResponse<{ value?: MsMailItem[]; error?: { message?: string } | string }>(r);
          if (!r.ok) throw new Error(typeof d.error === 'string' ? d.error : d.error?.message || 'Outlook error');
          setMsMail(d.value || []);
        } else if (sec === 'calendar') {
          const r = await fetch(apiUrl('/api/ms/calendar'), { credentials: 'include' });
          const d = await readJsonResponse<{ value?: MsEventItem[]; error?: { message?: string } | string }>(r);
          if (!r.ok) throw new Error(typeof d.error === 'string' ? d.error : d.error?.message || 'Calendar error');
          setMsEvents(d.value || []);
        } else if (sec === 'todo') {
          const r = await fetch(apiUrl('/api/ms/todo'), { credentials: 'include' });
          const d = await readJsonResponse<{ listId?: string; value?: MsTodoItem[]; error?: { message?: string } | string }>(r);
          if (!r.ok) throw new Error(typeof d.error === 'string' ? d.error : d.error?.message || 'To Do error');
          setMsTodoListId(d.listId || '');
          setMsTodos(d.value || []);
        }
      } catch (err) {
        setMsError(err instanceof Error ? err.message : 'Failed to load Microsoft 365 data.');
      } finally {
        setMsLoading(false);
      }
    },
    [msConnected, msSearch]
  );

  useEffect(() => {
    if (subTab === 'microsoft' && msConnected) loadMsSection(msSection);
  }, [subTab, msConnected, msSection, loadMsSection]);

  const runConfirmed = async () => {
    if (!confirmSpec) return;
    setConfirmBusy(true);
    try {
      await confirmSpec.action();
      setConfirmSpec(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGSigningIn(true);
    setGNotice('');
    try {
      const { user, accessToken } = await signInWithGoogleWorkspace();
      setGUser(user);
      setGToken(accessToken);
      loadGoogleSection(gSection, accessToken);
    } catch (err) {
      setGNotice(err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.');
    } finally {
      setGSigningIn(false);
    }
  };

  const handleMsConnect = async () => {
    setMsNotice('');
    setMsConnecting(true);
    try {
      const r = await fetch(apiUrl('/api/ms/auth/url'), { credentials: 'include' });
      const data = await readJsonResponse<{ url?: string; error?: string }>(r);
      if (!r.ok || !data.url) throw new Error(data.error || 'Could not start Microsoft 365 sign-in.');
      const popup = window.open(data.url, 'ms_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setMsConnecting(false);
        setMsNotice('Popup blocked — please allow popups to connect Microsoft 365.');
        return;
      }
      msPopupRef.current = popup;
      msPollRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        if (msPollRef.current !== null) {
          window.clearInterval(msPollRef.current);
          msPollRef.current = null;
        }
        msPopupRef.current = null;
        setMsConnecting(false);
        await refreshMsStatus();
      }, 600);
    } catch (err) {
      setMsConnecting(false);
      setMsNotice(err instanceof Error ? err.message : 'Microsoft sign-in failed.');
    }
  };

  const handleMsDisconnect = async () => {
    try {
      await fetch(apiUrl('/api/ms/auth/logout'), { method: 'POST', credentials: 'include' });
    } catch {
      // ignore
    }
    setMsConnected(false);
    setMsProfileName('');
    setMsFiles([]);
    setMsMail([]);
    setMsEvents([]);
    setMsTodos([]);
  };

  const handleOpenGoogleSheet = async (file: GoogleDriveFile) => {
    if (!gToken) return;
    setGLoading(true);
    setGError('');
    try {
      const data = await readGoogleSheetValues(gToken, file.id, 'A1:F20');
      setGPreviewTitle(file.name);
      setGActiveSheetId(file.id);
      setGPreviewRows(data.values || []);
    } catch (err) {
      setGError(err instanceof Error ? err.message : 'Failed to read spreadsheet.');
    } finally {
      setGLoading(false);
    }
  };

  const handleOpenGoogleDoc = async (file: GoogleDriveFile) => {
    if (!gToken) return;
    setGLoading(true);
    setGError('');
    try {
      const doc = await readGoogleDocText(gToken, file.id);
      setGPreviewTitle(doc.title);
      setGPreviewText(doc.text || '(Document is empty)');
    } catch (err) {
      setGError(err instanceof Error ? err.message : 'Failed to read Google Doc.');
    } finally {
      setGLoading(false);
    }
  };

  const handleOpenMsExcel = async (item: MsDriveItem) => {
    setMsLoading(true);
    setMsError('');
    try {
      const sr = await fetch(apiUrl(`/api/ms/excel/sheets?itemId=${encodeURIComponent(item.id)}`), { credentials: 'include' });
      const sd = await readJsonResponse<{ value?: Array<{ id: string; name: string }>; error?: { message?: string } | string }>(sr);
      if (!sr.ok) throw new Error(typeof sd.error === 'string' ? sd.error : sd.error?.message || 'Excel sheets error');
      const sheets = sd.value || [];
      setMsExcelItemId(item.id);
      setMsExcelItemName(item.name);
      setMsExcelSheets(sheets);
      const firstSheet = sheets[0]?.name || 'Sheet1';
      setMsExcelSheetName(firstSheet);
      const rr = await fetch(
        apiUrl(`/api/ms/excel/range?itemId=${encodeURIComponent(item.id)}&sheet=${encodeURIComponent(firstSheet)}&address=${encodeURIComponent(msExcelRange)}`),
        { credentials: 'include' }
      );
      const rd = await readJsonResponse<{ values?: unknown[][]; text?: unknown[][] }>(rr);
      setMsExcelRows(rd.text || rd.values || []);
    } catch (err) {
      setMsError(err instanceof Error ? err.message : 'Could not open Excel workbook.');
    } finally {
      setMsLoading(false);
    }
  };

  const handleBrowseSubmit = async (overrideInput?: string, overrideMode?: 'surf' | 'url') => {
    const raw = (overrideInput ?? browseInput).trim();
    if (!raw) return;
    const targetMode =
      overrideMode ??
      (/^(https?:\/\/)?[\w-]+\.[a-z]{2,}(\/|$)/i.test(raw) && !raw.includes(' ') ? 'url' : browseMode);
    setBrowseInput(raw);
    setBrowseMode(targetMode);
    setBrowseLoading(true);
    setBrowseError('');
    try {
      const res = await fetch(apiUrl('/api/browse'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetMode === 'url' ? { mode: 'url', url: raw } : { mode: 'surf', query: raw }),
      });
      const data = await readJsonResponse<BrowseResult & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Could not browse that query/URL.');
      setBrowseResult(data);
      setBrowseHistory((prev) => [data, ...prev.filter((h) => h.title !== data.title)].slice(0, 6));
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : 'Browsing failed.');
    } finally {
      setBrowseLoading(false);
    }
  };

  const googleSections: Array<{ id: GoogleSection; label: string; icon: React.ReactNode }> = [
    { id: 'drive', label: 'Drive', icon: <HardDrive className="w-3.5 h-3.5" /> },
    { id: 'sheets', label: 'Sheets', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { id: 'docs', label: 'Docs', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'slides', label: 'Slides', icon: <Presentation className="w-3.5 h-3.5" /> },
    { id: 'gmail', label: 'Gmail', icon: <Mail className="w-3.5 h-3.5" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-3.5 h-3.5" /> },
    { id: 'contacts', label: 'Contacts', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'forms', label: 'Forms', icon: <FolderOpen className="w-3.5 h-3.5" /> },
  ];

  const msSections: Array<{ id: MsSection; label: string; icon: React.ReactNode }> = [
    { id: 'onedrive', label: 'OneDrive', icon: <HardDrive className="w-3.5 h-3.5" /> },
    { id: 'excel', label: 'Excel', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { id: 'mail', label: 'Outlook Mail', icon: <Mail className="w-3.5 h-3.5" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'todo', label: 'To Do', icon: <CheckSquare className="w-3.5 h-3.5" /> },
  ];

  const callbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  return (
    <div className="space-y-5">
      <div className="rounded-2xl uma-glass p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white font-display">
            Connected Apps &amp; Web Explorer
          </h1>
          <p className="mt-1 text-sm text-purple-100/70">
            Connect Google Workspace, Microsoft 365 (Excel, OneDrive, Outlook), and let Uma explore live websites safely.
          </p>
        </div>

        <div className="grid grid-cols-3 sm:inline-flex rounded-xl bg-black/35 p-1 border border-white/10 w-full md:w-auto max-w-full">
          {(
            [
              { id: 'google', label: 'Google Apps' },
              { id: 'microsoft', label: 'Microsoft 365' },
              { id: 'browser', label: 'Web Browser' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
                  active ? 'uma-accent-btn font-semibold' : 'text-purple-100/75 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'google' && (
        <div className="rounded-2xl uma-glass p-5 sm:p-6 space-y-5">
          {gChecking ? (
            <p className="py-10 text-center text-sm text-purple-100/65">Checking Google connection…</p>
          ) : !gToken || !gUser ? (
            <div className="py-8 max-w-xl mx-auto text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                <HardDrive className="w-6 h-6" style={{ color: 'var(--uma-accent)' }} />
              </div>
              <h2 className="text-lg font-semibold text-white font-display">
                Connect your Google Workspace apps
              </h2>
              <p className="text-sm text-purple-100/75 leading-relaxed">
                Sign in with permission to let Uma access{' '}
                <strong className="text-white">Drive, Sheets, Docs, Slides, Gmail, Calendar, Tasks, Contacts, and Forms</strong>.
                Sending emails or modifying files always asks for your confirmation first.
              </p>

              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={gSigningIn || !isGoogleWorkspaceConfigured}
                  className="inline-flex items-center gap-3 px-4 py-2.5 rounded-md bg-white hover:bg-slate-50 border border-[#dadce0] text-[#1f1f1f] text-sm font-medium shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  <span>{gSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
                </button>
              </div>
              {!isGoogleWorkspaceConfigured && (
                <div className="text-left rounded-xl bg-black/35 border border-white/10 p-4 text-xs text-purple-100/75 space-y-1">
                  <p className="text-white font-semibold">Local / GitHub Clone Setup:</p>
                  <p>
                    Add <span className="font-mono text-white">VITE_FIREBASE_API_KEY</span>,{' '}
                    <span className="font-mono text-white">VITE_FIREBASE_AUTH_DOMAIN</span>,{' '}
                    <span className="font-mono text-white">VITE_FIREBASE_PROJECT_ID</span>, and{' '}
                    <span className="font-mono text-white">VITE_FIREBASE_APP_ID</span> in your local <span className="font-mono">.env</span> (see <span className="font-mono">.env.example</span>).
                  </p>
                </div>
              )}
              {gNotice && <p className="text-xs text-rose-300" role="alert">{gNotice}</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="text-sm">
                  <p className="text-white font-medium">{gUser.displayName || gUser.email}</p>
                  <p className="text-xs text-emerald-300">Connected · Live Google Workspace access (in-memory session)</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => loadGoogleSection(gSection)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs text-white cursor-pointer">
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                  <button type="button" onClick={() => signOutGoogleWorkspace()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-rose-500/25 text-xs text-rose-200 cursor-pointer">
                    <LogOut className="w-3.5 h-3.5" /> Disconnect
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {googleSections.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setGSection(s.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      gSection === s.id ? 'uma-accent-btn font-semibold' : 'bg-white/8 text-purple-100/80 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    {s.icon} {s.label}
                  </button>
                ))}
              </div>

              {(['drive', 'sheets', 'docs', 'slides', 'forms'] as GoogleSection[]).includes(gSection) && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input type="text" value={gSearch} onChange={(e) => setGSearch(e.target.value)} placeholder={`Search ${gSection} by name…`} aria-label="Search Google Drive files" className="flex-1 rounded-lg uma-input px-3 py-2 text-sm text-white placeholder:text-purple-200/40" />
                  <button type="button" onClick={() => loadGoogleSection(gSection)} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg uma-accent-btn text-sm font-medium cursor-pointer">
                    <Search className="w-4 h-4" /> Search
                  </button>
                </div>
              )}

              {gSection === 'docs' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!gNewDocTitle.trim() || !gToken) return;
                    const title = gNewDocTitle.trim();
                    setConfirmSpec({
                      title: 'Create Google Doc?',
                      description: `Create a new Google Doc titled "${title}" in your Google Drive?`,
                      confirmLabel: 'Create Doc',
                      action: async () => {
                        await createGoogleDoc(gToken, title);
                        setGNewDocTitle('');
                        await loadGoogleSection('docs');
                      },
                    });
                  }}
                  className="flex gap-2"
                >
                  <input type="text" value={gNewDocTitle} onChange={(e) => setGNewDocTitle(e.target.value)} placeholder="New Google Doc title…" className="flex-1 rounded-lg uma-input px-3 py-2 text-sm text-white" />
                  <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-medium text-white cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> Create Doc
                  </button>
                </form>
              )}

              {gError && <p className="text-xs text-rose-300" role="alert">{gError}</p>}
              {gLoading && <p className="py-6 text-center text-xs text-purple-100/65">Loading live Google data…</p>}

              {!gLoading && (['drive', 'sheets', 'docs', 'slides', 'forms'] as GoogleSection[]).includes(gSection) && (
                <div className="space-y-3">
                  {gFiles.length === 0 ? (
                    <p className="py-6 text-center text-xs text-purple-100/60">No matching files found in your Google Drive.</p>
                  ) : (
                    <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                      {gFiles.map((file) => {
                        const safeUrl = sanitizeExternalHref(file.webViewLink);
                        return (
                          <li key={file.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm text-slate-100 font-medium truncate">{file.name}</p>
                              <p className="text-[11px] text-purple-100/55 truncate">
                                {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString('en-IN') : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {gSection === 'sheets' && <button type="button" onClick={() => handleOpenGoogleSheet(file)} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer">Read</button>}
                              {gSection === 'docs' && <button type="button" onClick={() => handleOpenGoogleDoc(file)} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer">Read</button>}
                              {safeUrl && (
                                <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-purple-200 hover:text-white">
                                  Open <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {gPreviewRows.length > 0 && (
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-2.5">
                      <p className="text-xs font-semibold text-white">{gPreviewTitle} (A1:F20)</p>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse">
                          <tbody>
                            {gPreviewRows.map((row, ri) => (
                              <tr key={ri} className="border-b border-white/8">
                                {row.map((cell, ci) => <td key={ci} className="py-1.5 px-2 text-purple-100/85 whitespace-nowrap">{cell}</td>)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!gAppendText.trim() || !gToken || !gActiveSheetId) return;
                          const vals = gAppendText.split(',').map((s) => s.trim());
                          setConfirmSpec({
                            title: 'Append row to Google Sheet?',
                            description: `Add [${vals.join(', ')}] to "${gPreviewTitle}"?`,
                            confirmLabel: 'Append Row',
                            action: async () => {
                              await appendGoogleSheetRow(gToken, gActiveSheetId, 'A1:F1', vals);
                              setGAppendText('');
                              const refreshed = await readGoogleSheetValues(gToken, gActiveSheetId, 'A1:F20');
                              setGPreviewRows(refreshed.values || []);
                            },
                          });
                        }}
                        className="flex gap-2"
                      >
                        <input type="text" value={gAppendText} onChange={(e) => setGAppendText(e.target.value)} placeholder="Append comma-separated row…" className="flex-1 rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                        <button type="submit" className="px-3 py-1.5 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer">Append</button>
                      </form>
                    </div>
                  )}

                  {gPreviewText && (
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-1.5">
                      <p className="text-xs font-semibold text-white">{gPreviewTitle}</p>
                      <p className="text-xs text-purple-100/80 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">{gPreviewText}</p>
                    </div>
                  )}
                </div>
              )}

              {!gLoading && gSection === 'gmail' && (
                <div className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!gToken || !gMailTo.trim() || !gMailBody.trim()) return;
                      const to = gMailTo.trim();
                      const subject = gMailSubject.trim() || '(No Subject)';
                      const body = gMailBody.trim();
                      setConfirmSpec({
                        title: 'Send Gmail message?',
                        description: `To: ${to}\nSubject: ${subject}\n\nSend this email from your Gmail account?`,
                        confirmLabel: 'Send Email',
                        action: async () => {
                          await sendGmailMessage(gToken, to, subject, body);
                          setGMailTo('');
                          setGMailSubject('');
                          setGMailBody('');
                          await loadGoogleSection('gmail');
                        },
                      });
                    }}
                    className="rounded-xl bg-black/25 border border-white/10 p-3 space-y-2"
                  >
                    <p className="text-xs font-semibold text-white">Send Email (requires confirmation)</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input type="email" value={gMailTo} onChange={(e) => setGMailTo(e.target.value)} placeholder="Recipient email" className="rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                      <input type="text" value={gMailSubject} onChange={(e) => setGMailSubject(e.target.value)} placeholder="Subject" className="rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                    </div>
                    <textarea value={gMailBody} onChange={(e) => setGMailBody(e.target.value)} rows={2} placeholder="Write your email…" className="w-full rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                    <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer"><Send className="w-3.5 h-3.5" /> Send Gmail</button>
                  </form>
                  <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                    {gMail.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No recent emails returned.</li> : gMail.map((m) => (
                      <li key={m.id} className="py-2.5 space-y-0.5">
                        <p className="text-sm text-white font-medium truncate">{m.subject}</p>
                        <p className="text-[11px] text-purple-200/65 truncate">{m.from}</p>
                        <p className="text-xs text-purple-100/75 line-clamp-2">{m.snippet}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!gLoading && gSection === 'calendar' && (
                <div className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!gToken || !gEventTitle.trim() || !gEventStart) return;
                      const startDate = new Date(gEventStart);
                      const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
                      setConfirmSpec({
                        title: 'Create Calendar event?',
                        description: `Add "${gEventTitle.trim()}" on ${startDate.toLocaleString('en-IN')}?`,
                        confirmLabel: 'Add Event',
                        action: async () => {
                          await createGoogleCalendarEvent(gToken, gEventTitle.trim(), startDate.toISOString(), endDate.toISOString());
                          setGEventTitle('');
                          setGEventStart('');
                          await loadGoogleSection('calendar');
                        },
                      });
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <input type="text" value={gEventTitle} onChange={(e) => setGEventTitle(e.target.value)} placeholder="Event title" className="rounded-lg uma-input px-3 py-2 text-xs text-white" />
                    <input type="datetime-local" value={gEventStart} onChange={(e) => setGEventStart(e.target.value)} className="rounded-lg uma-input px-3 py-2 text-xs text-white" />
                    <button type="submit" className="px-3.5 py-2 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer">Add Event</button>
                  </form>
                  <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                    {gEvents.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No upcoming events found.</li> : gEvents.map((ev) => (
                      <li key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm text-white">{ev.summary}</p>
                          <p className="text-xs text-purple-100/60">{ev.start ? new Date(ev.start).toLocaleString('en-IN') : ''}</p>
                        </div>
                        {sanitizeExternalHref(ev.htmlLink) && <a href={sanitizeExternalHref(ev.htmlLink)!} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-200 hover:text-white inline-flex items-center gap-1">Open <ExternalLink className="w-3 h-3" /></a>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!gLoading && gSection === 'tasks' && (
                <div className="space-y-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!gToken || !gNewTaskTitle.trim()) return;
                      const title = gNewTaskTitle.trim();
                      setConfirmSpec({
                        title: 'Add Google Task?',
                        description: `Create "${title}" in your Google Tasks list?`,
                        confirmLabel: 'Add Task',
                        action: async () => {
                          await createGoogleTask(gToken, title);
                          setGNewTaskTitle('');
                          await loadGoogleSection('tasks');
                        },
                      });
                    }}
                    className="flex gap-2"
                  >
                    <input type="text" value={gNewTaskTitle} onChange={(e) => setGNewTaskTitle(e.target.value)} placeholder="Add a Google Task…" className="flex-1 rounded-lg uma-input px-3 py-2 text-xs text-white" />
                    <button type="submit" className="px-3.5 py-2 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer">Add Task</button>
                  </form>
                  <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                    {gTasks.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No open Google Tasks.</li> : gTasks.map((t) => <li key={t.id} className="py-2 text-sm text-slate-100">{t.title}</li>)}
                  </ul>
                </div>
              )}

              {!gLoading && gSection === 'contacts' && (
                <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                  {gContacts.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No Google Contacts returned.</li> : gContacts.map((c) => (
                    <li key={c.resourceName} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-white font-medium">{c.name}</span>
                      <span className="text-purple-100/65">{c.phone || c.email || '—'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'microsoft' && (
        <div className="rounded-2xl uma-glass p-5 sm:p-6 space-y-5">
          {!msConnected ? (
            <div className="py-8 max-w-xl mx-auto text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                <FileSpreadsheet className="w-6 h-6" style={{ color: 'var(--uma-accent)' }} />
              </div>
              <h2 className="text-lg font-semibold text-white font-display">
                Connect Microsoft 365 (Excel, OneDrive, Word, Outlook, To Do)
              </h2>
              <p className="text-sm text-purple-100/75 leading-relaxed">
                Access your <strong className="text-white">OneDrive files</strong>, read &amp; edit{' '}
                <strong className="text-white">Excel spreadsheets</strong>, check &amp; send{' '}
                <strong className="text-white">Outlook emails</strong>, view <strong className="text-white">Calendar</strong>, and manage{' '}
                <strong className="text-white">Microsoft To Do</strong> — all securely via server-side OAuth.
              </p>
              <button type="button" onClick={handleMsConnect} disabled={msConnecting || !msConfigured} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl uma-accent-btn text-sm font-semibold cursor-pointer disabled:opacity-50">
                {msConnecting ? 'Connecting…' : 'Connect Microsoft 365'}
              </button>
              {!msConfigured && (
                <div className="text-left rounded-xl bg-black/35 border border-white/10 p-4 text-xs text-purple-100/75 space-y-1.5">
                  <p className="text-white font-semibold">Quick Setup Required (Azure Portal):</p>
                  <p>1. Register an app at Azure / Microsoft Entra ID and add redirect URL:</p>
                  <p className="font-mono text-[11px] bg-black/40 rounded px-2 py-1 break-all text-emerald-300">{callbackUrl}</p>
                  <p>2. Add <span className="font-mono text-white">MICROSOFT_CLIENT_ID</span> and <span className="font-mono text-white">MICROSOFT_CLIENT_SECRET</span> in <strong>Settings &gt; Secrets</strong>.</p>
                </div>
              )}
              {msNotice && <p className="text-xs text-rose-300" role="alert">{msNotice}</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="text-sm">
                  <p className="text-white font-medium">{msProfileName || 'Microsoft 365'}</p>
                  <p className="text-xs text-emerald-300">Connected · Server-side HttpOnly session</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => loadMsSection(msSection)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs text-white cursor-pointer"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
                  <button type="button" onClick={handleMsDisconnect} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-rose-500/25 text-xs text-rose-200 cursor-pointer"><LogOut className="w-3.5 h-3.5" /> Disconnect</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {msSections.map((s) => (
                  <button key={s.id} type="button" onClick={() => setMsSection(s.id)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${msSection === s.id ? 'uma-accent-btn font-semibold' : 'bg-white/8 text-purple-100/80 hover:bg-white/14 hover:text-white'}`}>{s.icon} {s.label}</button>
                ))}
              </div>
              {(msSection === 'onedrive' || msSection === 'excel') && (
                <div className="flex gap-2">
                  <input type="text" value={msSearch} onChange={(e) => setMsSearch(e.target.value)} placeholder={msSection === 'excel' ? 'Search Excel workbooks (.xlsx)…' : 'Search OneDrive files…'} className="flex-1 rounded-lg uma-input px-3 py-2 text-sm text-white" />
                  <button type="button" onClick={() => loadMsSection(msSection)} className="px-4 py-2 rounded-lg uma-accent-btn text-sm font-medium cursor-pointer">Search</button>
                </div>
              )}
              {msError && <p className="text-xs text-rose-300" role="alert">{msError}</p>}
              {msLoading && <p className="py-6 text-center text-xs text-purple-100/65">Loading live Microsoft 365 data…</p>}
              {!msLoading && (msSection === 'onedrive' || msSection === 'excel') && (
                <div className="space-y-3">
                  <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                    {msFiles.length === 0 ? <li className="py-6 text-center text-xs text-purple-100/60">No matching OneDrive files found.</li> : msFiles.map((f) => {
                      const isExcel = /\.xlsx?$/i.test(f.name);
                      const safeUrl = sanitizeExternalHref(f.webUrl);
                      return (
                        <li key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                          <p className="text-sm text-white truncate">{f.name}</p>
                          <div className="flex items-center gap-2 shrink-0">
                            {isExcel && <button type="button" onClick={() => handleOpenMsExcel(f)} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer">Open Excel</button>}
                            {safeUrl && <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-200 hover:text-white inline-flex items-center gap-1">Open <ExternalLink className="w-3 h-3" /></a>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {msExcelItemId && (
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white">{msExcelItemName} — {msExcelSheetName} ({msExcelRange})</p>
                        <div className="flex items-center gap-2">
                          <select value={msExcelSheetName} onChange={(e) => setMsExcelSheetName(e.target.value)} className="rounded uma-input px-2 py-1 text-xs text-white">
                            {msExcelSheets.map((sh) => <option key={sh.id} value={sh.name}>{sh.name}</option>)}
                          </select>
                          <input type="text" value={msExcelRange} onChange={(e) => setMsExcelRange(e.target.value)} className="w-24 rounded uma-input px-2 py-1 text-xs text-white font-mono" />
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse">
                          <tbody>{msExcelRows.map((row, ri) => <tr key={ri} className="border-b border-white/8">{row.map((cell, ci) => <td key={ci} className="py-1.5 px-2 text-purple-100/85 whitespace-nowrap">{String(cell ?? '')}</td>)}</tr>)}</tbody>
                        </table>
                      </div>
                      <form onSubmit={(e) => {
                        e.preventDefault();
                        if (!msExcelEditAddr.trim()) return;
                        const addr = msExcelEditAddr.trim().toUpperCase();
                        const val = msExcelEditVal;
                        setConfirmSpec({
                          title: 'Update Excel cell?',
                          description: `Set cell ${addr} in "${msExcelItemName}" (${msExcelSheetName}) to "${val}"?`,
                          confirmLabel: 'Update Cell',
                          action: async () => {
                            const resp = await fetch(apiUrl('/api/ms/excel/range'), { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: msExcelItemId, sheet: msExcelSheetName, address: addr, values: [[val]] }) });
                            if (!resp.ok) throw new Error('Failed to update cell');
                            setMsExcelEditVal('');
                            await handleOpenMsExcel({ id: msExcelItemId, name: msExcelItemName });
                          },
                        });
                      }} className="flex gap-2">
                        <input type="text" value={msExcelEditAddr} onChange={(e) => setMsExcelEditAddr(e.target.value)} placeholder="A1" className="w-20 rounded-lg uma-input px-2 py-1.5 text-xs font-mono text-white" />
                        <input type="text" value={msExcelEditVal} onChange={(e) => setMsExcelEditVal(e.target.value)} placeholder="New cell value…" className="flex-1 rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                        <button type="submit" className="px-3 py-1.5 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer">Save Cell</button>
                      </form>
                    </div>
                  )}
                </div>
              )}
              {!msLoading && msSection === 'mail' && (
                <div className="space-y-4">
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    if (!msMailTo.trim() || !msMailBody.trim()) return;
                    const to = msMailTo.trim();
                    const subject = msMailSubject.trim() || '(No Subject)';
                    const body = msMailBody.trim();
                    setConfirmSpec({
                      title: 'Send Outlook email?',
                      description: `To: ${to}\nSubject: ${subject}\n\nSend from your Microsoft 365 Outlook mailbox?`,
                      confirmLabel: 'Send Email',
                      action: async () => {
                        const r = await fetch(apiUrl('/api/ms/mail/send'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to, subject, body }) });
                        if (!r.ok) throw new Error('Failed to send Outlook mail');
                        setMsMailTo(''); setMsMailSubject(''); setMsMailBody('');
                        await loadMsSection('mail');
                      },
                    });
                  }} className="rounded-xl bg-black/25 border border-white/10 p-3 space-y-2">
                    <p className="text-xs font-semibold text-white">Send Outlook Email</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input type="email" value={msMailTo} onChange={(e) => setMsMailTo(e.target.value)} placeholder="Recipient email" className="rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                      <input type="text" value={msMailSubject} onChange={(e) => setMsMailSubject(e.target.value)} placeholder="Subject" className="rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                    </div>
                    <textarea value={msMailBody} onChange={(e) => setMsMailBody(e.target.value)} rows={2} placeholder="Write message…" className="w-full rounded-lg uma-input px-3 py-1.5 text-xs text-white" />
                    <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer"><Send className="w-3.5 h-3.5" /> Send Outlook</button>
                  </form>
                  <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                    {msMail.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No Outlook emails found.</li> : msMail.map((m) => (
                      <li key={m.id} className="py-2.5">
                        <p className="text-sm text-white font-medium truncate">{m.subject || '(No Subject)'}</p>
                        <p className="text-[11px] text-purple-200/65 truncate">{m.from?.emailAddress?.name || m.from?.emailAddress?.address || ''}</p>
                        <p className="text-xs text-purple-100/75 line-clamp-2">{m.bodyPreview}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!msLoading && msSection === 'calendar' && (
                <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                  {msEvents.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No Outlook calendar events found.</li> : msEvents.map((ev) => (
                    <li key={ev.id} className="py-2.5">
                      <p className="text-sm text-white">{ev.subject || '(Untitled)'}</p>
                      <p className="text-xs text-purple-100/60">{ev.start?.dateTime ? new Date(ev.start.dateTime).toLocaleString('en-IN') : ''}</p>
                    </li>
                  ))}
                </ul>
              )}
              {!msLoading && msSection === 'todo' && (
                <div className="space-y-3">
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    if (!msNewTodo.trim()) return;
                    const title = msNewTodo.trim();
                    setConfirmSpec({
                      title: 'Add Microsoft To Do task?',
                      description: `Create "${title}" in Microsoft To Do?`,
                      confirmLabel: 'Add Task',
                      action: async () => {
                        await fetch(apiUrl('/api/ms/todo'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listId: msTodoListId, title }) });
                        setMsNewTodo('');
                        await loadMsSection('todo');
                      },
                    });
                  }} className="flex gap-2">
                    <input type="text" value={msNewTodo} onChange={(e) => setMsNewTodo(e.target.value)} placeholder="New Microsoft To Do task…" className="flex-1 rounded-lg uma-input px-3 py-2 text-xs text-white" />
                    <button type="submit" className="px-3.5 py-2 rounded-lg uma-accent-btn text-xs font-medium cursor-pointer">Add</button>
                  </form>
                  <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                    {msTodos.length === 0 ? <li className="py-4 text-center text-xs text-purple-100/60">No To Do tasks yet.</li> : msTodos.map((t) => <li key={t.id} className="py-2 text-sm text-white">{t.title}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'browser' && (
        <div className="rounded-2xl uma-glass p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white font-display inline-flex items-center gap-2">
              <Compass className="w-5 h-5" style={{ color: 'var(--uma-accent)' }} />
              Uma Autonomous Web Explorer
            </h2>
            <div className="inline-flex rounded-lg bg-black/35 p-0.5 border border-white/10 text-xs">
              <button type="button" onClick={() => setBrowseMode('surf')} className={`px-3 py-1 rounded-md cursor-pointer ${browseMode === 'surf' ? 'uma-accent-btn font-semibold' : 'text-purple-100/75'}`}>Explore Topic</button>
              <button type="button" onClick={() => setBrowseMode('url')} className={`px-3 py-1 rounded-md cursor-pointer ${browseMode === 'url' ? 'uma-accent-btn font-semibold' : 'text-purple-100/75'}`}>Open URL</button>
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleBrowseSubmit(); }} className="flex flex-col sm:flex-row gap-2">
            <input type="text" value={browseInput} onChange={(e) => setBrowseInput(e.target.value)} aria-label="Web search topic or URL" placeholder={browseMode === 'url' ? 'Enter public website URL (e.g. https://en.wikipedia.org/wiki/India)' : 'Ask Uma to explore the internet (e.g. GST filing dates 2026 India)…'} className="flex-1 rounded-xl uma-input px-4 py-2.5 text-sm text-white placeholder:text-purple-200/40" />
            <button type="submit" disabled={browseLoading} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl uma-accent-btn text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap">
              <Globe className="w-4 h-4" />
              {browseLoading ? 'Browsing…' : browseMode === 'url' ? 'Read Page' : 'Surf Web'}
            </button>
          </form>

          {browseError && <p className="text-xs text-rose-300" role="alert">{browseError}</p>}

          {browseResult && (
            <div className="space-y-4 pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-white font-display">{browseResult.title}</h3>
                {browseResult.url && sanitizeExternalHref(browseResult.url) && (
                  <a href={sanitizeExternalHref(browseResult.url)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-purple-200 hover:text-white">
                    Open Original <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              {browseResult.summary && <div className="rounded-xl bg-black/30 border border-white/10 p-4"><MarkdownBlock content={browseResult.summary} /></div>}
              {browseResult.headings.length > 0 && (
                <div className="flex flex-wrap gap-1.5">{browseResult.headings.map((h, i) => <span key={i} className="px-2.5 py-1 rounded-lg bg-white/8 text-xs text-slate-200">{h}</span>)}</div>
              )}
              {browseResult.excerpt && <div className="rounded-xl bg-black/25 border border-white/10 p-3 max-h-56 overflow-y-auto"><p className="text-xs text-purple-100/75 whitespace-pre-wrap leading-relaxed">{browseResult.excerpt}</p></div>}
              {browseResult.links.length > 0 && (
                <ul className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 px-3">
                  {browseResult.links.map((lnk, i) => {
                    const safe = sanitizeExternalHref(lnk.url);
                    if (!safe) return null;
                    return (
                      <li key={i} className="py-2 flex items-center justify-between gap-3 text-xs">
                        <a href={safe} target="_blank" rel="noopener noreferrer" className="text-slate-200 hover:text-white truncate">{lnk.title}</a>
                        <button type="button" onClick={() => handleBrowseSubmit(safe, 'url')} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white whitespace-nowrap shrink-0 cursor-pointer">Surf Next</button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {browseHistory.length > 0 && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap gap-2">
              {browseHistory.map((item, idx) => <button key={idx} type="button" onClick={() => setBrowseResult(item)} className="px-3 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-purple-100 cursor-pointer">{item.title.slice(0, 36)}</button>)}
            </div>
          )}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(confirmSpec)}
        title={confirmSpec?.title || ''}
        description={confirmSpec?.description || ''}
        confirmLabel={confirmSpec?.confirmLabel || 'Confirm'}
        busy={confirmBusy}
        onConfirm={runConfirmed}
        onCancel={() => setConfirmSpec(null)}
      />
    </div>
  );
};
