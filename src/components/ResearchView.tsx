import React, { useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import type { SavedResearchReport } from '../types';
import { MarkdownBlock } from './MarkdownBlock';
import { apiUrl, readJsonResponse } from '../lib/apiBase';

interface ResearchViewProps {
  reports: SavedResearchReport[];
  onSaveReport: (report: SavedResearchReport) => void;
  onDeleteReport: (id: string) => void;
  initialTopic?: string;
  onClearInitialTopic?: () => void;
}

const STARTER_TOPICS = [
  'Best Edge AI models for Android smartphones offline',
  'Voice AI Agent tech stack low latency Hindi Hinglish',
  'Indian Income Tax New vs Old Regime key rules FY 2026-27',
  'RAG vs Fine-tuning architecture trade-offs for enterprises',
];

export const ResearchView: React.FC<ResearchViewProps> = ({
  reports,
  onSaveReport,
  onDeleteReport,
  initialTopic,
  onClearInitialTopic,
}) => {
  const [topic, setTopic] = useState(initialTopic || '');
  const [depth, setDepth] = useState<'quick' | 'report' | 'technical'>('report');
  const [followUp, setFollowUp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeReport, setActiveReport] = useState<SavedResearchReport | null>(
    reports[0] || null
  );

  React.useEffect(() => {
    if (initialTopic) {
      setTopic(initialTopic);
      onClearInitialTopic?.();
    }
  }, [initialTopic, onClearInitialTopic]);

  const runResearch = async (overrideTopic?: string, isFollowUp = false) => {
    const queryTopic = (overrideTopic ?? topic).trim();
    if (queryTopic.length < 3) {
      setError('Please enter a research topic (at least 3 characters).');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/research'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: queryTopic,
          depth,
          followUp: isFollowUp ? followUp.trim() : undefined,
        }),
      });
      const data = await readJsonResponse<{
        report?: string;
        citations?: SavedResearchReport['citations'];
        trace?: SavedResearchReport['trace'];
        modelUsed?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data?.report) {
        throw new Error(data?.error || 'Research request failed.');
      }

      const saved: SavedResearchReport = {
        id: `res_${Date.now()}`,
        topic: isFollowUp && followUp.trim() ? `${queryTopic} — ${followUp.trim()}` : queryTopic,
        depth,
        report: data.report,
        citations: Array.isArray(data.citations) ? data.citations : [],
        trace: Array.isArray(data.trace) ? data.trace : [],
        modelUsed: data.modelUsed || 'gemini-helium + google_search',
        createdAt: new Date().toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      onSaveReport(saved);
      setActiveReport(saved);
      setFollowUp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete research.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = (item: SavedResearchReport) => {
    const sourcesMd = item.citations.length
      ? `\n\n## Sources\n${item.citations.map((c) => `- [${c.title}](${c.url})`).join('\n')}`
      : '';
    const blob = new Blob([`# ${item.topic}\n\n${item.report}${sourcesMd}\n`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uma-research-${item.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & transparent model notice */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white font-display tracking-tight">
            Web Research &amp; Cited Reports
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            Live web-grounded synthesis with clickable sources, comparison tables, and Markdown export.
          </p>
        </div>
        <p className="text-xs text-slate-400">
          Active engine: <span className="font-mono text-slate-200">gemini-helium + google_search</span>
        </p>
      </div>

      {/* Honest transparency notice regarding declined paid Deep Research key */}
      <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 px-4 py-3 text-sm text-amber-200 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
        <div>
          Autonomous Deep Research Agent (<span className="font-mono text-amber-100">deep-research-preview-04-2026</span>) requires a billing-enabled API key, which was declined during setup. Research here uses free-tier <span className="font-mono text-amber-100">gemini-helium</span> with live Google Search grounding instead.
        </div>
      </div>

      {/* Research input workbench */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runResearch();
        }}
        className="rounded-2xl uma-glass p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="research-topic-input" className="sr-only">
              Research topic
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="research-topic-input"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ask Uma to research any technology, tax rule, or market topic..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl uma-input text-sm text-white placeholder:text-purple-200/45 focus:outline-none focus:ring-2 focus:ring-purple-400 min-h-[44px]"
            />
          </div>

          <label htmlFor="research-depth-select" className="sr-only">
            Report format
          </label>
          <select
            id="research-depth-select"
            value={depth}
            onChange={(e) => setDepth(e.target.value as 'quick' | 'report' | 'technical')}
            className="rounded-xl uma-input px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400 min-h-[44px]"
          >
            <option value="quick">Quick Brief</option>
            <option value="report">Structured Report</option>
            <option value="technical">Technical Blueprint</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl uma-accent-btn disabled:opacity-60 text-sm font-semibold transition-all whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            {loading ? 'Researching...' : 'Run Research'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {STARTER_TOPICS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setTopic(item);
              }}
              className="text-xs px-3 py-1.5 rounded-lg uma-input text-purple-100/80 hover:text-white hover:border-white/25 transition-colors cursor-pointer text-left"
            >
              {item}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-sm text-red-200">
            {error}
          </div>
        )}
      </form>

      {/* Main results + saved history */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Saved history sidebar */}
        <aside className="lg:col-span-4 rounded-2xl uma-glass p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-white font-display">Saved Reports</h2>
            <span className="text-xs text-slate-400 tabular-nums">{reports.length}</span>
          </div>

          {reports.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No saved reports yet. Run a research query above to create your first cited report.
            </p>
          ) : (
            <div className="divide-y divide-white/8">
              {reports.map((item) => {
                const isActive = activeReport?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`py-3 flex items-start justify-between gap-2 ${
                      isActive ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveReport(item)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <p
                        className={`text-sm font-medium line-clamp-2 ${
                          isActive ? 'text-blue-300' : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        {item.topic}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {item.createdAt} · {item.citations.length} source(s)
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteReport(item.id);
                        if (activeReport?.id === item.id) {
                          setActiveReport(reports.find((r) => r.id !== item.id) || null);
                        }
                      }}
                      aria-label={`Delete report ${item.topic}`}
                      className="p-1.5 text-slate-500 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active report view */}
        <section className="lg:col-span-8 rounded-2xl uma-glass p-5 lg:p-6 min-h-[360px]">
          {loading ? (
            <div className="space-y-4 py-6">
              <div className="flex items-center gap-2.5 text-blue-300 text-sm font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching web sources and synthesizing report...
              </div>
              <div className="space-y-2.5 animate-pulse">
                <div className="h-5 w-2/3 rounded bg-slate-800" />
                <div className="h-3.5 w-full rounded bg-slate-800/80" />
                <div className="h-3.5 w-5/6 rounded bg-slate-800/80" />
                <div className="h-3.5 w-4/5 rounded bg-slate-800/80" />
                <div className="h-24 w-full rounded bg-slate-800/60 mt-4" />
              </div>
            </div>
          ) : activeReport ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-white/8">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold text-white font-display leading-snug">
                    {activeReport.topic}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    {activeReport.createdAt} · {activeReport.modelUsed} · {activeReport.citations.length} cited source(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(activeReport)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .md
                </button>
              </div>

              {/* Execution trace */}
              {activeReport.trace.length > 0 && (
                <div className="pb-4 border-b border-white/8">
                  <h3 className="text-xs font-medium text-slate-400 mb-2">Research Steps</h3>
                  <div className="space-y-1.5">
                    {activeReport.trace.map((step, idx) => (
                      <p key={idx} className="text-xs text-slate-300">
                        <span className="font-mono text-slate-400">{step.kind}</span>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span>{step.detail}</span>
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <MarkdownBlock content={activeReport.report} />

              {/* Citations */}
              {activeReport.citations.length > 0 && (
                <div className="pt-4 border-t border-white/8">
                  <h3 className="text-sm font-semibold text-white font-display mb-2.5">
                    Cited Web Sources
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeReport.citations.map((cite) => (
                      <a
                        key={cite.url}
                        href={cite.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl uma-input hover:border-white/30 text-xs text-purple-50 hover:text-white transition-colors"
                      >
                        <span className="truncate">{cite.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Follow-up refinement */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (followUp.trim()) runResearch(activeReport.topic, true);
                }}
                className="pt-4 border-t border-white/8 flex flex-col sm:flex-row gap-2.5"
              >
                <label htmlFor="research-followup" className="sr-only">
                  Follow-up refinement
                </label>
                <input
                  id="research-followup"
                  type="text"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  placeholder="Ask a follow-up to expand or verify a section..."
                  className="flex-1 rounded-xl uma-input px-3.5 py-2 text-sm text-white placeholder:text-purple-200/45 focus:outline-none focus:ring-2 focus:ring-purple-400 min-h-[42px]"
                />
                <button
                  type="submit"
                  disabled={loading || !followUp.trim()}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-sm font-medium text-white whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer"
                >
                  Refine Report
                </button>
              </form>
            </div>
          ) : (
            <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-6">
              <Globe className="w-8 h-8 text-slate-500 mb-3" />
              <h2 className="text-base font-semibold text-white font-display">
                Ready for Live Grounded Research
              </h2>
              <p className="mt-1 text-sm text-slate-400 max-w-md">
                Pick a starter topic or type any question above. Uma searches live web sources and builds a structured report with citations.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
