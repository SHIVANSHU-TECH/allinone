import { useEffect, useState } from 'react';
import { MessageSquare, Music2, PhoneCall, X } from 'lucide-react';
import type { RoomChatMessage, RoomParticipant } from '../../types/game';
import { Logo } from '../ui/Logo';
import { CallPanel } from './CallPanel';
import { MusicPlayer } from './MusicPlayer';
import { ChatPanel } from './ChatPanel';

interface SocialDockProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  isOnline?: boolean;
  roomId?: string;
  localUid?: string;
  participants: RoomParticipant[];
  messages: RoomChatMessage[];
  unreadChat: number;
  onClearUnread: () => void;
  onSendMessage: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onInviteOrAddBot?: () => void;
}

export function SocialDock({
  open,
  onClose,
  roomCode,
  isOnline = false,
  roomId,
  localUid,
  participants,
  messages,
  unreadChat,
  onClearUnread,
  onSendMessage,
  onSendReaction,
  onInviteOrAddBot,
}: SocialDockProps) {
  const [tab, setTab] = useState<'chat' | 'call' | 'music'>('chat');

  useEffect(() => {
    if (open && tab === 'chat' && unreadChat > 0) {
      onClearUnread();
    }
  }, [open, tab, unreadChat, onClearUnread]);

  return (
    <>
      {/* Backdrop for mobile drawer */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Collapsible floating panel — kept mounted so audio/video/chat never drop */}
      <aside
        className={`fixed z-50 flex flex-col glass-panel shadow-2xl transition-transform duration-200 ease-out
          inset-x-0 bottom-0 max-h-[82vh] rounded-t-2xl border-t border-[#1E293B]
          lg:inset-x-auto lg:top-16 lg:right-0 lg:bottom-0 lg:max-h-none lg:w-80 lg:rounded-none lg:rounded-l-2xl lg:border-t-0 lg:border-l
          ${open ? 'translate-y-0 lg:translate-x-0' : 'translate-y-full lg:translate-y-0 lg:translate-x-full pointer-events-none'}`}
        aria-label="ChaarYaar Room Social Dock"
      >
        <div className="flex items-center justify-between border-b border-[#1E293B] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Logo variant="iconOnly" size="xs" />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-white leading-tight truncate">
                ChaarYaar <span className="text-[#FBBF24]">Room</span>
              </h2>
              <p className="font-mono text-[11px] text-slate-400 truncate">
                {roomCode} · {participants.length}/4 seats {isOnline ? '· Live' : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B0F1A]/70 border border-[#1E293B] text-slate-300 transition hover:text-white"
            aria-label="Minimize ChaarYaar Room"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Section Tabs: Chat · Call · Music */}
        <div className="grid grid-cols-3 border-b border-[#1E293B]">
          <button
            onClick={() => {
              setTab('chat');
              onClearUnread();
            }}
            className={`relative flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition border-b-2 ${
              tab === 'chat'
                ? 'border-[#FBBF24] text-[#FBBF24] bg-[#FBBF24]/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat</span>
            {unreadChat > 0 && tab !== 'chat' && (
              <span className="ml-0.5 rounded-full bg-[#FBBF24] px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#0B0F1A]">
                {unreadChat > 9 ? '9+' : unreadChat}
              </span>
            )}
          </button>
          <button
            onClick={() => setTab('call')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition border-b-2 ${
              tab === 'call'
                ? 'border-[#14B8A6] text-[#2DD4BF] bg-[#14B8A6]/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>Call</span>
          </button>
          <button
            onClick={() => setTab('music')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition border-b-2 ${
              tab === 'music'
                ? 'border-[#FF5C8D] text-[#FF5C8D] bg-[#FF5C8D]/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Music2 className="h-3.5 w-3.5" />
            <span>Music</span>
          </button>
        </div>

        {/* Keep ChatPanel, CallPanel, and MusicPlayer mounted so state never drops */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className={tab === 'chat' ? 'h-full block' : 'hidden'}>
            <ChatPanel
              messages={messages}
              onSendMessage={onSendMessage}
              onSendReaction={onSendReaction}
            />
          </div>
          <div className={tab === 'call' ? 'block' : 'hidden'}>
            <CallPanel
              roomCode={roomCode}
              participants={participants}
              isOnline={isOnline}
              roomId={roomId}
              localUid={localUid}
              onInviteOrAddBot={onInviteOrAddBot}
            />
          </div>
          <div className={tab === 'music' ? 'block' : 'hidden'}>
            <MusicPlayer
              roomCode={roomCode}
              isOnline={isOnline}
              roomId={roomId}
              localUid={localUid}
            />
          </div>
        </div>
      </aside>
    </>
  );
}
