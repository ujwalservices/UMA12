import type { VoiceLanguage } from '../types';

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

const MALE_VOICE_PATTERN = /\b(male|ravi|prabhat|rishi|hemant|madhur|david|mark|george|daniel|alex|fred|thomas|guy|brian|christopher|ryan)\b/i;
const FEMALE_INDIAN_PATTERN = /(swara|neerja|heera|aditi|lekha|priya|kavya|ananya|isha|kalpana|veena|shruti|nisha|pooja|sangeeta|google हिन्दी|google hindi|hindi.*female|india.*female)/i;
const FEMALE_GENERIC_PATTERN = /\b(female|samantha|aria|zira|jenny|ava|emma|olivia|sonia|natasha|karen|tessa|moira|libby|google uk english female|google us english)\b/i;

/**
 * Ranks available browser SpeechSynthesis voices to pick the most natural
 * young Indian female voice available on Android/Desktop Chrome/Edge/Safari.
 */
export function pickBestIndianFemaleVoice<T extends SpeechVoiceLike>(
  voices: T[],
  language: VoiceLanguage
): T | null {
  if (!voices || voices.length === 0) return null;

  const preferHindi = language !== 'en-IN';

  const scoreVoice = (v: T): number => {
    const name = v.name || '';
    const lang = (v.lang || '').toLowerCase();
    let score = 0;

    // Language match
    if (preferHindi) {
      if (lang.startsWith('hi-in') || lang === 'hi') score += 55;
      else if (lang.startsWith('en-in')) score += 40;
      else if (lang.startsWith('en-')) score += 10;
    } else {
      if (lang.startsWith('en-in')) score += 55;
      else if (lang.startsWith('hi-in') || lang === 'hi') score += 32;
      else if (lang.startsWith('en-')) score += 18;
    }

    // Female / natural Indian cues
    if (FEMALE_INDIAN_PATTERN.test(name)) score += 60;
    else if (FEMALE_GENERIC_PATTERN.test(name)) score += 25;

    // Prefer Microsoft Neural / Natural online voices first, then Google voices for warm realism
    if (/natural|neural/i.test(name)) score += 22;
    else if (/online|google/i.test(name)) score += 15;

    // Strongly penalize clearly male voices
    if (MALE_VOICE_PATTERN.test(name)) score -= 80;

    return score;
  };

  let best = voices[0];
  let bestScore = scoreVoice(best);
  for (let i = 1; i < voices.length; i++) {
    const s = scoreVoice(voices[i]);
    if (s > bestScore) {
      best = voices[i];
      bestScore = s;
    }
  }
  return best;
}

/**
 * Cleans Markdown/code/emojis so Uma never reads raw symbols aloud.
 */
export function cleanTextForSpeech(rawText: string, maxLen = 850): string {
  return rawText
    .replace(/```[\s\S]*?```/g, ' Code block screen par ready hai. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[#*_`~>|[\]{}]/g, ' ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/[•–—]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Converts SpeechRecognition error codes into clear, actionable Hinglish messages.
 */
export function formatMicError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Mic permission blocked hai — browser address bar ke lock icon se Microphone Allow karein.';
    case 'no-speech':
      return 'Koi awaaz sunai nahi di — mic ke paas thoda clearly bolo.';
    case 'audio-capture':
      return 'Device me microphone detect nahi hua.';
    case 'network':
      return 'Voice recognition ko internet chahiye — ya direct type karke command bhejo.';
    case 'aborted':
      return '';
    default:
      return 'Voice mic ruk gaya — dobara tap karke bolo.';
  }
}
