export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface PlayingCard {
  id: string;
  suit: Suit;
  rank: Rank;
}

export type HandRankCategory = 6 | 5 | 4 | 3 | 2 | 1;

export interface HandEvaluation {
  category: HandRankCategory;
  name: string;
  tiebreakers: number[];
}

export interface MeriPlayer {
  id: string;
  name: string;
  avatarId: string;
  isHuman: boolean;
  cards: PlayingCard[];
  isSeen: boolean;
  isPacked: boolean;
  totalContributed: number;
  lastAction: string;
  revealed: boolean;
}

export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export const SUIT_META: Record<Suit, { symbol: string; isRed: boolean; label: string }> = {
  spades: { symbol: '♠', isRed: false, label: 'Spades' },
  hearts: { symbol: '♥', isRed: true, label: 'Hearts' },
  diamonds: { symbol: '♦', isRed: true, label: 'Diamonds' },
  clubs: { symbol: '♣', isRed: false, label: 'Clubs' },
};

export function formatRank(rank: Rank): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function buildStandardDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Evaluates a 3-card Teen Patti hand:
 * 6: Trail (Three of a Kind)
 * 5: Pure Sequence (Straight Flush)
 * 4: Sequence (Straight)
 * 3: Color (Flush)
 * 2: Pair
 * 1: High Card
 *
 * Authentic Teen Patti rule: A-2-3 is the second-highest sequence (right below A-K-Q).
 */
export function evaluateHand(cards: PlayingCard[]): HandEvaluation {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a); // descending
  const suits = cards.map((c) => c.suit);
  const isFlush = suits[0] === suits[1] && suits[1] === suits[2];

  const isTrail = ranks[0] === ranks[1] && ranks[1] === ranks[2];
  if (isTrail) {
    return { category: 6, name: 'Trail (Three of a Kind)', tiebreakers: [ranks[0]] };
  }

  const isA23 = ranks[0] === 14 && ranks[1] === 3 && ranks[2] === 2;
  const isRegularStraight = ranks[0] - ranks[1] === 1 && ranks[1] - ranks[2] === 1;
  const isStraight = isA23 || isRegularStraight;
  // In Teen Patti: A-K-Q (14) > A-2-3 (13.5) > K-Q-J (13) > ... > 4-3-2 (4)
  const straightRank = isA23 ? 13.5 : ranks[0];

  if (isStraight && isFlush) {
    return { category: 5, name: 'Pure Sequence', tiebreakers: [straightRank] };
  }
  if (isStraight) {
    return { category: 4, name: 'Sequence', tiebreakers: [straightRank] };
  }
  if (isFlush) {
    return { category: 3, name: 'Color (Flush)', tiebreakers: ranks };
  }
  if (ranks[0] === ranks[1] || ranks[1] === ranks[2]) {
    const pairRank = ranks[1];
    const kicker = ranks[0] === ranks[1] ? ranks[2] : ranks[0];
    return { category: 2, name: 'Pair', tiebreakers: [pairRank, kicker] };
  }
  return { category: 1, name: 'High Card', tiebreakers: ranks };
}

export function compareHands(a: PlayingCard[], b: PlayingCard[]): number {
  const ea = evaluateHand(a);
  const eb = evaluateHand(b);
  if (ea.category !== eb.category) return ea.category - eb.category;
  for (let i = 0; i < Math.max(ea.tiebreakers.length, eb.tiebreakers.length); i++) {
    const va = ea.tiebreakers[i] ?? 0;
    const vb = eb.tiebreakers[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

export function getCallAmount(baseStake: number, isSeen: boolean): number {
  return isSeen ? baseStake * 2 : baseStake;
}

export function decideBotAction(
  bot: MeriPlayer,
  baseStake: number,
  maxChaal: number,
  activeCount: number,
  difficulty: 'easy' | 'medium' | 'hard'
): 'pack' | 'call' | 'raise' | 'see' | 'show' {
  const evalRes = evaluateHand(bot.cards);
  const strength =
    evalRes.category === 6 ? 1.0 :
    evalRes.category === 5 ? 0.92 :
    evalRes.category === 4 ? 0.8 :
    evalRes.category === 3 ? 0.65 :
    evalRes.category === 2 ? 0.45 + (evalRes.tiebreakers[0] / 14) * 0.2 :
    (evalRes.tiebreakers[0] / 14) * 0.35;

  // Occasionally play blind early
  if (!bot.isSeen) {
    const seeChance = difficulty === 'hard' ? 0.55 : difficulty === 'medium' ? 0.45 : 0.35;
    if (Math.random() < seeChance || baseStake >= maxChaal / 4) {
      return 'see';
    }
    if (Math.random() < 0.2 && baseStake * 2 <= maxChaal) return 'raise';
    return 'call';
  }

  // When 2 players left and pot is heated, consider Show
  if (activeCount === 2 && baseStake >= maxChaal / 4 && strength > 0.52 && Math.random() < 0.45) {
    return 'show';
  }

  // High stakes pressure fold
  const foldThreshold = baseStake >= maxChaal / 2 ? 0.48 : baseStake >= maxChaal / 4 ? 0.34 : 0.22;
  const bluffChance = difficulty === 'hard' ? 0.28 : 0.14;
  if (strength < foldThreshold && Math.random() > bluffChance) {
    return 'pack';
  }

  if (strength > 0.72 && baseStake * 2 <= maxChaal && Math.random() < (difficulty === 'hard' ? 0.45 : 0.25)) {
    return 'raise';
  }
  return 'call';
}
