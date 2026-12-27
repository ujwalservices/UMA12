import type { OutfitId } from '../types';
import { pickOutfitForContext, extractMemoryFact, runOfflineMath } from './offlineAgent';

export type AppTab = 'assistant' | 'apps' | 'research' | 'skills' | 'architecture' | 'tax';

export type DeviceCommandType =
  | 'navigate'
  | 'open_hub'
  | 'web_surf'
  | 'research'
  | 'tax_estimate'
  | 'add_task'
  | 'complete_task'
  | 'list_tasks'
  | 'change_outfit'
  | 'wallpaper_mode'
  | 'dance'
  | 'wave'
  | 'stop_motion'
  | 'learn_memory'
  | 'recall_memory'
  | 'offline_math'
  | 'offline_time'
  | 'start_timer'
  | 'toggle_voice'
  | 'battery_status'
  | 'share_app'
  | 'install_guide'
  | 'whatsapp'
  | 'sms'
  | 'call_contact'
  | 'open_app'
  | 'flashlight'
  | 'dial'
  | 'email'
  | 'none';

export interface ParsedDeviceCommand {
  type: DeviceCommandType;
  targetTab?: AppTab;
  payload?: string;
  target?: string;
  outfitId?: OutfitId;
  amount?: number;
  label: string;
}

/**
 * Parses natural English (SVO) and Hindi/Hinglish (SOV) voice/text commands into
 * immediate, offline-capable in-app actions for Uma.
 */
