import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { BarChart3, Coins, MessageSquare, Plus, Settings, Trophy } from 'lucide-react';
import {
  BOT_ROSTER,
  type ActiveRoomSession,
  type AdAnalyticsState,
  type FloatingReaction,
  type GameId,
  type RoomChatMessage,
  type RoomMode,
  type StakeTierId,
  type UserProfile,
} from './types/game';
import {
  DEFAULT_PROFILE,
  clearAllSavedData,
  getTodayKey,
  getWeekKey,
  loadProfile,
  saveProfile,
} from './services/storageService';
import { AdService } from './services/adService';
import { soundEngine } from './services/soundService';
import { auth, testConnection } from './services/firebase';
import { syncPlayerLeaderboard } from './services/leaderboardService';
import { AvatarView } from './components/ui/AvatarView';
import { LobbyHub } from './components/lobby/LobbyHub';
import { MudoKingGame } from './components/games/MudoKing/MudoKingGame';
import { OnuGame } from './components/games/Onu/OnuGame';
import { MeriPattiGame } from './components/games/MeriPatti/MeriPattiGame';
import { SocialDock } from './components/social/SocialDock';
import { DailyRewardsModal } from './components/modals/DailyRewardsModal';
import { RoomSetupModal } from './components/modals/RoomSetupModal';
import { ProfileSettingsModal } from './components/modals/ProfileSettingsModal';
import { InterstitialAdModal, RewardedAdModal } from './components/modals/AdModals';
import { AdAnalyticsDrawer } from './components/modals/AdAnalyticsDrawer';
import { LeaderboardModal } from './components/modals/LeaderboardModal';

const GAME_TITLES: Record<GameId, string> = {
  mudo: 'Mudo King',
  onu: 'ONU',
  'meri-patti': 'Meri Patti',
};

const BOT_REPLIES = [
  'Good luck at the table!',
  'Ooh, bold play!',
  'No mercy this round!',
  'I see you! Let’s go!',
  'That was close!',
  'GG, well played!',
  'Bring it on!',
];

