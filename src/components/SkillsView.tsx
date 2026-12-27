import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Bot,
  CheckSquare,
  Cpu,
  Eye,
  MessageSquareText,
  Network,
  PenTool,
  Search,
  Square,
  TrendingUp,
  Workflow,
} from 'lucide-react';
import { AI_CATEGORIES, AI_SKILL_TRACKS } from '../data/knowledge';

type FilterMode = 'all' | 'categories' | 'non-tech' | 'tech' | 'business';

interface SkillsViewProps {
  completedSkillIds: string[];
  onToggleSkill: (id: string) => void;
  onRunPrompt: (prompt: string) => void;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  PenTool: <PenTool className="w-4 h-4 text-blue-400" />,
  TrendingUp: <TrendingUp className="w-4 h-4 text-blue-400" />,
  Network: <Network className="w-4 h-4 text-blue-400" />,
  MessageSquareText: <MessageSquareText className="w-4 h-4 text-blue-400" />,
  Eye: <Eye className="w-4 h-4 text-blue-400" />,
  Workflow: <Workflow className="w-4 h-4 text-blue-400" />,
  AudioLines: <AudioLines className="w-4 h-4 text-blue-400" />,
  Bot: <Bot className="w-4 h-4 text-blue-400" />,
  Cpu: <Cpu className="w-4 h-4 text-blue-400" />,
};

export const SkillsView: React.FC<SkillsViewProps> = ({
  completedSkillIds,
  onToggleSkill,
  onRunPrompt,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');

  const totalSkillsCount = AI_SKILL_TRACKS.reduce((sum, t) => sum + t.skills.length, 0);
  const completedCount = completedSkillIds.filter((id) =>
    AI_SKILL_TRACKS.some((t) => t.skills.some((s) => s.id === id))
  ).length;

  const q = search.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    if (filter !== 'all' && filter !== 'categories') return [];
    if (!q) return AI_CATEGORIES;
    return AI_CATEGORIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.hindiSummary.toLowerCase().includes(q) ||
        c.examples.toLowerCase().includes(q)
    );
  }, [filter, q]);

  const filteredTracks = useMemo(() => {
    if (filter === 'categories') return [];
    const base = filter === 'all' ? AI_SKILL_TRACKS : AI_SKILL_TRACKS.filter((t) => t.id === filter);
    return base
      .map((t) => ({
        ...t,
        skills: q
          ? t.skills.filter(
              (s) =>
                s.name.toLowerCase().includes(q) ||
                s.description.toLowerCase().includes(q)
            )
          : t.skills,
      }))
      .filter((t) => t.skills.length > 0);
  }, [filter, q]);

  const filterButtons: Array<{ id: FilterMode; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'categories', label: 'AI Categories (9)' },
    { id: 'non-tech', label: 'Non-Tech' },
    { id: 'tech', label: 'Tech' },
    { id: 'business', label: 'Business' },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white font-display tracking-tight">
            AI Knowledge &amp; Skills Library
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            Every core AI discipline and skill track built into Uma. Track your checklist progress or launch any topic directly in the assistant.
          </p>
        </div>
        <div className="text-sm text-slate-300 tabular-nums whitespace-nowrap">
          Checklist: <span className="font-semibold text-white">{completedCount}</span> / {totalSkillsCount} mastered
        </div>
      </div>

      {/* Filter & Search bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 rounded-xl uma-glass overflow-x-auto"
          role="tablist"
          aria-label="Filter AI categories and skill tracks"
        >
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              role="tab"
              aria-selected={filter === btn.id}
              onClick={() => setFilter(btn.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all min-h-[36px] cursor-pointer ${
                filter === btn.id
                  ? 'uma-accent-btn font-semibold'
                  : 'text-purple-100/80 hover:text-white hover:bg-white/8'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <label htmlFor="skills-search" className="sr-only">
            Search AI categories and skills
          </label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="skills-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Edge AI, RAG, PyTorch..."
            className="w-full pl-9 pr-3 py-2 rounded-xl uma-input text-sm text-white placeholder:text-purple-200/45 focus:outline-none focus:ring-2 focus:ring-purple-400 min-h-[40px]"
          />
        </div>
      </div>

      {/* 9 AI Categories */}
      {filteredCategories.length > 0 && (
        <section aria-labelledby="ai-categories-heading" className="space-y-4">
          <h2 id="ai-categories-heading" className="text-lg font-semibold text-white font-display">
            Core AI Categories
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCategories.map((cat) => (
              <article
                key={cat.id}
                className="flex flex-col justify-between rounded-2xl uma-glass p-5 hover:border-white/25 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                    <span className="font-mono">{cat.index}</span>
                    {ICON_MAP[cat.iconName]}
                  </div>
                  <h3 className="text-base font-semibold text-white font-display">{cat.name}</h3>
                  <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">{cat.hindiSummary}</p>
                  <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                    Examples: <span className="text-slate-300">{cat.examples}</span>
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{cat.umaUsage}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onRunPrompt(cat.promptTemplate)}
                  className="mt-4 pt-3 border-t border-white/8 inline-flex items-center justify-between text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                >
                  <span>Try {cat.name} with Uma</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 3 Skill Tracks */}
      {filteredTracks.length > 0 && (
        <section aria-labelledby="ai-skills-heading" className="space-y-6">
          <h2 id="ai-skills-heading" className="text-lg font-semibold text-white font-display">
            Skill Tracks (Non-Tech, Tech &amp; Business)
          </h2>

          <div className="space-y-6">
            {filteredTracks.map((track) => (
              <div
                key={track.id}
                className="rounded-2xl uma-glass p-5"
              >
                <div className="pb-3 border-b border-white/8">
                  <h3 className="text-base font-semibold text-white font-display">{track.title}</h3>
                  <p className="mt-0.5 text-sm text-slate-400">{track.subtitle}</p>
                </div>

                <div className="divide-y divide-white/8">
                  {track.skills.map((skill) => {
                    const checked = completedSkillIds.includes(skill.id);
                    return (
                      <div
                        key={skill.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => onToggleSkill(skill.id)}
                            aria-label={`Mark ${skill.name} as ${checked ? 'incomplete' : 'completed'}`}
                            className="mt-0.5 text-slate-400 hover:text-blue-400 transition-colors shrink-0 cursor-pointer"
                          >
                            {checked ? (
                              <CheckSquare className="w-5 h-5 text-emerald-400" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                checked ? 'text-slate-400 line-through' : 'text-slate-100'
                              }`}
                            >
                              {skill.name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
                              {skill.description}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRunPrompt(skill.practicePrompt)}
                          className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/10 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Practice Prompt
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {filteredCategories.length === 0 && filteredTracks.length === 0 && (
        <div className="rounded-2xl uma-glass py-12 text-center">
          <p className="text-sm text-slate-300">No AI categories or skills matched “{search}”.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className="mt-3 text-xs text-blue-400 hover:text-blue-300 underline underline-offset-2 cursor-pointer"
          >
            Reset search and filters
          </button>
        </div>
      )}
    </div>
  );
};
