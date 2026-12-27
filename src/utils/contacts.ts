import type { UmaContact } from '../types';

const RELATION_ALIASES: Record<string, string[]> = {
  brother: ['brother', 'bhai', 'bro', 'bhaiya'],
  sister: ['sister', 'behen', 'didi', 'sis'],
  mom: ['mom', 'mother', 'mummy', 'maa', 'ma'],
  dad: ['dad', 'father', 'papa', 'abbu', 'pitaji'],
  boss: ['boss', 'sir'],
  friend: ['friend', 'dost', 'buddy'],
};

export function sanitizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

/**
 * Formats an Indian/international phone number for wa.me links (digits only, defaults 10-digit numbers to +91).
 */
export function formatWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

/**
 * Resolves natural relation words ("my brother", "bhai", "mom") or names against saved local contacts.
 */
export function resolveContact(contacts: UmaContact[], query: string): UmaContact | null {
  const cleaned = query
    .toLowerCase()
    .replace(/\b(my|mera|meri|mere|ko|to|on|par|call|lagao|bhejo|msg|message)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;

  // 1. Direct name or relation match
  const direct = contacts.find(
    (c) =>
      c.name.toLowerCase() === cleaned ||
      c.relation.toLowerCase() === cleaned ||
      c.name.toLowerCase().includes(cleaned) ||
      cleaned.includes(c.name.toLowerCase()) ||
      cleaned.includes(c.relation.toLowerCase())
  );
  if (direct) return direct;

  // 2. Alias group match (brother <-> bhai, mom <-> mummy, etc.)
  for (const [canonical, aliases] of Object.entries(RELATION_ALIASES)) {
    const queryMatches = aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(cleaned));
    if (!queryMatches) continue;
    const found = contacts.find((c) => {
      const r = `${c.name} ${c.relation}`.toLowerCase();
      return r.includes(canonical) || aliases.some((a) => r.includes(a));
    });
    if (found) return found;
  }

  return null;
}

export function buildWhatsAppUrl(phone?: string, message?: string): string {
  const encodedMsg = message ? encodeURIComponent(message.trim()) : '';
  if (phone && phone.replace(/\D/g, '').length >= 7) {
    const num = formatWhatsAppNumber(phone);
    return encodedMsg ? `https://wa.me/${num}?text=${encodedMsg}` : `https://wa.me/${num}`;
  }
  return encodedMsg ? `https://wa.me/?text=${encodedMsg}` : 'https://web.whatsapp.com/';
}

export function buildCallUrl(phone: string): string {
  return `tel:${sanitizePhone(phone)}`;
}

export function buildSmsUrl(phone: string, message?: string): string {
  const num = sanitizePhone(phone);
  return message ? `sms:${num}?body=${encodeURIComponent(message.trim())}` : `sms:${num}`;
}
