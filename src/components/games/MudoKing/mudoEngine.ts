export type MudoColor = 'red' | 'green' | 'yellow' | 'blue';

export interface Coord {
  r: number;
  c: number;
}

export interface MudoToken {
  id: number; // 0..3
  color: MudoColor;
  /** -1 = in yard base, 0..50 = outer track steps walked, 51..55 = home stretch, 56 = finished home */
  step: number;
}

export interface MudoPlayer {
  color: MudoColor;
  name: string;
  avatarId: string;
  isHuman: boolean;
  tokens: MudoToken[];
  rank: number | null; // 1 = winner, etc.
}

export const COLOR_ORDER: MudoColor[] = ['red', 'green', 'yellow', 'blue'];

export const START_INDEX: Record<MudoColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const COLOR_META: Record<
  MudoColor,
  { label: string; bg: string; soft: string; border: string; text: string; hex: string; darkHex: string }
> = {
  red: {
    label: 'Red',
    bg: 'bg-rose-500',
    soft: 'bg-rose-500/20',
    border: 'border-rose-400',
    text: 'text-rose-300',
    hex: '#f43f5e',
    darkHex: '#881337',
  },
  green: {
    label: 'Green',
    bg: 'bg-emerald-500',
    soft: 'bg-emerald-500/20',
    border: 'border-emerald-400',
    text: 'text-emerald-300',
    hex: '#10b981',
    darkHex: '#064e3b',
  },
  yellow: {
    label: 'Amber',
    bg: 'bg-amber-400',
    soft: 'bg-amber-400/20',
    border: 'border-amber-300',
    text: 'text-amber-200',
    hex: '#fbbf24',
    darkHex: '#78350f',
  },
  blue: {
    label: 'Blue',
    bg: 'bg-sky-500',
    soft: 'bg-sky-500/20',
    border: 'border-sky-400',
    text: 'text-sky-300',
    hex: '#38bdf8',
    darkHex: '#0c4a6e',
  },
};

// 52 outer track squares clockwise starting from Red's start tile (6,1)
export const OUTER_TRACK: Coord[] = [
  // 0..4 (Red arm rightwards)
  { r: 6, c: 1 }, { r: 6, c: 2 }, { r: 6, c: 3 }, { r: 6, c: 4 }, { r: 6, c: 5 },
  // 5..10 (Up along col 6)
  { r: 5, c: 6 }, { r: 4, c: 6 }, { r: 3, c: 6 }, { r: 2, c: 6 }, { r: 1, c: 6 }, { r: 0, c: 6 },
  // 11 (Top middle)
  { r: 0, c: 7 },
  // 12..17 (Down along col 8, Green start = 13)
  { r: 0, c: 8 }, { r: 1, c: 8 }, { r: 2, c: 8 }, { r: 3, c: 8 }, { r: 4, c: 8 }, { r: 5, c: 8 },
  // 18..23 (Right along row 6)
  { r: 6, c: 9 }, { r: 6, c: 10 }, { r: 6, c: 11 }, { r: 6, c: 12 }, { r: 6, c: 13 }, { r: 6, c: 14 },
  // 24 (Right middle)
  { r: 7, c: 14 },
  // 25..30 (Left along row 8, Yellow start = 26)
  { r: 8, c: 14 }, { r: 8, c: 13 }, { r: 8, c: 12 }, { r: 8, c: 11 }, { r: 8, c: 10 }, { r: 8, c: 9 },
  // 31..36 (Down along col 8)
  { r: 9, c: 8 }, { r: 10, c: 8 }, { r: 11, c: 8 }, { r: 12, c: 8 }, { r: 13, c: 8 }, { r: 14, c: 8 },
  // 37 (Bottom middle)
  { r: 14, c: 7 },
  // 38..43 (Up along col 6, Blue start = 39)
  { r: 14, c: 6 }, { r: 13, c: 6 }, { r: 12, c: 6 }, { r: 11, c: 6 }, { r: 10, c: 6 }, { r: 9, c: 6 },
  // 44..49 (Left along row 8)
  { r: 8, c: 5 }, { r: 8, c: 4 }, { r: 8, c: 3 }, { r: 8, c: 2 }, { r: 8, c: 1 }, { r: 8, c: 0 },
  // 50 (Left middle)
  { r: 7, c: 0 },
  // 51 (Entry corner back to 0)
  { r: 6, c: 0 },
];

// 5 home-stretch tiles per color (steps 51..55)
export const HOME_STRETCH: Record<MudoColor, Coord[]> = {
  red: [
    { r: 7, c: 1 }, { r: 7, c: 2 }, { r: 7, c: 3 }, { r: 7, c: 4 }, { r: 7, c: 5 },
  ],
  green: [
    { r: 1, c: 7 }, { r: 2, c: 7 }, { r: 3, c: 7 }, { r: 4, c: 7 }, { r: 5, c: 7 },
  ],
  yellow: [
    { r: 7, c: 13 }, { r: 7, c: 12 }, { r: 7, c: 11 }, { r: 7, c: 10 }, { r: 7, c: 9 },
  ],
  blue: [
    { r: 13, c: 7 }, { r: 12, c: 7 }, { r: 11, c: 7 }, { r: 10, c: 7 }, { r: 9, c: 7 },
  ],
};

// Safe starred tiles (start tiles + star tiles 8 steps after each start)
export const SAFE_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const STAR_INDICES = new Set<number>([8, 21, 34, 47]);

