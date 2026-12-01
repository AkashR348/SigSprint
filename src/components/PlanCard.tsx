import { Ionicons } from '@expo/vector-icons';
import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayKey } from '@/lib/days';
import { cardDetail, countdownText, dayTitle, planInvite, planPast, shortDateText, spokenDay } from '@/lib/planText';
import { answeredOn } from '@/lib/progress';
import { getProgressState, subscribeProgress } from '@/lib/progressStore';
import { comingDays, daysLeft } from '@/lib/studyPlan';
import { colors, edge as edges, fonts, radius, space } from '@/theme/tokens';

const EDGE = edges.tile;

// `spoken` opens the label in words; the kicker's capitals and dot are for the eye.
type Words = { kicker: string; spoken: string; title: string; detail: string; badge: number | null };

/** Home's way into the study plan. Draws nothing until the save is read, since there is no plan to speak of yet. */
export function PlanCard({ onOpen }: { onOpen: (hasPlan: boolean) => void }) {
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);
  if (state.status !== 'ready') return null;
  const { plan, days, dailyGoal } = state.progress;
  // Home redraws at midnight through its own useToday, so this is today.
  const today = dayKey(new Date());

  let words: Words = { kicker: 'STUDY PLAN', spoken: 'Study plan', ...planInvite, badge: null };
  if (plan !== undefined) {
    const left = daysLeft(plan, today);
    const first = comingDays(plan, days, today, 1)[0];
    if (first === undefined || (left !== null && left < 0)) {
      words = { kicker: 'STUDY PLAN', spoken: 'Study plan', ...planPast, badge: null };
    } else {
      words = {
        kicker: plan.exam === undefined || left === null ? 'STUDY PLAN' : `STUDY PLAN · EXAM ${shortDateText(plan.exam).toUpperCase()}`,
        spoken: plan.exam === undefined || left === null ? 'Study plan' : `Study plan. Exam on ${spokenDay(plan.exam)}`,
        title: first.plan.kind === 'exam' ? 'Exam day. Good luck.' : `Today: ${dayTitle(first.plan)}`,
        detail: cardDetail(answeredOn(days, today), dailyGoal, plan),
        badge: left !== null && left > 0 ? left : null,
      };
    }
  }
  const spokenBadge = words.badge === null ? '' : ` ${countdownText(words.badge)}.`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${words.spoken}.${spokenBadge} ${words.title}. ${words.detail.replace(' · ', ', ')}`}
      onPress={() => onOpen(plan !== undefined)}
      style={styles.box}>
      {({ pressed }) => (
        <>
          <View style={styles.edge} />
          <View style={[styles.face, pressed && styles.pressed]}>
            {words.badge === null ? (
              <View style={styles.badge}>
                <Ionicons name="calendar" size={26} color={colors.yellowOnTint} />
              </View>
            ) : (
              <View style={styles.badge}>
                <Text style={styles.badgeNumber}>{words.badge}</Text>
                <Text style={styles.badgeLabel}>{words.badge === 1 ? 'DAY' : 'DAYS'}</Text>
              </View>
            )}
            <View style={styles.body}>
              <Text style={styles.kicker}>{words.kicker}</Text>
              <Text style={styles.title}>{words.title}</Text>
              <Text style={styles.detail}>{words.detail}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { paddingBottom: EDGE },
  edge: { position: 'absolute', top: EDGE, bottom: 0, left: 0, right: 0, borderRadius: radius.lg, backgroundColor: colors.borderStrong },
  face: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: space.md,
  },
  pressed: { transform: [{ translateY: EDGE }] },
  badge: { width: 56, minHeight: 56, borderRadius: radius.md, backgroundColor: colors.yellowTint, alignItems: 'center', justifyContent: 'center' },
  badgeNumber: { fontFamily: fonts.black, fontSize: 22, lineHeight: 26, color: colors.yellowOnTint },
  badgeLabel: { fontFamily: fonts.black, fontSize: 11, color: colors.yellowOnTint },
  body: { flex: 1, gap: 2 },
  kicker: { fontFamily: fonts.black, fontSize: 12, color: colors.muted },
  title: { fontFamily: fonts.black, fontSize: 17, color: colors.ink },
  detail: { fontFamily: fonts.bold, fontSize: 14, color: colors.muted },
});