export function parseDeviceCommand(rawInput: string, currentOutfit: OutfitId = 'royal'): ParsedDeviceCommand {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  // 1. Live wallpaper / full-screen mode
  if (/(wallpaper mode|live wallpaper|full\s*screen\s*(uma|mode)|hide ui|ui chupao|float\s*(on\s*)?(screen|display))/i.test(lower)) {
    return { type: 'wallpaper_mode', payload: 'on', label: 'Switched to Full-Screen Wallpaper Mode' };
  }
  if (/(show ui|exit wallpaper|wallpaper band|normal mode)/i.test(lower)) {
    return { type: 'wallpaper_mode', payload: 'off', label: 'Returned to Workspace Mode' };
  }

  // 1b. Live motion body language (dance / wave / stop)
  if (/(stop danc|dance band|ruk jao|stop moving|idle pose)/i.test(lower)) {
    return { type: 'stop_motion', label: 'Returned to gentle floating pose' };
  }
  if (/(dance|nacho|naacho|groov|party move)/i.test(lower)) {
    return { type: 'dance', label: 'Uma is dancing live!' };
  }
  if (/(wave karo|say hi|hath hilao|wave hand|wave to me)/i.test(lower)) {
    return { type: 'wave', label: 'Uma waved hello' };
  }

  // 2. Self-learning memory (explicit + preference statements)
  const memFact = extractMemoryFact(text);
  if (memFact) {
    return { type: 'learn_memory', payload: memFact, label: `Saved to Uma's memory` };
  }
  if (/(kya yaad hai|what do you remember|mere baare me kya pata|show memory|memory dikhao)/i.test(lower)) {
    return { type: 'recall_memory', label: 'Showing saved memories' };
  }

  // 3. Outfit personalization (explicitly looks for outfit/saree/frock/look/pehno cues)
  if (/(saree|sari|frock|outfit|look|pehno|pehen|kapde|dress|apni pasand|khud choose|surprise me)/i.test(lower)) {
    const picked = pickOutfitForContext(text, currentOutfit);
    if (picked) {
      return {
        type: 'change_outfit',
        outfitId: picked,
        label: `Changed outfit look to ${picked}`,
      };
    }
  }

  // 4. Task completion (before generic navigation!)
  const donePrefix = text.match(/^(?:complete task|mark done|finish task|task complete karo|kaam complete karo|task done)[:\s]+(.+)$/i);
  if (donePrefix && donePrefix[1].trim().length > 1) {
    return { type: 'complete_task', payload: donePrefix[1].trim(), label: `Completing task: ${donePrefix[1].trim()}` };
  }
  const doneSuffix = text.match(/^(.+?)\s+(?:wala kaam ho gaya|task ho gaya|complete ho gaya|done ho gaya|mark done|ho gaya)$/i);
  if (doneSuffix && doneSuffix[1].trim().length > 1) {
    return { type: 'complete_task', payload: doneSuffix[1].trim(), label: `Completing task: ${doneSuffix[1].trim()}` };
  }

  // 5. Task listing
  if (/(pending tasks|list tasks|mere tasks|aaj ka kaam|show tasks|tasks dikhao)/i.test(lower)) {
    return { type: 'list_tasks', label: 'Listing tasks' };
  }

  // 6. Task creation
  const taskMatch = text.match(/^(?:add task|create task|remind me to|task add karo|kaam add karo|task likho)[:\s]+(.+)$/i);
  if (taskMatch && taskMatch[1].trim().length > 2) {
    return { type: 'add_task', payload: taskMatch[1].trim(), label: `Added task: ${taskMatch[1].trim()}` };
  }

  // 7. Offline timer ("timer lagao 5 min", "set timer 30 sec")
  const timerMatch = lower.match(/(?:timer|alarm).{0,15}?(\d+)\s*(sec|second|seconds|min|minute|minutes|hr|hour|hours)/i);
  if (timerMatch) {
    const num = Number(timerMatch[1]);
    const unit = timerMatch[2];
    const seconds = /hr|hour/.test(unit) ? num * 3600 : /min/.test(unit) ? num * 60 : num;
    if (seconds > 0 && seconds <= 86400) {
      return {
        type: 'start_timer',
        amount: seconds,
        payload: `${num} ${unit}`,
        label: `Started ${num} ${unit} timer`,
      };
    }
  }

  // 8. Offline time & date
  if (/(time kya hua|what time is it|abhi time|current time|aaj ki date|today'?s date|aaj kaun sa din)/i.test(lower)) {
    return { type: 'offline_time', label: 'Checked local clock & date' };
  }

  // 9. Navigation commands (English SVO + Hindi/Hinglish SOV)
  const hasNavVerb = /(open|show|go to|switch to|kholo|chalao|dikhao|jao)/i.test(lower);
  if (/(google drive|google sheets|google docs|google slides|google forms|google tasks|google workspace|google apps)/i.test(lower)) {
    return { type: 'open_hub', targetTab: 'apps', target: 'google', label: 'Opened Google Workspace Hub' };
  }
  if (/(microsoft|excel|onedrive|outlook|word doc|to do|m365|office 365)/i.test(lower)) {
    return { type: 'open_hub', targetTab: 'apps', target: 'microsoft', label: 'Opened Microsoft 365 Hub' };
  }
  if (/^(?:browse|surf|internet explore|web surf|open url)[:\s]+(.+)$/i.test(text)) {
    const m = text.match(/^(?:browse|surf|internet explore|web surf|open url)[:\s]+(.+)$/i);
    if (m && m[1].trim().length > 2) {
      return {
        type: 'web_surf',
        targetTab: 'apps',
        target: 'browser',
        payload: m[1].trim(),
        label: `Surfing web: ${m[1].trim()}`,
      };
    }
  }
  if (hasNavVerb && /(web browser|browser|internet explorer|connected apps|apps hub)/i.test(lower)) {
    return {
      type: 'open_hub',
      targetTab: 'apps',
      target: /browser|internet/i.test(lower) ? 'browser' : 'google',
      label: 'Opened Apps & Web Browser Hub',
    };
  }
  if ((hasNavVerb && /(research|khoj)/i.test(lower)) || /^(research|khoj)\s*(tab)?$/i.test(lower)) {
    return { type: 'navigate', targetTab: 'research', label: 'Opened Research tab' };
  }
  if (hasNavVerb && /(skill|knowledge|category|categories|seekh)/i.test(lower)) {
    return { type: 'navigate', targetTab: 'skills', label: 'Opened AI Skills & Categories' };
  }
  if (hasNavVerb && /(architecture|blueprint|apk|system design|tech stack)/i.test(lower)) {
    return { type: 'navigate', targetTab: 'architecture', label: 'Opened Architecture & APK Guide' };
  }
  if (hasNavVerb && /(tax|gst|report|reports|hisaab)/i.test(lower)) {
    return { type: 'navigate', targetTab: 'tax', label: 'Opened Tax & Reports workspace' };
  }
  if (hasNavVerb && /(assistant|chat|home|avatar|uma home)/i.test(lower)) {
    return { type: 'navigate', targetTab: 'assistant', label: 'Returned to Assistant view' };
  }

  // 10. Install / APK command
  if (/(install|download|apk).*(app|uma|android)?/i.test(lower) && lower.length < 48) {
    return { type: 'install_guide', label: 'Opened Android PWA & APK install guide' };
  }

  // 11. Battery check
  if ((/(battery|charging|charge)/i.test(lower) && /(status|kitni|check|level|batao)/i.test(lower)) || lower === 'battery') {
    return { type: 'battery_status', label: 'Checking device battery status' };
  }

  // 12. Share app
  if (/^(share|share app|uma share)/i.test(lower)) {
    return { type: 'share_app', label: 'Opening device share sheet' };
  }

  // 13. Toggle speech reply (English SVO + Hindi/Hinglish SOV)
  const hasVoiceNoun = /(voice|awaaz|bolna|sound|speech)/i.test(lower);
  if (hasVoiceNoun && /(mute|silent|chup|band|off|stop)/i.test(lower)) {
    return { type: 'toggle_voice', payload: 'off', label: 'Voice output muted' };
  }
  if (hasVoiceNoun && /(unmute|on|chalu|start|enable)/i.test(lower)) {
    return { type: 'toggle_voice', payload: 'on', label: 'Voice output enabled' };
  }

  // 13b. Hardware flashlight / torch (executes natively in Option 03 Capacitor APK)
  if (/(flashlight|torch|light)/i.test(lower) && /(on|chalu|jalao|start|enable)/i.test(lower)) {
    return { type: 'flashlight', payload: 'on', label: 'Turning flashlight on' };
  }
  if (/(flashlight|torch|light)/i.test(lower) && /(off|band|bujhao|stop|disable)/i.test(lower)) {
    return { type: 'flashlight', payload: 'off', label: 'Turning flashlight off' };
  }

  // 14. WhatsApp, SMS, Phone Calls & App Launchers (safe deep links)
  if (/whatsapp/i.test(lower)) {
    // "open whatsapp and send msg hello to brother"
    const waTo = text.match(/send\s+(?:a\s+)?(?:msg|message)\s+(.+?)\s+to\s+([a-zA-Z0-9\s+]+?)(?:$|[.!?])/i);
    if (waTo) {
      return {
        type: 'whatsapp',
        target: waTo[2].trim(),
        payload: waTo[1].trim(),
        label: `WhatsApp message to ${waTo[2].trim()}`,
      };
    }
    // "whatsapp brother hello how are you" / "whatsapp 9876543210 hi"
    const waDirect = text.match(/whatsapp\s+(?:to\s+|par\s+|pe\s+)?([+]?\d{7,15}|my\s+\w+|brother|bhai|sister|didi|mom|mummy|maa|dad|papa|friend|dost|boss)(?:\s+(?:ko|saying|msg|message|:))?\s*(.*)$/i);
    if (waDirect) {
      return {
        type: 'whatsapp',
        target: waDirect[1].trim(),
        payload: (waDirect[2] || '').replace(/^(?:bhejo|send)\s*/i, '').trim(),
        label: `Prepared WhatsApp action for ${waDirect[1].trim()}`,
      };
    }
    // Plain "open WhatsApp"
    const plainMsg = text.match(/whatsapp.{0,12}(?:msg|message|send)\s+(.+)$/i);
    return {
      type: 'whatsapp',
      payload: plainMsg ? plainMsg[1].trim() : '',
      label: 'Opened WhatsApp launcher',
    };
  }

  // SMS intent: "sms brother I am coming"
  const smsMatch = text.match(/^(?:sms|text)\s+([+]?\d{7,15}|my\s+\w+|brother|bhai|sister|didi|mom|mummy|maa|dad|papa|friend|dost)\s*(.*)$/i);
  if (smsMatch) {
    return {
      type: 'sms',
      target: smsMatch[1].trim(),
      payload: (smsMatch[2] || '').trim(),
      label: `Prepared SMS to ${smsMatch[1].trim()}`,
    };
  }

  // Numeric phone dial
  const phoneMatch = text.match(/(?:call|dial|phone|lagao)\s+([+]?[\d\s-]{7,15})/i);
  if (phoneMatch) {
    const cleaned = phoneMatch[1].replace(/[^\d+]/g, '');
    if (cleaned.length >= 7) {
      return { type: 'dial', payload: cleaned, label: `Prepared call link for ${cleaned}` };
    }
  }

  // Contact name/relation call: Hinglish SOV first ("bhai ko call lagao"), then English SVO ("make a call to my brother", "call mom")
  const callHi = text.match(/^(.+?)\s+(?:ko\s+)?(?:call|phone)\s+(?:lagao|karo|mila)$/i);
  if (callHi && callHi[1].trim().length >= 2) {
    return {
      type: 'call_contact',
      target: callHi[1].trim(),
      label: `Calling ${callHi[1].trim()}`,
    };
  }
  const callEn = text.match(/(?:make\s+a\s+call\s+to|call|dial|phone)\s+(?:my\s+)?([a-zA-Z][a-zA-Z\s]{1,28})$/i);
  if (callEn && !/^(me|you|back|later|it|this|lagao|karo|mila)$/i.test(callEn[1].trim())) {
    return {
      type: 'call_contact',
      target: callEn[1].trim(),
      label: `Calling ${callEn[1].trim()}`,
    };
  }

  const emailMatch = text.match(/(?:email|mail)\s+([\w.+-]+@[\w.-]+\.\w+)/i);
  if (emailMatch) {
    return { type: 'email', payload: emailMatch[1], label: `Prepared email link for ${emailMatch[1]}` };
  }

  // App launchers (YouTube, Maps, Instagram, Gmail, Calendar, Google search)
  const ytPlay = text.match(/(?:play|search)\s+(.+?)\s+(?:on|in)\s+youtube/i);
  if (ytPlay) {
    return { type: 'open_app', target: 'youtube', payload: ytPlay[1].trim(), label: `Opening YouTube: ${ytPlay[1].trim()}` };
  }
  if (hasNavVerb && /(youtube|maps|google maps|instagram|gmail|calendar|spotify)/i.test(lower)) {
    const appMatch = lower.match(/(youtube|google maps|maps|instagram|gmail|calendar|spotify)/i);
    if (appMatch) {
      return { type: 'open_app', target: appMatch[1].toLowerCase(), label: `Opening ${appMatch[1]}` };
    }
  }

  // 15. Tax shortcut
  const lakhMatch = lower.match(/(?:tax|income tax).{0,20}?(\d+(?:\.\d+)?)\s*(?:lakh|lac|l\b)/i);
  if (lakhMatch) {
    const amount = Math.round(parseFloat(lakhMatch[1]) * 100_000);
    if (amount > 0) {
      return {
        type: 'tax_estimate',
        targetTab: 'tax',
        amount,
        label: `Calculating tax on ₹${(amount / 100_000).toFixed(2)} Lakh`,
      };
    }
  }

  // 16. Direct research trigger
  const researchMatch = text.match(/^(?:research|deep research|khoj karo)[:\s]+(.+)$/i);
  if (researchMatch && researchMatch[1].trim().length > 3) {
    return {
      type: 'research',
      targetTab: 'research',
      payload: researchMatch[1].trim(),
      label: `Launching web research: ${researchMatch[1].trim()}`,
    };
  }

  // 17. Offline arithmetic & percentage math
  const math = runOfflineMath(text);
  if (math) {
    return {
      type: 'offline_math',
      amount: math.result,
      payload: math.expression,
      label: `Calculated offline: ${math.expression} = ${math.result}`,
    };
  }

  return { type: 'none', label: '' };
}
