import { useEffect, useRef, useState } from 'react';
import { Send, Smile } from 'lucide-react';
import type { RoomChatMessage } from '../../types/game';
import { AvatarView } from '../ui/AvatarView';

interface ChatPanelProps {
  messages: RoomChatMessage[];
  onSendMessage: (text: string) => void;
  onSendReaction: (emoji: string) => void;
}

const QUICK_EMOJIS = ['🔥', '😂', '🎉', '👏', '😎', '😭', '🙏', '💯'];

const QUICK_PHRASES = [
  'Good luck!',
  'Nice move!',
  'Too close!',
  'Watch this!',
  'GG!',
];

function formatClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function ChatPanel({ messages, onSendMessage, onSendReaction }: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [showPicker, setShowPicker] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim().slice(0, 160);
    if (!cleaned) return;
    onSendMessage(cleaned);
    setDraft('');
  };

  return (
    <div className="flex h-full min-h-[380px] flex-col gap-3">
      {/* Quick-Reaction Emoji Bar */}
      <div className="flex flex-col gap-1.5 rounded-xl bg-white/[0.04] p-2.5 ring-1 ring-white/10">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
          <span>Quick Reactions</span>
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
          >
            <Smile className="h-3.5 w-3.5" />
            <span>{showPicker ? 'Hide' : 'Show'}</span>
          </button>
        </div>

        {showPicker && (
          <>
            <div className="grid grid-cols-8 gap-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSendReaction(emoji)}
                  className="flex h-8 items-center justify-center rounded-lg bg-black/30 text-base transition hover:scale-115 hover:bg-white/15 active:scale-95"
                  aria-label={`React with ${emoji}`}
                  title={`Send ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => onSendMessage(phrase)}
                  className="rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-slate-200 transition hover:bg-violet-500/30 hover:text-white whitespace-nowrap"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto rounded-xl bg-black/25 p-3 ring-1 ring-white/5 flex flex-col gap-2.5 max-h-[300px] lg:max-h-none">
        {messages.length === 0 ? (
          <div className="my-auto text-center text-xs text-slate-500">
            Drop a taunt, cheer, or reaction to kick off the table chat.
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.kind === 'system') {
              return (
                <div key={msg.id} className="text-center text-[10px] font-medium text-slate-400">
                  {msg.text}
                </div>
              );
            }
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${msg.isHuman ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <AvatarView avatarId={msg.avatarId} name={msg.senderName} size="xs" />
                <div
                  className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs leading-snug ${
                    msg.kind === 'emoji'
                      ? 'bg-transparent text-3xl px-1 py-0'
                      : msg.isHuman
                      ? 'bg-amber-500 text-slate-950 font-medium rounded-br-sm'
                      : 'bg-white/10 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {msg.kind !== 'emoji' && (
                    <div
                      className={`mb-0.5 flex items-center gap-1.5 text-[10px] ${
                        msg.isHuman ? 'text-slate-900/70' : 'text-slate-400'
                      }`}
                    >
                      <span className="font-semibold">{msg.isHuman ? 'You' : msg.senderName}</span>
                      <span className="font-mono">{formatClock(msg.timestamp)}</span>
                    </div>
                  )}
                  <span className="break-words">{msg.text}</span>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          maxLength={160}
          placeholder="Say something to the table..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="flex-1 rounded-xl bg-slate-950/90 px-3 py-2.5 text-xs text-white placeholder-slate-500 ring-1 ring-white/15 focus:outline-none focus:ring-amber-400"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 transition hover:bg-amber-400 disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed"
          aria-label="Send chat message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
