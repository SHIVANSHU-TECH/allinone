export type OnuColor = 'red' | 'blue' | 'green' | 'yellow';
export type OnuCardColor = OnuColor | 'wild';
export type OnuValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface OnuCard {
  id: string;
  color: OnuCardColor;
  value: OnuValue;
}

export interface OnuPlayer {
  id: string;
  name: string;
  avatarId: string;
  isHuman: boolean;
  hand: OnuCard[];
  calledOnu: boolean;
}

export const ONU_COLORS: OnuColor[] = ['red', 'blue', 'green', 'yellow'];

export const ONU_COLOR_STYLE: Record<
  OnuCardColor,
  { label: string; bg: string; border: string; text: string; hex: string; darkHex: string }
> = {
  red: { label: 'Red', bg: 'bg-rose-600', border: 'border-rose-300', text: 'text-rose-300', hex: '#e11d48', darkHex: '#881337' },
  blue: { label: 'Blue', bg: 'bg-sky-600', border: 'border-sky-300', text: 'text-sky-300', hex: '#0284c7', darkHex: '#0c4a6e' },
  green: { label: 'Green', bg: 'bg-emerald-600', border: 'border-emerald-300', text: 'text-emerald-300', hex: '#059669', darkHex: '#064e3b' },
  yellow: { label: 'Yellow', bg: 'bg-amber-500', border: 'border-amber-200', text: 'text-amber-300', hex: '#d97706', darkHex: '#78350f' },
  wild: { label: 'Wild', bg: 'bg-violet-600', border: 'border-violet-300', text: 'text-violet-300', hex: '#7c3aed', darkHex: '#2e1065' },
};

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Builds a standard 108-card shedding deck. */
export function buildOnuDeck(): OnuCard[] {
  const deck: OnuCard[] = [];
  let seq = 0;
  for (const color of ONU_COLORS) {
    // One 0 per color
    deck.push({ id: `onu-${seq++}`, color, value: '0' });
    // Two each of 1-9, Skip, Reverse, Draw +2
    const doubles: OnuValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
    for (const value of doubles) {
      deck.push({ id: `onu-${seq++}`, color, value });
      deck.push({ id: `onu-${seq++}`, color, value });
    }
  }
  // Four Wild & Four Wild Draw +4
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `onu-${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `onu-${seq++}`, color: 'wild', value: 'wild4' });
  }
  return shuffle(deck);
}

export function canPlayOnuCard(card: OnuCard, topCard: OnuCard, activeColor: OnuColor): boolean {
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (card.value === topCard.value && topCard.color !== 'wild') return true;
  // Also allow matching action/number value even if top is same symbol
  if (card.value === topCard.value) return true;
  return false;
}

export function formatOnuValue(value: OnuValue): string {
  switch (value) {
    case 'skip': return 'Skip';
    case 'reverse': return 'Rev';
    case 'draw2': return '+2';
    case 'wild': return 'Wild';
    case 'wild4': return '+4';
    default: return value;
  }
}

export function chooseMostCommonColor(hand: OnuCard[]): OnuColor {
  const counts: Record<OnuColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (const c of hand) {
    if (c.color !== 'wild') counts[c.color]++;
  }
  let best: OnuColor = 'red';
  let max = -1;
  for (const col of ONU_COLORS) {
    if (counts[col] > max) {
      max = counts[col];
      best = col;
    }
  }
  return best;
}

export function chooseBotOnuCard(
  hand: OnuCard[],
  topCard: OnuCard,
  activeColor: OnuColor,
  difficulty: 'easy' | 'medium' | 'hard'
): OnuCard | null {
  const playable = hand.filter((c) => canPlayOnuCard(c, topCard, activeColor));
  if (playable.length === 0) return null;
  if (difficulty === 'easy') {
    return playable[Math.floor(Math.random() * playable.length)];
  }
  // Prefer action cards & color matches, save wild+4 if other plays exist on hard
  const scored = playable.map((c) => {
    let score = 0;
    if (c.color === activeColor) score += 12;
    if (c.value === 'draw2') score += 20;
    if (c.value === 'skip' || c.value === 'reverse') score += 16;
    if (c.value === 'wild') score += difficulty === 'hard' ? 4 : 8;
    if (c.value === 'wild4') score += difficulty === 'hard' ? 2 : 10;
    if (c.color !== 'wild' && /^\d+$/.test(c.value)) score += Number(c.value) * 0.6;
    return { c, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].c;
}
