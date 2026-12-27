import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ChatMessage, QuickActionLink } from '../types';
import { MarkdownBlock } from './MarkdownBlock';

interface AssistantChatPanelProps {
  bossName: string;
  messages: ChatMessage[];
  loading: boolean;
  onSendMessage: (
    text: string,
    attachment?: { base64: string; mimeType: string; previewUrl: string }
  ) => void;
  onClearChat: () => void;
  onSpeakMessage: (text: string) => void;
}

const QUICK_STARTERS = [
  'Dance karo Uma',
  'Open WhatsApp send msg hello to brother',
  'Make a call to my brother',
  '18% of 45000 calculate karo',
];

function renderActionIcon(kind: QuickActionLink['kind']) {
  switch (kind) {
    case 'whatsapp':
      return <MessageCircle className="w-4 h-4 shrink-0" />;
    case 'call':
      return <Phone className="w-4 h-4 shrink-0" />;
    case 'sms':
      return <MessageSquare className="w-4 h-4 shrink-0" />;
    case 'email':
      return <Mail className="w-4 h-4 shrink-0" />;
    default:
      return <ExternalLink className="w-4 h-4 shrink-0" />;
  }
}

function actionButtonClass(kind: QuickActionLink['kind']): string {
  switch (kind) {
    case 'whatsapp':
      return 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/30';
    case 'call':
      return 'bg-blue-600 hover:bg-blue-500 text-white border-blue-400/30';
    case 'sms':
      return 'bg-violet-600 hover:bg-violet-500 text-white border-violet-400/30';
    default:
      return 'bg-white/12 hover:bg-white/20 text-white border-white/20';
  }
}

export const AssistantChatPanel: React.FC<AssistantChatPanelProps> = ({
  bossName,
  messages,
  loading,
  onSendMessage,
  onClearChat,
  onSpeakMessage,
}) => {
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    name: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachError, setAttachError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setAttachError('Use a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAttachError('Image must be under 5 MB.');
      return;
    }
    setAttachError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.split(',')[1] || '';
      if (base64) {
        setAttachment({
          base64,
          mimeType: file.type,
          previewUrl: dataUrl,
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed && !attachment) return;
    onSendMessage(
      trimmed,
      attachment
        ? {
            base64: attachment.base64,
            mimeType: attachment.mimeType,
            previewUrl: attachment.previewUrl,
          }
        : undefined
    );
    setInput('');
    setAttachment(null);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      aria-label="Conversation with Uma"
      className="flex flex-col h-full min-h-[540px] lg:min-h-[640px] rounded-2xl uma-glass overflow-hidden"
    >
      {/* Panel header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
        <div>
          <h2 className="text-sm font-semibold text-white font-display">
            Hey {bossName} — Uma Command Space
          </h2>
          <p className="text-xs text-purple-100/65">
            Offline math, timers, tasks, memories, saree looks, coding &amp; research
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            aria-label="Clear conversation history"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-purple-100/70 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      {/* Scrollable messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 max-h-[520px]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center py-6 space-y-5">
            <div>
              <h3 className="text-xl font-semibold text-white font-display">
                Hey {bossName}! Main Uma hoon — batao aaj kya karna hai?
              </h3>
              <p className="mt-1.5 text-sm text-purple-100/75 max-w-xl leading-relaxed">
                Apne boss ka har kaam ready rakhne ke liye main offline math, timers, tasks aur preferences yaad rakh sakti hoon — aur online coding, research ya image analysis bhi turant kar doongi.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_STARTERS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="text-left px-3.5 py-3 rounded-xl uma-input hover:border-white/30 text-sm text-purple-50 hover:text-white transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div className="text-[11px] text-purple-100/55 mb-1 flex items-center gap-2 tabular-nums">
                <span>{msg.role === 'user' ? bossName : 'Uma'}</span>
                <span aria-hidden="true">·</span>
                <span>{msg.timestamp}</span>
                {msg.commandExecuted && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={{ color: 'var(--uma-accent)' }}>{msg.commandExecuted}</span>
                  </>
                )}
                {!msg.commandExecuted && msg.providerUsed && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-purple-200/60">
                      {msg.providerUsed}
                      {msg.modelUsed ? ` (${msg.modelUsed.split('/').pop()})` : ''}
                    </span>
                  </>
                )}
              </div>

              <div
                className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'uma-accent-btn font-medium'
                    : msg.error
                    ? 'bg-rose-500/15 border border-rose-400/35 text-rose-100'
                    : 'bg-[#120e21]/85 border border-white/10 text-slate-100'
                }`}
              >
                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Uploaded image for Computer Vision analysis"
                    className="mb-2.5 rounded-lg max-h-48 object-contain border border-white/10"
                  />
                )}
                {msg.role === 'user' ? (
                  <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <MarkdownBlock content={msg.text} />
                )}
              </div>

              {msg.actions && msg.actions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {msg.actions.map((action, idx) => {
                    const isHttp = /^https?:\/\//i.test(action.href);
                    return (
                      <a
                        key={`${msg.id}_act_${idx}`}
                        href={action.href}
                        target={isHttp ? '_blank' : undefined}
                        rel={isHttp ? 'noopener noreferrer' : undefined}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors min-h-[40px] ${actionButtonClass(
                          action.kind
                        )}`}
                      >
                        {renderActionIcon(action.kind)}
                        <span>{action.label}</span>
                      </a>
                    );
                  })}
                </div>
              )}

              {msg.role === 'assistant' && !msg.error && (
                <div className="mt-1.5 flex items-center gap-3 text-xs text-purple-100/60">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.text)}
                    className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === msg.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpeakMessage(msg.text)}
                    className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Speak
                  </button>
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-purple-100/80 py-1">
            <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--uma-accent)' }} />
            Uma is thinking for {bossName}...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-white/10 p-3.5 sm:p-4 bg-[#100c1e]/85 space-y-2.5"
      >
        {attachError && <p className="text-xs text-rose-300">{attachError}</p>}

        {attachment && (
          <div className="flex items-center gap-2.5 p-2 rounded-xl uma-input w-fit">
            <img
              src={attachment.previewUrl}
              alt="Selected attachment preview"
              className="w-10 h-10 rounded-lg object-cover"
            />
            <span className="text-xs text-purple-50 max-w-[180px] truncate">
              {attachment.name}
            </span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label="Remove attached image"
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Attach image for Computer Vision analysis"
            title="Attach photo / screenshot"
            className="inline-flex items-center justify-center p-2.5 rounded-xl uma-input text-purple-100/85 hover:text-white hover:border-white/30 transition-colors min-h-[44px] min-w-[44px] shrink-0 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <label htmlFor="uma-chat-input" className="sr-only">
            Message or command for Uma
          </label>
          <input
            id="uma-chat-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Bolo ${bossName}... ('dance karo', 'WhatsApp brother hi', 'call my brother')`}
            className="flex-1 rounded-xl uma-input px-4 py-2.5 text-sm text-white placeholder:text-purple-200/45 focus:outline-none focus:ring-2 focus:ring-purple-400 min-h-[44px]"
          />

          <button
            type="submit"
            disabled={loading || (!input.trim() && !attachment)}
            aria-label="Send message to Uma"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl uma-accent-btn disabled:opacity-45 text-sm font-semibold transition-all whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </section>
  );
};