const BOT_EMOJIS = ['🔥', '😂', '👏', '😎', '🎉'];

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [adAnalytics, setAdAnalytics] = useState<AdAnalyticsState>(() => AdService.getState());
  const [activeSession, setActiveSession] = useState<ActiveRoomSession | null>(null);
  const [socialOpen, setSocialOpen] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);

  // Room Chat & Floating Emoji Reactions
  const [roomMessages, setRoomMessages] = useState<RoomChatMessage[]>([]);
  const [unreadChat, setUnreadChat] = useState<number>(0);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  // Modals & Drawers
  const [rewardsOpen, setRewardsOpen] = useState<boolean>(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [analyticsOpen, setAnalyticsOpen] = useState<boolean>(false);
  const [rewardedAdOpen, setRewardedAdOpen] = useState<boolean>(false);
  const [interstitialOpen, setInterstitialOpen] = useState<boolean>(false);
  const [setupState, setSetupState] = useState<{ open: boolean; gameId: GameId; mode: RoomMode }>({
    open: false,
    gameId: 'mudo',
    mode: 'instant',
  });
  const [toast, setToast] = useState<string | null>(null);

  const pendingExitRef = useRef<(() => void) | null>(null);
  const bannerRecordedRef = useRef(false);
  const coinsRef = useRef<number>(profile.coins);
  const socialOpenRef = useRef<boolean>(socialOpen);
  const syncTimerRef = useRef<number | null>(null);
  const botChatTimersRef = useRef<number[]>([]);

  useEffect(() => {
    socialOpenRef.current = socialOpen;
  }, [socialOpen]);

  // Startup Firebase connection check + auth state subscription
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    return () => {
      unsub();
      botChatTimersRef.current.forEach((id) => window.clearTimeout(id));
      botChatTimersRef.current = [];
    };
  }, []);

  // Sync SFX setting, coins ref, and persist profile locally
  useEffect(() => {
    coinsRef.current = profile.coins;
    soundEngine.setSfxEnabled(profile.sfxEnabled);
    saveProfile(profile);
  }, [profile]);

  // Debounced auto-sync to Firestore global leaderboard when signed in
  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void syncPlayerLeaderboard(profile).catch(() => {
        // Error already structured & logged in handleFirestoreError
      });
    }, 1500);
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [authUser, profile]);

  // Count lobby banner impression once per lobby visit
  useEffect(() => {
    if (!activeSession && !bannerRecordedRef.current) {
      bannerRecordedRef.current = true;
      setAdAnalytics(AdService.recordBannerImpression());
    }
    if (activeSession) {
      bannerRecordedRef.current = false;
    }
  }, [activeSession]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const spawnFloatingReaction = useCallback((emoji: string, senderName: string) => {
    const id = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const leftPct = 18 + Math.random() * 64;
    setFloatingReactions((prev) => [...prev.slice(-10), { id, emoji, senderName, leftPct }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2500);
  }, []);

  const pushBotReply = useCallback(
    (session: ActiveRoomSession, preferEmoji = false) => {
      const bots = session.participants.filter((p) => !p.isHuman);
      if (bots.length === 0) return;
      const delay = 1100 + Math.random() * 1400;
      const timerId = window.setTimeout(() => {
        const bot = bots[Math.floor(Math.random() * bots.length)];
        const sendEmoji = preferEmoji || Math.random() < 0.38;
        const content = sendEmoji
          ? BOT_EMOJIS[Math.floor(Math.random() * BOT_EMOJIS.length)]
          : BOT_REPLIES[Math.floor(Math.random() * BOT_REPLIES.length)];
        const botMsg: RoomChatMessage = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: bot.id,
          senderName: bot.name,
          avatarId: bot.avatarId,
          isHuman: false,
          text: content,
          kind: sendEmoji ? 'emoji' : 'text',
          timestamp: Date.now(),
        };
        setRoomMessages((prev) => [...prev.slice(-60), botMsg]);
        if (sendEmoji) {
          spawnFloatingReaction(content, bot.name);
        }
        if (!socialOpenRef.current) {
          setUnreadChat((c) => c + 1);
        }
      }, delay);
      botChatTimersRef.current.push(timerId);
    },
    [spawnFloatingReaction]
  );

  const handleSendChatMessage = useCallback(
    (text: string) => {
      if (!activeSession) return;
      const msg: RoomChatMessage = {
        id: `msg-${Date.now()}`,
        senderId: 'human-local',
        senderName: profile.username,
        avatarId: profile.avatarId,
        isHuman: true,
        text,
        kind: 'text',
        timestamp: Date.now(),
      };
      setRoomMessages((prev) => [...prev.slice(-60), msg]);
      soundEngine.sfxClick();
      if (Math.random() < 0.8) {
        pushBotReply(activeSession, false);
      }
    },
    [activeSession, profile.avatarId, profile.username, pushBotReply]
  );

  const handleSendReaction = useCallback(
    (emoji: string) => {
      if (!activeSession) return;
      const msg: RoomChatMessage = {
        id: `msg-${Date.now()}`,
        senderId: 'human-local',
        senderName: profile.username,
        avatarId: profile.avatarId,
        isHuman: true,
        text: emoji,
        kind: 'emoji',
        timestamp: Date.now(),
      };
      setRoomMessages((prev) => [...prev.slice(-60), msg]);
      spawnFloatingReaction(emoji, profile.username);
      soundEngine.sfxTick();
      if (Math.random() < 0.65) {
        pushBotReply(activeSession, true);
      }
    },
    [activeSession, profile.avatarId, profile.username, pushBotReply, spawnFloatingReaction]
  );

  const handleChargeCoins = useCallback(
    (amount: number): boolean => {
      if (coinsRef.current < amount) {
        setRewardedAdOpen(true);
        showToast('Low coin balance — watch a quick ad for +200 coins!');
        return false;
      }
      coinsRef.current -= amount;
      const today = getTodayKey();
      const week = getWeekKey();
      setProfile((prev) => ({
        ...prev,
        coins: Math.max(0, prev.coins - amount),
        dailyCoinsDelta: (prev.dailyKey === today ? prev.dailyCoinsDelta : 0) - amount,
        dailyKey: today,
        weeklyCoinsDelta: (prev.weeklyKey === week ? prev.weeklyCoinsDelta : 0) - amount,
        weeklyKey: week,
      }));
      return true;
    },
    [showToast]
  );

  const handlePayout = useCallback((amount: number) => {
    coinsRef.current += amount;
    const today = getTodayKey();
    const week = getWeekKey();
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + amount,
      dailyCoinsDelta: (prev.dailyKey === today ? prev.dailyCoinsDelta : 0) + amount,
      dailyKey: today,
      weeklyCoinsDelta: (prev.weeklyKey === week ? prev.weeklyCoinsDelta : 0) + amount,
      weeklyKey: week,
    }));
  }, []);

  const handleFinishMatch = useCallback(
    (gameId: GameId, stakeTier: StakeTierId, result: { won: boolean; delta: number; summary: string }) => {
      const today = getTodayKey();
      const week = getWeekKey();
      setProfile((prev) => {
        const record = {
          id: `match-${Date.now()}`,
          gameId,
          gameName: GAME_TITLES[gameId],
          stakeTier,
          won: result.won,
          delta: result.delta,
          summary: result.summary,
          timestamp: Date.now(),
        };
        const prevDailyWins = prev.dailyKey === today ? prev.dailyWins : 0;
        const prevWeeklyWins = prev.weeklyKey === week ? prev.weeklyWins : 0;
        return {
          ...prev,
          coins: Math.max(0, prev.coins),
          totalMatches: prev.totalMatches + 1,
          totalWins: prev.totalWins + (result.won ? 1 : 0),
          mudoWins: prev.mudoWins + (result.won && gameId === 'mudo' ? 1 : 0),
          onuWins: prev.onuWins + (result.won && gameId === 'onu' ? 1 : 0),
          meriPattiWins: prev.meriPattiWins + (result.won && gameId === 'meri-patti' ? 1 : 0),
          dailyWins: prevDailyWins + (result.won ? 1 : 0),
          dailyKey: today,
          weeklyWins: prevWeeklyWins + (result.won ? 1 : 0),
          weeklyKey: week,
          history: [record, ...prev.history].slice(0, 30),
        };
      });

      // Celebrate in room chat & floating emoji burst
      if (result.won) {
        spawnFloatingReaction('🎉', profile.username);
        setRoomMessages((prev) => [
          ...prev.slice(-60),
          {
            id: `sys-${Date.now()}`,
            senderId: 'system',
            senderName: 'Table',
            avatarId: 'amber-ace',
            isHuman: false,
            text: `${profile.username} won the match! 🎉`,
            kind: 'system',
            timestamp: Date.now(),
          },
        ]);
      }

      const check = AdService.shouldShowInterstitialAfterMatch();
      setAdAnalytics(check.state);
    },
    [profile.username, spawnFloatingReaction]
  );

  const exitGameWithAdCheck = useCallback(() => {
    const state = AdService.getState();
    const shouldShow =
      state.matchesSinceInterstitial >= 2 && Date.now() - state.lastInterstitialAt >= 90_000;

    const doExit = () => {
      soundEngine.stopSynthMusic();
      botChatTimersRef.current.forEach((id) => window.clearTimeout(id));
      botChatTimersRef.current = [];
      setSocialOpen(false);
      setActiveSession(null);
      setRoomMessages([]);
      setUnreadChat(0);
      setFloatingReactions([]);
      if (profile.coins === 0) {
        setRewardedAdOpen(true);
      }
    };

    if (shouldShow) {
      pendingExitRef.current = doExit;
      setAdAnalytics(AdService.recordInterstitialShown());
      setInterstitialOpen(true);
    } else {
      doExit();
    }
  }, [profile.coins]);

  const handleLaunchGame = (params: {
    gameId: GameId;
    mode: RoomMode;
    stakeTier: StakeTierId;
    roomCode: string;
  }) => {
    const shuffledBots = [...BOT_ROSTER].sort(() => Math.random() - 0.5).slice(0, 3);
    const participants = [
      { id: 'human-local', name: profile.username, avatarId: profile.avatarId, isHuman: true },
      ...shuffledBots.map((b) => ({ id: b.id, name: b.name, avatarId: b.avatarId, isHuman: false })),
    ];
    setSetupState((s) => ({ ...s, open: false }));
    setRoomMessages([
      {
        id: `sys-join-${Date.now()}`,
        senderId: 'system',
        senderName: 'Table',
        avatarId: 'amber-ace',
        isHuman: false,
        text: `Joined Room ${params.roomCode} · ${GAME_TITLES[params.gameId]}`,
        kind: 'system',
        timestamp: Date.now(),
      },
      {
        id: `bot-hi-${Date.now()}`,
        senderId: shuffledBots[0].id,
        senderName: shuffledBots[0].name,
        avatarId: shuffledBots[0].avatarId,
        isHuman: false,
        text: 'Ready when you are — good luck!',
        kind: 'text',
        timestamp: Date.now(),
      },
    ]);
    setUnreadChat(1);
    setFloatingReactions([]);
    setActiveSession({
      gameId: params.gameId,
      roomCode: params.roomCode,
      mode: params.mode,
      stakeTier: params.stakeTier,
      participants,
    });
    soundEngine.sfxClick();
    setSocialOpen(false);
  };

  const handleClaimRewardedAd = (coins: number) => {
    const today = getTodayKey();
    const week = getWeekKey();
    coinsRef.current += coins;
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + coins,
      dailyCoinsDelta: (prev.dailyKey === today ? prev.dailyCoinsDelta : 0) + coins,
      dailyKey: today,
      weeklyCoinsDelta: (prev.weeklyKey === week ? prev.weeklyCoinsDelta : 0) + coins,
      weeklyKey: week,
    }));
    setAdAnalytics(AdService.recordRewardedComplete(coins));
    setRewardedAdOpen(false);
    soundEngine.sfxWin();
    showToast(`+${coins} coins added to your wallet!`);
  };

  const handleSpinWin = (coins: number, todayKey: string) => {
    const week = getWeekKey();
    coinsRef.current += coins;
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + coins,
      dailyCoinsDelta: (prev.dailyKey === todayKey ? prev.dailyCoinsDelta : 0) + coins,
      dailyKey: todayKey,
      weeklyCoinsDelta: (prev.weeklyKey === week ? prev.weeklyCoinsDelta : 0) + coins,
      weeklyKey: week,
      lastSpinDate: todayKey,
    }));
    showToast(`Daily wheel prize: +${coins} coins!`);
  };

  const handleClaimStreak = (coins: number, nextDay: number, todayKey: string) => {
    const week = getWeekKey();
    coinsRef.current += coins;
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + coins,
      dailyCoinsDelta: (prev.dailyKey === todayKey ? prev.dailyCoinsDelta : 0) + coins,
      dailyKey: todayKey,
      weeklyCoinsDelta: (prev.weeklyKey === week ? prev.weeklyCoinsDelta : 0) + coins,
      weeklyKey: week,
      streakDay: nextDay,
      lastStreakClaimDate: todayKey,
    }));
    showToast(`Daily streak claimed: +${coins} coins!`);
  };

  const handleResetAll = () => {
    clearAllSavedData();
    const fresh = { ...DEFAULT_PROFILE, dailyKey: getTodayKey(), weeklyKey: getWeekKey() };
    coinsRef.current = fresh.coins;
    setProfile(fresh);
    setAdAnalytics(AdService.getState());
    soundEngine.stopSynthMusic();
    setActiveSession(null);
    showToast('Profile and wallet reset to starting balance.');
  };

  return (
    <div className="min-h-screen bg-[#090b12] text-[#f1f5f9] flex flex-col">
      {/* Persistent Top Bar */}
      <header className="sticky top-0 z-30 h-16 border-b border-white/10 bg-[#090b12]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          {/* Zone 1: Brand + Avatar/Username */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                if (activeSession) exitGameWithAdCheck();
              }}
              className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              PlayHub <span className="text-amber-400">Social</span>
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 rounded-full bg-white/[0.06] py-1 pl-1 pr-3 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12] whitespace-nowrap shrink-0"
              title="Edit profile"
            >
              <AvatarView avatarId={profile.avatarId} name={profile.username} size="xs" />
              <span className="max-w-[110px] truncate">{profile.username}</span>
            </button>
          </div>

          {/* Zone 2 & 3: Coin Wallet, + Free Coins, Leaderboard, Admin & Settings */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-2.5 py-1.5 font-mono text-xs sm:text-sm font-bold text-amber-300 tabular-nums whitespace-nowrap shrink-0 ring-1 ring-white/10">
              <Coins className="h-4 w-4 text-amber-400 shrink-0" />
              <span>{profile.coins.toLocaleString()}</span>
            </div>

            <button
              onClick={() => setRewardedAdOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.75} />
              <span className="hidden sm:inline">Free Coins</span>
            </button>

            <button
              onClick={() => setLeaderboardOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-amber-300 transition hover:bg-white/[0.12] shrink-0"
              aria-label="Global Leaderboard"
              title="Global Leaderboard"
            >
              <Trophy className="h-4 w-4" />
            </button>

            <button
              onClick={() => setAnalyticsOpen(true)}
              className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-violet-300 transition hover:bg-white/[0.12] shrink-0"
              aria-label="Ad Revenue Analytics"
              title="Ad Revenue Tracker"
            >
              <BarChart3 className="h-4 w-4" />
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-slate-300 transition hover:bg-white/[0.12] hover:text-white shrink-0"
              aria-label="Profile and Settings"
              title="Profile & Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Active View: Lobby vs Game Room */}
      <div className="relative flex-1">
        {!activeSession ? (
          <LobbyHub
            profile={profile}
            onOpenGameSetup={(gameId, mode) => setSetupState({ open: true, gameId, mode })}
            onOpenDailyRewards={() => setRewardsOpen(true)}
            onOpenRewardedAd={() => setRewardedAdOpen(true)}
            onOpenLeaderboard={() => setLeaderboardOpen(true)}
          />
        ) : (
          <div className={`transition-all duration-200 ${socialOpen ? 'lg:pr-80' : ''}`}>
            {activeSession.gameId === 'mudo' && (
              <MudoKingGame
                session={activeSession}
                onExit={exitGameWithAdCheck}
                onFinishMatch={(res) => handleFinishMatch('mudo', activeSession.stakeTier, res)}
                onOpenSocial={() => {
                  setSocialOpen(true);
                  setUnreadChat(0);
                }}
                onChargeEntry={handleChargeCoins}
                onPayout={handlePayout}
                socialOpen={socialOpen}
              />
            )}
            {activeSession.gameId === 'onu' && (
              <OnuGame
                session={activeSession}
                onExit={exitGameWithAdCheck}
                onFinishMatch={(res) => handleFinishMatch('onu', activeSession.stakeTier, res)}
                onOpenSocial={() => {
                  setSocialOpen(true);
                  setUnreadChat(0);
                }}
                onChargeEntry={handleChargeCoins}
                onPayout={handlePayout}
                socialOpen={socialOpen}
              />
            )}
            {activeSession.gameId === 'meri-patti' && (
              <MeriPattiGame
                session={activeSession}
                playerCoins={profile.coins}
                onExit={exitGameWithAdCheck}
                onFinishMatch={(res) => handleFinishMatch('meri-patti', activeSession.stakeTier, res)}
                onOpenSocial={() => {
                  setSocialOpen(true);
                  setUnreadChat(0);
                }}
                onChargeEntry={handleChargeCoins}
                onPayout={handlePayout}
                onOfferAd={() => setRewardedAdOpen(true)}
                socialOpen={socialOpen}
              />
            )}

            {/* Floating Emoji Reactions Burst Layer */}
            <div className="pointer-events-none fixed inset-x-0 bottom-16 z-40 h-72 overflow-hidden">
              {floatingReactions.map((rx) => (
                <div
                  key={rx.id}
                  className="absolute bottom-0 flex flex-col items-center animate-reaction-float"
                  style={{ left: `${rx.leftPct}%` }}
                >
                  <span className="text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]">{rx.emoji}</span>
                  <span className="rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {rx.senderName}
                  </span>
                </div>
              ))}
            </div>

            <SocialDock
              open={socialOpen}
              onClose={() => setSocialOpen(false)}
              roomCode={activeSession.roomCode}
              participants={activeSession.participants}
              messages={roomMessages}
              unreadChat={unreadChat}
              onClearUnread={() => setUnreadChat(0)}
              onSendMessage={handleSendChatMessage}
              onSendReaction={handleSendReaction}
            />

            {!socialOpen && (
              <button
                onClick={() => {
                  setSocialOpen(true);
                  setUnreadChat(0);
                }}
                className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-xl shadow-violet-950/60 ring-1 ring-violet-300/40 transition hover:bg-violet-500 active:scale-95"
                aria-label="Open Social Dock"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Social &amp; Chat</span>
                {unreadChat > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 font-mono text-[10px] font-extrabold text-slate-950">
                    {unreadChat > 9 ? '9+' : unreadChat}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modals & Drawers */}
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        profile={profile}
        authUser={authUser}
        onToast={showToast}
      />

      <DailyRewardsModal
        open={rewardsOpen}
        onClose={() => setRewardsOpen(false)}
        profile={profile}
        onSpinWin={handleSpinWin}
        onClaimStreak={handleClaimStreak}
      />

      <RoomSetupModal
        open={setupState.open}
        gameId={setupState.gameId}
        initialMode={setupState.mode}
        playerCoins={profile.coins}
        onClose={() => setSetupState((s) => ({ ...s, open: false }))}
        onLaunch={handleLaunchGame}
        onOfferAd={() => {
          setSetupState((s) => ({ ...s, open: false }));
          setRewardedAdOpen(true);
        }}
      />

      <ProfileSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        profile={profile}
        onUpdateProfile={(partial) => {
          setProfile((prev) => ({ ...prev, ...partial }));
          showToast('Profile saved.');
        }}
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onResetAll={handleResetAll}
      />

      <RewardedAdModal
        open={rewardedAdOpen}
        onClaim={handleClaimRewardedAd}
        onClose={() => setRewardedAdOpen(false)}
      />

      <InterstitialAdModal
        open={interstitialOpen}
        onContinue={() => {
          setInterstitialOpen(false);
          const fn = pendingExitRef.current;
          pendingExitRef.current = null;
          fn?.();
        }}
      />

      <AdAnalyticsDrawer
        open={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
        analytics={adAnalytics}
        onUpdateEcpm={(partial) => setAdAnalytics(AdService.updateEcpm(partial))}
        onResetAnalytics={() => setAdAnalytics(AdService.resetAnalytics())}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl ring-1 ring-amber-400/40 animate-float-up whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
