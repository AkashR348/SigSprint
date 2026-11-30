import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChunkyButton } from '@/components/ChunkyButton';
import { GamePause } from '@/components/GamePause';
import { GameResults } from '@/components/GameResults';
import { IconButton } from '@/components/IconButton';
import { recordSpeedBest } from '@/lib/gameSave';
import { bestUnsaved, gamesRule, gameUnsaved, pointsNote, pointsShort, pointsWords, speedRule } from '@/lib/gameText';
import { clock, clockSpoken } from '@/lib/practiceRun';
import { getProgressState, subscribeProgress, updateProgress } from '@/lib/progressStore';
import { answered, answerSpeed, CORRECTION_MS, current, kindName, ROUND_SECONDS, speedPoints, startSpeed, type Statement } from '@/lib/speedRound';
import { useGameSaves } from '@/lib/useGameSaves';
import { useStopwatch } from '@/lib/useStopwatch';
import { colors, fonts, minTouch, radius, space } from '@/theme/tokens';

type Props = {
  statements: readonly Statement[];
  onAgain: () => void;
  onLeave: () => void;
};

const ROUND_MS = ROUND_SECONDS * 1000;
// How far a card is dragged before letting go counts as an answer.
const SWIPE = 90;

type BestSave = 'saving' | 'failed' | { newBest: boolean; before: number | undefined };

