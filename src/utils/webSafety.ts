/**
 * Pure URL safety and readable-text extraction helpers for Uma's Web Browser / Surf feature.
 */

export function isPrivateOrBlockedIp(ip: string): boolean {
  const lower = ip.trim().toLowerCase();
  if (!lower) return true;

  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('::ffff:')) {
    return isPrivateOrBlockedIp(lower.slice(7));
  }

  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

export function validateSafePublicUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a valid web URL.' };
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// web pages are allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    isPrivateOrBlockedIp(host.replace(/^\[|\]$/g, ''))
  ) {
    return { ok: false, error: 'Local, private, or internal network URLs cannot be opened.' };
  }

  return { ok: true, url: parsed };
}

export function sanitizeExternalHref(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface ExtractedWebPage {
  title: string;
  excerpt: string;
  headings: string[];
  links: Array<{ title: string; url: string }>;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCharCode(code) : ' ';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

export function extractReadablePage(html: string, baseUrl: string): ExtractedWebPage {
  const withoutNoise = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const titleMatch = withoutNoise.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 140) : baseUrl;

  const headings: string[] = [];
  const headingRe = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headingRe.exec(withoutNoise)) && headings.length < 10) {
    const h = stripTags(hm[1]).slice(0, 120);
    if (h && !headings.includes(h)) headings.push(h);
  }

  const seenLinks = new Set<string>();
  const links: Array<{ title: string; url: string }> = [];
  const linkRe = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(withoutNoise)) && links.length < 15) {
    const rawHref = lm[1].trim();
    if (!rawHref || rawHref.startsWith('#') || /^(javascript|mailto|tel|data):/i.test(rawHref)) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      if (isPrivateOrBlockedIp(resolved.hostname.replace(/^\[|\]$/g, ''))) continue;
      const finalUrl = resolved.toString();
      if (seenLinks.has(finalUrl)) continue;
      const label = stripTags(lm[2]).slice(0, 80);
      if (label.length < 3) continue;
      seenLinks.add(finalUrl);
      links.push({ title: label, url: finalUrl });
    } catch {
      // skip invalid relative link
    }
  }

  const plainBody = stripTags(withoutNoise);
  const excerpt = plainBody.slice(0, 4500);

  return { title, excerpt, headings, links };
}