// 4 resting yard slot coordinates for each color (exact 15x15 grid source of truth)
// Centered horizontally inside each 6x6 corner (diff +/-1.05 cells) and shifted slightly up
// so the bottom player name strip stays cleanly clear of the lower gotis.
export const YARD_SLOTS: Record<MudoColor, Coord[]> = {
  red: [{ r: 1.4, c: 1.45 }, { r: 1.4, c: 3.55 }, { r: 3.35, c: 1.45 }, { r: 3.35, c: 3.55 }],
  green: [{ r: 1.4, c: 10.45 }, { r: 1.4, c: 12.55 }, { r: 3.35, c: 10.45 }, { r: 3.35, c: 12.55 }],
  yellow: [{ r: 10.4, c: 10.45 }, { r: 10.4, c: 12.55 }, { r: 12.35, c: 10.45 }, { r: 12.35, c: 12.55 }],
  blue: [{ r: 10.4, c: 1.45 }, { r: 10.4, c: 3.55 }, { r: 12.35, c: 1.45 }, { r: 12.35, c: 3.55 }],
};

// Finished center triangle slots (4 tidy slots per color inside 3x3 center)
export const HOME_GOAL_SLOTS: Record<MudoColor, Coord[]> = {
  red: [{ r: 6.7, c: 6.2 }, { r: 7.3, c: 6.2 }, { r: 6.8, c: 6.6 }, { r: 7.2, c: 6.6 }],
  green: [{ r: 6.2, c: 6.7 }, { r: 6.2, c: 7.3 }, { r: 6.6, c: 6.8 }, { r: 6.6, c: 7.2 }],
  yellow: [{ r: 6.7, c: 7.8 }, { r: 7.3, c: 7.8 }, { r: 6.8, c: 7.4 }, { r: 7.2, c: 7.4 }],
  blue: [{ r: 7.8, c: 6.7 }, { r: 7.8, c: 7.3 }, { r: 7.4, c: 6.8 }, { r: 7.4, c: 7.2 }],
};

export function getOuterIndex(color: MudoColor, step: number): number | null {
  if (step < 0 || step > 50) return null;
  return (START_INDEX[color] + step) % 52;
}

export function getTokenCoord(token: MudoToken): Coord {
  if (token.step === -1) return YARD_SLOTS[token.color][token.id];
  if (token.step === 56) return HOME_GOAL_SLOTS[token.color][token.id];
  if (token.step >= 51) return HOME_STRETCH[token.color][token.step - 51];
  const idx = getOuterIndex(token.color, token.step)!;
  return OUTER_TRACK[idx];
}

export function getMovableTokenIds(player: MudoPlayer, diceValue: number): number[] {
  return player.tokens
    .filter((t) => {
      if (t.step === 56) return false;
      if (t.step === -1) return diceValue === 6;
      return t.step + diceValue <= 56;
    })
    .map((t) => t.id);
}

export function hasPlayerWon(player: MudoPlayer): boolean {
  return player.tokens.every((t) => t.step === 56);
}

/**
 * Evaluates all legal moves and picks a smart move for AI bots based on difficulty.
 */
export function chooseBotMove(
  players: MudoPlayer[],
  color: MudoColor,
  diceValue: number,
  difficulty: 'easy' | 'medium' | 'hard'
): number | null {
  const player = players.find((p) => p.color === color);
  if (!player) return null;
  const movable = getMovableTokenIds(player, diceValue);
  if (movable.length === 0) return null;
  if (movable.length === 1) return movable[0];

  if (difficulty === 'easy' && Math.random() < 0.4) {
    return movable[Math.floor(Math.random() * movable.length)];
  }

  let bestId = movable[0];
  let bestScore = -Infinity;

  for (const tid of movable) {
    const tok = player.tokens[tid];
    const targetStep = tok.step === -1 ? 0 : tok.step + diceValue;
    let score = 0;

    // Entering home triangle
    if (targetStep === 56) score += 120;
    // Entering board from yard
    if (tok.step === -1) score += 65;
    // Moving into home stretch
    if (tok.step <= 50 && targetStep >= 51) score += 55;

    // Check capture & safety on outer track
    if (targetStep >= 0 && targetStep <= 50) {
      const targetIdx = getOuterIndex(color, targetStep)!;
      if (SAFE_INDICES.has(targetIdx)) {
        score += difficulty === 'hard' ? 32 : 20;
      } else {
        // Capture bonus
        for (const opp of players) {
          if (opp.color === color) continue;
          const hit = opp.tokens.some((ot) => getOuterIndex(opp.color, ot.step) === targetIdx);
          if (hit) {
            score += difficulty === 'hard' ? 110 : 85;
          }
        }
        // Threat penalty if behind an opponent close by
        if (difficulty === 'hard') {
          for (const opp of players) {
            if (opp.color === color) continue;
            for (const ot of opp.tokens) {
              const oi = getOuterIndex(opp.color, ot.step);
              if (oi !== null) {
                const dist = (targetIdx - oi + 52) % 52;
                if (dist >= 1 && dist <= 6) {
                  score -= 18;
                }
              }
            }
          }
        }
      }
    }

    // Prefer advancing further tokens
    score += Math.max(0, targetStep) * 0.45;

    // Mild bonus for leaving unsafe current square
    const currIdx = getOuterIndex(color, tok.step);
    if (currIdx !== null && !SAFE_INDICES.has(currIdx)) {
      score += 6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = tid;
    }
  }

  return bestId;
}

export function createInitialPlayers(participants: Array<{ name: string; avatarId: string; isHuman: boolean }>): MudoPlayer[] {
  return COLOR_ORDER.map((color, i) => {
    const info = participants[i] ?? { name: `Bot ${i + 1}`, avatarId: 'slate-shark', isHuman: false };
    return {
      color,
      name: info.name,
      avatarId: info.avatarId,
      isHuman: info.isHuman,
      rank: null,
      tokens: [0, 1, 2, 3].map((id) => ({ id, color, step: -1 })),
    };
  });
}
