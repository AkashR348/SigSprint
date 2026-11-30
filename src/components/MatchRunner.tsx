import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { GamePause } from '@/components/GamePause';
import { GameResults } from '@/components/GameResults';
import { recordMatchTime, type MatchSize } from '@/lib/gameSave';
import { bestUnsaved, gameUnsaved, pointsNote, pointsShort, pointsWords, timeSpoken } from '@/lib/gameText';
import { isCleared, missedPair, startBoard, tapPoints, tapTile, type Pair } from '@/lib/matchGame';
import { clock } from '@/lib/practiceRun';
import { getProgressState, subscribeProgress, updateProgress } from '@/lib/progressStore';
import { useGameSaves } from '@/lib/useGameSaves';
import { useStopwatch } from '@/lib/useStopwatch';
import { colors, edge as edges, fonts, minTouch, radius, space } from '@/theme/tokens';

type Props = { pairs: readonly Pair[]; deckLabel: string; onAgain: () => void; onLeave: () => void };

// Whether the cleared board's time reached the phone, and if it beat the best kept there.
type BestSave = 'saving' | 'failed' | { newBest: boolean };

/** One board, from the first tap to the result. */
export function MatchRunner({ pairs, deckLabel, onAgain, onLeave }: Props) {
  const [board, setBoard] = useState(() => startBoard(pairs));
  // The board as of the last tap, read only in the tap handler.
  const latest = useRef(board);
  const [paused, setPaused] = useState(false);
  const [best, setBest] = useState<BestSave>('saving');
  const [seconds, setSeconds] = useState<number | null>(null);
  const cleared = isCleared(board);
  const clockTime = useStopwatch(!paused && !cleared);
  const saves = useGameSaves();
  const { fontScale } = useWindowDimensions();
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);
  const size = String(pairs.length) as MatchSize;
  const bestTime = state.status === 'ready' ? state.progress.games?.match?.[size] : undefined;

  // Leaving the app or pressing Android's back button pauses, so the clock never runs unseen.
  useEffect(() => {
    if (cleared) return;
    const app = AppState.addEventListener('change', (next) => {
      if (next !== 'active') setPaused(true);
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setPaused(true);
      return true;
    });
    return () => {
      app.remove();
      back.remove();
    };
  }, [cleared]);

  const miss = missedPair(board);
  const missLine = miss === null ? null : `Not a pair. ${miss.fact}`;
  useEffect(() => {
    if (missLine !== null) AccessibilityInfo.announceForAccessibility(missLine);
  }, [missLine]);

  const tap = (id: string) => {
    // Two taps before a redraw would both start from the drawn board and count one answer twice.
    const { board: after, tap: what } = tapTile(latest.current, id);
    latest.current = after;
    setBoard(after);
    const points = tapPoints(what);
    if (points !== 0) saves.record(points);
    if (what === 'match') AccessibilityInfo.announceForAccessibility(`Pair found, ${after.found.length} of ${pairs.length}`);
    if (isCleared(after)) {
      const time = Math.floor(clockTime.read() / 1000);
      setSeconds(time);
      let newBest = false;
      void updateProgress((p) => {
        const kept = recordMatchTime(p, size, time);
        newBest = kept !== null && kept !== p;
        return kept;
      }).then((ok) => setBest(ok ? { newBest } : 'failed'));
    }
  };

  if (cleared && seconds !== null) {
    const right = pairs.length;
    const notes = [pointsNote(right, board.misses, saves.net, saves.saving, saves.unsaved)];
    if (saves.unsaved > 0) notes.push(gameUnsaved);
    if (best === 'failed') notes.push(bestUnsaved);
    return (
      <GameResults
        title="Board cleared!"
        badge={typeof best === 'object' && best.newBest ? 'New best time' : null}
        stats={[
          { label: 'Time', value: clock(seconds), spoken: timeSpoken(seconds) },
          { label: 'Misses', value: String(board.misses) },
          { label: 'Points', value: pointsShort(saves.net), spoken: pointsWords(saves.net), good: saves.net > 0 },
        ]}
        notes={notes}
        listTitle="The pairs"
        rows={pairs.map((p) => ({ key: p.id, text: p.fact, detail: p.note, source: p.source }))}
        onAgain={onAgain}
        onDone={onLeave}
      />
    );
  }

  const elapsed = Math.floor(clockTime.ms / 1000);
  // Two columns when large text or a long name would not fit a third of the screen.
  const wide = fontScale > 1.3 || board.tiles.some((t) => t.label.length > 22 || t.label.split(/[\s-]/).some((word) => word.length > 11));
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pause game"
          accessibilityState={{ disabled: paused }}
          disabled={paused}
          onPress={() => setPaused(true)}
          style={({ pressed }) => [styles.pause, pressed && styles.pausePressed]}>
          <Ionicons name="pause" size={20} color={colors.white} />
        </Pressable>
        <View style={styles.heading}>
          <Text style={styles.kicker}>MATCH · {deckLabel.toUpperCase()}</Text>
          <Text accessibilityRole="header" style={styles.count}>
            {board.found.length} of {pairs.length} pairs
          </Text>
        </View>
        <Text accessibilityLabel={`Time, ${timeSpoken(elapsed)}`} style={styles.clock}>
          {clock(elapsed)}
        </Text>
      </View>
      <View style={styles.sheet}>
        {paused ? (
          <GamePause unsaved={saves.unsaved} saving={saves.saving} onResume={() => setPaused(false)} onLeave={onLeave} />
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {missLine !== null && (
              <View style={styles.miss}>
                <Ionicons name="close" size={20} color={colors.red} />
                <Text style={styles.missText}>{missLine}</Text>
              </View>
            )}
            <View style={styles.grid}>
              {board.tiles.map((t) => {
                const done = board.found.includes(t.pair);
                const on = board.picked === t.id;
                const wrong = board.missed?.includes(t.id) ?? false;
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="button"
                    accessibilityLabel={done ? `${t.label}, matched` : t.label}
                    accessibilityState={{ selected: on, disabled: done }}
                    aria-selected={on}
                    disabled={done}
                    onPress={() => tap(t.id)}
                    style={[styles.tile, wide && styles.tileWide, on && styles.tileOn, wrong && styles.tileWrong, done && styles.tileDone]}>
                    {/* A found tile carries a tick, so it is not told apart by colour alone. */}
                    {done && <Ionicons name="checkmark-circle" size={18} color={colors.greenOnTint} />}
                    <Text style={[styles.tileText, wrong && styles.tileTextWrong, done && styles.tileTextDone]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.stats}>
              {/* No best is shown while the save can't be read, rather than "none yet". */}
              {state.status === 'ready' && (
                <Text style={styles.stat}>
                  Best <Text style={styles.statValue}>{bestTime === undefined ? 'none yet' : clock(bestTime)}</Text>
                </Text>
              )}
              <Text style={styles.stat}>
                Misses <Text style={styles.statValue}>{board.misses}</Text>
              </Text>
              <Text style={styles.points}>{pointsShort(saves.net)} points</Text>
            </View>
            {saves.unsaved > 0 && (
              <Text accessibilityLiveRegion="polite" style={styles.note}>
                {gameUnsaved}
              </Text>
            )}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const EDGE = edges.tile;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.green },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.xl, paddingBottom: space.lg },
  pause: { width: minTouch, height: minTouch, borderRadius: radius.md, backgroundColor: colors.greenEdge, alignItems: 'center', justifyContent: 'center' },
  pausePressed: { opacity: 0.8 },
  heading: { flex: 1 },
  kicker: { fontFamily: fonts.black, fontSize: 13, color: colors.onGreenSoft },
  count: { fontFamily: fonts.black, fontSize: 20, color: colors.white },
  clock: {
    fontFamily: fonts.black,
    fontSize: 22,
    color: colors.ink,
    backgroundColor: colors.yellow,
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    fontVariant: ['tabular-nums'],
  },
  sheet: { flex: 1, backgroundColor: colors.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden' },
  content: { padding: space.lg, paddingTop: space.xl, gap: space.lg },
  miss: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.redTint,
    borderWidth: 2,
    borderColor: colors.red,
    borderRadius: radius.md,
    padding: space.md,
  },
  missText: { flex: 1, fontFamily: fonts.black, fontSize: 16, lineHeight: 22, color: colors.red },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' },
  tile: {
    width: '31.5%',
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderBottomWidth: 2 + EDGE,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: space.sm,
  },
  // The chosen tile's dark outline, not its fill alone, marks it.
  tileWide: { width: '48.5%' },
  tileOn: { borderColor: colors.ink, backgroundColor: colors.yellow },
  tileWrong: { borderColor: colors.red, backgroundColor: colors.redTint },
  tileDone: { borderColor: colors.border, backgroundColor: colors.greenTint },
  tileText: { fontFamily: fonts.black, fontSize: 15, lineHeight: 20, color: colors.ink, textAlign: 'center' },
  tileTextWrong: { color: colors.red },
  tileTextDone: { color: colors.greenOnTint },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.sm,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.lg,
    padding: space.md,
  },
  stat: { fontFamily: fonts.extraBold, fontSize: 15, color: colors.muted },
  statValue: { fontFamily: fonts.black, color: colors.ink },
  points: { fontFamily: fonts.black, fontSize: 15, color: colors.greenOnTint },
  note: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: 'center' },
});
