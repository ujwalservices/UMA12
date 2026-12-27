import type { OutfitId, WorkTask } from '../types';
import { UMA_OUTFITS } from '../data/outfits';

/**
 * Safe recursive-descent arithmetic evaluator (no eval / no Function).
 * Supports +, -, *, /, parentheses, and decimals.
 */
export function evaluateSafeArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/').trim();
  if (!cleaned || !/^[\d\s+\-*/().]+$/.test(cleaned)) return null;

  let pos = 0;
  const skipWs = () => {
    while (pos < cleaned.length && cleaned[pos] === ' ') pos++;
  };

  const parseExpression = (): number => {
    let val = parseTerm();
    while (true) {
      skipWs();
      const ch = cleaned[pos];
      if (ch === '+') {
        pos++;
        val += parseTerm();
      } else if (ch === '-') {
        pos++;
        val -= parseTerm();
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (true) {
      skipWs();
      const ch = cleaned[pos];
      if (ch === '*') {
        pos++;
        val *= parseFactor();
      } else if (ch === '/') {
        pos++;
        const rhs = parseFactor();
        if (rhs === 0) return NaN;
        val /= rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parseFactor = (): number => {
    skipWs();
    if (cleaned[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (cleaned[pos] === '(') {
      pos++;
      const val = parseExpression();
      skipWs();
      if (cleaned[pos] !== ')') return NaN;
      pos++;
      return val;
    }
    const start = pos;
    while (pos < cleaned.length && /[\d.]/.test(cleaned[pos])) pos++;
    if (start === pos) return NaN;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : NaN;
  };

  const result = parseExpression();
  skipWs();
  if (pos !== cleaned.length || !Number.isFinite(result)) return null;
  return Math.round(result * 10000) / 10000;
}

/**
 * Handles offline percentage phrases ("18% of 45000", "45000 ka 18 percent")
 * as well as direct math expressions.
 */
export function runOfflineMath(text: string): { expression: string; result: number } | null {
  const lower = text.toLowerCase();
  const enPct = lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/i);
  if (enPct) {
    const pct = Number(enPct[1]);
    const base = Number(enPct[2]);
    return {
      expression: `${pct}% of ${base}`,
      result: Math.round(((pct / 100) * base) * 10000) / 10000,
    };
  }
  const hiPct = lower.match(/(\d+(?:\.\d+)?)\s*ka\s*(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
  if (hiPct) {
    const base = Number(hiPct[1]);
    const pct = Number(hiPct[2]);
    return {
      expression: `${pct}% of ${base}`,
      result: Math.round(((pct / 100) * base) * 10000) / 10000,
    };
  }

  // Strip common prefixes like "calculate", "calc", "hisab", "solve"
  const stripped = text.replace(/^(?:calculate|calc|hisab(?:\s+lagao)?|solve|kitna hoga)[:\s]+/i, '').replace(/[=?]+$/g, '').trim();
  if (/[+\-*/]/.test(stripped)) {
    const result = evaluateSafeArithmetic(stripped);
    if (result !== null) {
      return { expression: stripped, result };
    }
  }
  return null;
}

/**
 * Finds the best matching incomplete task to complete from natural Hinglish/English text.
 */
export function findTaskMatch(tasks: WorkTask[], query: string): WorkTask | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const openTasks = tasks.filter((t) => !t.completed);
  const pool = openTasks.length > 0 ? openTasks : tasks;

  // Exact or substring match
  const exact = pool.find((t) => t.title.toLowerCase().includes(q));
  if (exact) return exact;

  // Keyword overlap fallback
  const tokens = q.split(/\s+/).filter((w) => w.length >= 2);
  let best: { task: WorkTask; score: number } | null = null;
  for (const task of pool) {
    const title = task.title.toLowerCase();
    const score = tokens.reduce((acc, tok) => acc + (title.includes(tok) ? 1 : 0), 0);
    if (score > 0 && (!best || score > best.score)) {
      best = { task, score };
    }
  }
  return best?.task || null;
}

/**
 * Lets Uma self-personalize her saree outfit based on user intent, mood, or time of day.
 */
export function pickOutfitForContext(text: string, currentId: OutfitId, hour = new Date().getHours()): OutfitId | null {
  const lower = text.toLowerCase();

  for (const outfit of UMA_OUTFITS) {
    if (outfit.keywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
      return outfit.id;
    }
  }

  // Generic "change outfit / kapde badlo / new look" cycles to next outfit
  if (/(change outfit|change look|outfit badlo|saree badlo|kapde badlo|look change|next look|personalize yourself)/i.test(lower)) {
    const idx = UMA_OUTFITS.findIndex((o) => o.id === currentId);
    return UMA_OUTFITS[(idx + 1) % UMA_OUTFITS.length].id;
  }

  // Automatic time-based suggestion if user asks Uma to pick herself
  if (/(apni pasand|khud choose|choose yourself|pick your outfit|surprise me)/i.test(lower)) {
    if (hour >= 9 && hour < 17) return 'emerald';
    if (hour >= 17 && hour < 21) return 'festive';
    return 'pastel';
  }

  return null;
}

/**
 * Extracts a concise self-learned memory fact from natural Hinglish/English sentences.
 */
export function extractMemoryFact(text: string): string | null {
  const trimmed = text.trim();
  const explicit = trimmed.match(/^(?:yaad rakhna|remember(?: that)?|note karlo|save this fact|mera note)[:\s]+(.+)$/i);
  if (explicit && explicit[1].trim().length >= 4) {
    return explicit[1].trim().replace(/[.]+$/, '');
  }

  // Natural preference patterns ("mujhe chai pasand hai", "my favorite color is blue")
  if (/(mujhe\s+.+\s+pasand\s+hai|mera\s+favou?rite\s+.+|my\s+favou?rite\s+.+|i\s+prefer\s+.+|i\s+like\s+.+)/i.test(trimmed) && trimmed.length <= 140) {
    return trimmed.replace(/[.]+$/, '');
  }

  return null;
}
