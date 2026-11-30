import { clock } from './practiceRun';
import type { MatchDeck } from './matchGame';
import { XP_PER_CORRECT, XP_PER_WRONG } from './practice';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const gamesRule = `Right adds ${XP_PER_CORRECT} points and wrong takes ${XP_PER_WRONG}, as in practice. Every answer counts toward today's goal and your streak. Your total never drops below 0.`;

export const MATCH_DECKS: readonly { value: MatchDeck; label: string }[] = [
  { value: 'names', label: 'Brand and generic' },
  { value: 'classes', label: 'Drug and class' },
  { value: 'sig', label: 'Sig code and meaning' },
];

/** What the setup screen says about a deck of `pairs` pairs. */
export function matchDeckIntro(deck: MatchDeck, pairs: number): string {
  if (deck === 'sig') return `${plural(pairs, 'code', 'codes')}, each with its meaning from MedlinePlus or ISMP.`;
  if (deck === 'classes') return `${plural(pairs, 'drug', 'drugs')} from your flashcards. A board never holds two drugs of the same class.`;
  return `${plural(pairs, 'drug', 'drugs')} from your flashcards: find each brand's generic.`;
}

export const matchRule = `Tap two tiles that go together. The clock counts up and stops when the board is clear. Each pair found adds ${XP_PER_CORRECT}; a wrong pair is a miss and takes ${XP_PER_WRONG}.`;

/** A best time for the size chosen, or why there is none to show. */
export function matchBestLine(status: 'loading' | 'unavailable' | 'ready', seconds: number | undefined, pairs: number): string | null {
  if (status !== 'ready') return null;
  return seconds === undefined ? `No best time for ${pairs} pairs yet.` : `Your best for ${pairs} pairs: ${clock(seconds)}`;
}

export const speedRule = `True or false, as many as you can in 60 seconds. Swipe right for true and left for false, or tap the buttons. After a wrong answer the right fact shows for 2 seconds while the clock waits.`;

export const bestUnsaved = "Your answers count, but this game's best score couldn't be saved on this phone.";

export const gameUnsaved = "Some answers couldn't be saved on this phone, so they aren't in your streak, points or daily goal.";

/** What leaving now means, from what is known of the saves. */
export function gameLeaveNotice(unsaved: number, saving: boolean): string {
  if (unsaved > 0) return `${plural(unsaved, 'answer', 'answers')} couldn't be saved, so ${unsaved === 1 ? "it isn't" : "they aren't"} counted.`;
  if (saving) return 'Your last answer is still being saved.';
  return 'The answers you gave still count toward today. This game will not get a best score.';
}

/** "+55" or "−5" for a points total. */
export function pointsShort(net: number): string {
  return `${net < 0 ? '−' : '+'}${Math.abs(net)}`;
}

export function pointsWords(net: number): string {
  return `${net < 0 ? 'Minus' : 'Plus'} ${plural(Math.abs(net), 'point', 'points')}`;
}

/** How a game's points were added up, from the answers given. */
export function pointsSum(right: number, wrong: number): string {
  return wrong === 0 ? `${right} × ${XP_PER_CORRECT}` : `${right} × ${XP_PER_CORRECT}, minus ${wrong} × ${XP_PER_WRONG}`;
}

/** A count-up clock in words. */
export function timeSpoken(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rest = plural(s % 60, 'second', 'seconds');
  return m === 0 ? rest : `${plural(m, 'minute', 'minutes')} ${rest}`;
}

/** The Match tile: what it is, and the best 6-pair time once the save is read. `best` null: not read. */
export function matchTile(best: number | undefined | null): { detail: string; best: string | null } {
  const detail = 'Find the pairs as fast as you can: brand and generic, drug and class, or sig code and meaning.';
  return { detail, best: best === null || best === undefined ? null : `6 pairs: ${clock(best)}` };
}

/** The Speed round tile, with the best score once the save is read. */
export function speedTile(best: number | undefined | null): { detail: string; best: string | null } {
  const detail = "60 seconds of true or false. Swipe or tap. Every answer counts toward today's goal.";
  return { detail, best: best === null || best === undefined ? null : `Best ${best} right` };
}

/** The line under a result's numbers: the sum, or why the points saved are not that sum. */
export function pointsNote(right: number, wrong: number, net: number, pending: boolean, unsaved: number): string {
  const sum = pointsSum(right, wrong);
  if (pending) return `${sum}. Points show once they are saved.`;
  // An unsaved answer explains the gap, and its own note says so.
  if (unsaved > 0 || net === right * XP_PER_CORRECT - wrong * XP_PER_WRONG) return `${sum}.`;
  return `${sum}, but your total never drops below 0, so it moved by ${pointsShort(net)}.`;
}