/** One 60-second round, from the rules to the result. */
export function SpeedRunner({ statements, onAgain, onLeave }: Props) {
  const [started, setStarted] = useState(false);
  const [run, setRun] = useState(() => startSpeed(statements));
  // The run as of the last answer, read only in the answer handler.
  const latest = useRef(run);
  const [paused, setPaused] = useState(false);
  // The statement just missed, on show with the clock stopped.
  const [correcting, setCorrecting] = useState<{
    statement: Statement;
    said: boolean;
  } | null>(null);
  const [lastRight, setLastRight] = useState(false);
  const [best, setBest] = useState<BestSave>('saving');
  const saves = useGameSaves();
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);

  const statement = current(run);
  const [over, setOver] = useState(false);
  // The last correction shows before the results, even when no statement is left.
  const done = started && (over || (statement === null && correcting === null));
  const clockTime = useStopwatch(started && !done && !paused && correcting === null);
  // The stopwatch redraws a few times a second, so the end is found there, not by a timer of its own.
  if (started && !over && clockTime.ms >= ROUND_MS) setOver(true);

  useEffect(() => {
    if (!started || done) return;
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
  }, [started, done]);

  // A pause stops the correction too; it shows in full again on return.
  useEffect(() => {
    if (correcting === null || paused) return;
    const timer = setTimeout(() => {
      setCorrecting(null);
      if (statement !== null) AccessibilityInfo.announceForAccessibility(`Next: ${statement.text}`);
    }, CORRECTION_MS);
    return () => clearTimeout(timer);
  }, [correcting, paused, statement]);

  const right = answered(run).filter((a) => a.right).length;
  // The best is kept once, when the round ends.
  useEffect(() => {
    if (!done) return;
    let result: BestSave = 'failed';
    void updateProgress((p) => {
      const kept = recordSpeedBest(p, right);
      if (kept !== null) result = { newBest: kept !== p, before: p.games?.speed };
      return kept;
    }).then((ok) => setBest(ok ? result : 'failed'));
    // `right` cannot change once the round is done, so this runs once.
  }, [done, right]);

  const [drag] = useState(() => new Animated.Value(0));
  // Where a drag on the card began, read only in its touch handlers.
  const dragFrom = useRef<number | null>(null);
  const settle = () => Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();

  const answer = (said: boolean) => {
    // The clock redraws a few times a second; an answer after the end but before the redraw is too late.
    if (correcting !== null || paused || clockTime.read() >= ROUND_MS) return;
    // Two answers before a redraw would both start from the drawn run and count one statement twice.
    const shown = current(latest.current);
    if (shown === null) return;
    const { run: after, right: ok } = answerSpeed(latest.current, said);
    latest.current = after;
    setRun(after);
    saves.record(speedPoints(ok));
    setLastRight(ok);
    // Focus stays on the button, so the next statement is said along with the result.
    const next = current(after);
    if (ok) AccessibilityInfo.announceForAccessibility(`Right. Streak ${after.streak}.${next ? ` Next: ${next.text}` : ''}`);
    else setCorrecting({ statement: shown, said });
  };

  const correction =
    correcting === null
      ? null
      : `You said ${correcting.said ? 'true' : 'false'}. It's ${correcting.statement.truth ? 'true' : 'false'}. ${correcting.statement.fact}`;
  useEffect(() => {
    if (correction !== null) AccessibilityInfo.announceForAccessibility(correction);
  }, [correction]);

  if (!started) {
    return (
      <View style={styles.screen}>
        <View style={styles.readyTop}>
          <IconButton icon="chevron-back" label="Back" onPress={onLeave} />
        </View>
        <View style={styles.ready}>
          <Text accessibilityRole="header" style={styles.readyTitle}>
            Speed round
          </Text>
          <Text style={styles.readyBody}>{speedRule}</Text>
          <Text style={styles.readyBody}>{gamesRule}</Text>
        </View>
        <View style={styles.footer}>
          <ChunkyButton label="Start" onPress={() => setStarted(true)} />
        </View>
      </View>
    );
  }

  if (done) {
    const list = answered(run);
    const wrong = list.length - right;
    const missed = list.filter((a) => !a.right);
    const notes = [`Longest streak ${run.best}. ${pointsNote(right, wrong, saves.net, saves.saving, saves.unsaved)}`];
    if (typeof best === 'object' && !best.newBest && best.before !== undefined) notes.push(`Your best is still ${best.before} right.`);
    if (saves.unsaved > 0) notes.push(gameUnsaved);
    if (best === 'failed') notes.push(bestUnsaved);
    return (
      <GameResults
        title={over ? "Time's up!" : 'You answered every statement!'}
        badge={typeof best === 'object' && best.newBest ? 'New best score' : null}
        stats={[
          { label: 'Right', value: String(right) },
          { label: 'Wrong', value: String(wrong) },
          {
            label: 'Points',
            value: pointsShort(saves.net),
            spoken: pointsWords(saves.net),
            good: saves.net > 0,
          },
        ]}
        notes={notes}
        listTitle={`The ${missed.length} you missed`}
        rows={missed.map((a) => ({
          key: a.statement.id,
          text: a.statement.text,
          detail: [`${a.statement.truth ? 'True' : 'False'}. ${a.statement.fact}`, a.statement.note].filter(Boolean).join(' '),
          source: a.statement.source,
        }))}
        onAgain={onAgain}
        onDone={onLeave}
      />
    );
  }

  const left = Math.max(0, (ROUND_MS - clockTime.ms) / 1000);
  const shown = correcting?.statement ?? statement;
  const turn = drag.interpolate({
    inputRange: [-200, 0, 200],
    outputRange: ['-8deg', '0deg', '8deg'],
  });
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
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
            <Text style={styles.kicker}>SPEED ROUND · {ROUND_SECONDS} SECONDS</Text>
            <Text accessibilityRole="header" style={styles.score}>
              {right} right · streak {run.streak}
            </Text>
          </View>
          <Text accessibilityLabel={clockSpoken(left)} style={styles.clock}>
            {clock(left)}
          </Text>
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Time left"
          accessibilityValue={{
            min: 0,
            max: ROUND_SECONDS,
            now: Math.ceil(left),
          }}
          style={styles.track}>
          <View style={[styles.fill, { width: `${(left / ROUND_SECONDS) * 100}%` }]} />
        </View>
      </View>

      {paused ? (
        <View style={styles.body}>
          <GamePause unsaved={saves.unsaved} saving={saves.saving} onResume={() => setPaused(false)} onLeave={onLeave} />
        </View>
      ) : (
        <View style={styles.body}>
          <Animated.View
            testID="statement-card"
            onTouchStart={(e) => {
              dragFrom.current = e.nativeEvent.pageX;
            }}
            // Only a sideways drag is taken, so the card's text can still scroll up and down.
            onMoveShouldSetResponderCapture={(e) => dragFrom.current !== null && Math.abs(e.nativeEvent.pageX - dragFrom.current) > 12}
            onResponderMove={(e) => drag.setValue(e.nativeEvent.pageX - (dragFrom.current ?? e.nativeEvent.pageX))}
            onResponderRelease={(e) => {
              const dx = e.nativeEvent.pageX - (dragFrom.current ?? e.nativeEvent.pageX);
              dragFrom.current = null;
              settle();
              if (Math.abs(dx) >= SWIPE) answer(dx > 0);
            }}
            onResponderTerminate={() => {
              dragFrom.current = null;
              settle();
            }}
            style={[styles.card, { transform: [{ translateX: drag }, { rotate: turn }] }]}>
            {/* With large text the statement and its correction can outgrow the card, so they scroll. */}
            <ScrollView contentContainerStyle={styles.cardContent}>
              {shown !== null && (
                <>
                  <Text style={styles.chip}>{kindName[shown.kind]}</Text>
                  <Text style={styles.ask}>TRUE OR FALSE?</Text>
                  <Text style={styles.statement}>{shown.text}</Text>
                </>
              )}
              {correction !== null ? (
                <View style={styles.wrong}>
                  <View style={styles.wrongTop}>
                    <Ionicons name="close" size={20} color={colors.red} />
                    <Text style={styles.wrongTitle}>
                      You said {correcting?.said ? 'true' : 'false'}. It&apos;s {correcting?.statement.truth ? 'true' : 'false'}.
                    </Text>
                  </View>
                  <Text style={styles.wrongFact}>{correcting?.statement.fact}</Text>
                </View>
              ) : (
                <Text style={styles.hint}>
                  {lastRight && run.said.length > 0 ? `Right! Streak ${run.streak}` : 'Swipe right for true, left for false'}
                </Text>
              )}
            </ScrollView>
          </Animated.View>
          <View style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="False"
              accessibilityState={{ disabled: correcting !== null }}
              disabled={correcting !== null}
              onPress={() => answer(false)}
              style={({ pressed }) => [styles.answer, styles.answerFalse, pressed && styles.answerPressed]}>
              <Ionicons name="close" size={22} color={colors.red} />
              <Text style={[styles.answerText, { color: colors.red }]}>False</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="True"
              accessibilityState={{ disabled: correcting !== null }}
              disabled={correcting !== null}
              onPress={() => answer(true)}
              style={({ pressed }) => [styles.answer, styles.answerTrue, pressed && styles.answerPressed]}>
              <Ionicons name="checkmark" size={22} color={colors.white} />
              <Text style={[styles.answerText, { color: colors.white }]}>True</Text>
            </Pressable>
          </View>
          {saves.unsaved > 0 && (
            <Text accessibilityLiveRegion="polite" style={styles.note}>
              {gameUnsaved}
            </Text>
          )}
          {state.status === 'ready' && state.progress.games?.speed !== undefined && (
            <Text style={styles.note}>Your best: {state.progress.games.speed} right</Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.yellow },
  readyTop: { padding: space.xl, paddingBottom: 0 },
  ready: {
    flex: 1,
    justifyContent: 'center',
    padding: space.xl,
    gap: space.lg,
  },
  readyTitle: { fontFamily: fonts.black, fontSize: 30, color: colors.ink },
  readyBody: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
  },
  footer: { padding: space.xl, paddingTop: space.md },
  header: { padding: space.xl, paddingBottom: space.md, gap: space.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pause: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.md,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pausePressed: { opacity: 0.8 },
  heading: { flex: 1 },
  kicker: { fontFamily: fonts.black, fontSize: 13, color: colors.yellowOnTint },
  score: { fontFamily: fonts.black, fontSize: 20, color: colors.ink },
  clock: {
    fontFamily: fonts.black,
    fontSize: 28,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 14,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.yellowTint,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: colors.ink },
  body: { flex: 1, padding: space.xl, paddingTop: space.md, gap: space.lg },
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderBottomWidth: 8,
    borderColor: colors.ink,
    borderRadius: 28,
    overflow: 'hidden',
  },
  cardContent: { flexGrow: 1, padding: space.xl, gap: space.md },
  chip: {
    alignSelf: 'flex-start',
    fontFamily: fonts.black,
    fontSize: 13,
    color: colors.blueOnTint,
    backgroundColor: colors.blueTint,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.md,
  },
  ask: { fontFamily: fonts.black, fontSize: 15, color: colors.muted },
  statement: {
    fontFamily: fonts.black,
    fontSize: 26,
    lineHeight: 34,
    color: colors.ink,
  },
  hint: {
    marginTop: 'auto',
    fontFamily: fonts.extraBold,
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
  },
  wrong: {
    marginTop: 'auto',
    backgroundColor: colors.redTint,
    borderWidth: 2,
    borderColor: colors.red,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.xs,
  },
  wrongTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrongTitle: {
    flex: 1,
    fontFamily: fonts.black,
    fontSize: 17,
    color: colors.red,
  },
  wrongFact: {
    fontFamily: fonts.extraBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  buttons: { flexDirection: 'row', gap: space.md },
  answer: {
    flex: 1,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderWidth: 2,
    borderBottomWidth: 7,
    borderColor: colors.ink,
    borderRadius: radius.lg,
  },
  answerFalse: { backgroundColor: colors.surface },
  answerTrue: { backgroundColor: colors.green },
  answerPressed: { borderBottomWidth: 2, marginTop: 5 },
  answerText: { fontFamily: fonts.black, fontSize: 20 },
  note: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
    textAlign: 'center',
  },
});
