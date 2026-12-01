import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps, type ComponentRef, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChunkyButton } from '@/components/ChunkyButton';
import { IconButton } from '@/components/IconButton';
import { Mascot } from '@/components/Mascot';
import { SaveNotice } from '@/components/SaveNotice';
import { goalProgress } from '@/lib/dailyGoal';
import { dayKey } from '@/lib/days';
import { focusOn } from '@/lib/focusOn';
import type { StudyPlan } from '@/lib/planSave';
import {
  countdownText,
  dateText,
  dayDetail,
  dayNumber,
  dayTitle,
  endPlanWarning,
  milestoneNote,
  noDateNote,
  paceLine,
  planEndFailed,
  planInvite,
  planNote,
  planPast,
  reminderBlocked,
  reminderFailed,
  reminderLine,
  reminderUnasked,
  reminderUnsupported,
  shortDateText,
  spokenDate,
  spokenDay,
  spokenPace,
  startLabel,
  todayLine,
  weekdayText,
} from '@/lib/planText';
import { answeredOn, type Progress } from '@/lib/progress';
import { getProgressState, subscribeProgress, updateProgress } from '@/lib/progressStore';
import { comingDays, daysLeft, endPlan, milestones, type DayPlan } from '@/lib/studyPlan';
import { askForReminders } from '@/lib/reminder';
import { syncRemindersNow, useReminderState } from '@/lib/useReminders';
import { useToday } from '@/lib/useToday';
import { colors, fonts, radius, space } from '@/theme/tokens';

const CARD_EDGE = 6;
const BAR_HEIGHT = 12;
const DAYS_SHOWN = 7;

type Props = { onBack: () => void; onEdit: () => void; onStart: (plan: DayPlan, answered: number, goal: number) => void };

/** The study plan: the countdown, today, the days ahead and the fixed days still to come. */
export function PlanView({ onBack, onEdit, onStart }: Props) {
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);
  // Redraws when the day turns over or the app comes back, so "today" is never yesterday.
  useToday();
  const today = dayKey(new Date());
  const plan = state.status === 'ready' ? state.progress.plan : undefined;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={onBack} />
          <Text accessibilityRole="header" style={styles.title}>Study plan</Text>
          {plan !== undefined && <ChunkyButton tone="plain" label="Edit" onPress={onEdit} />}
        </View>
        {state.status === 'loading' && <Text style={styles.note}>Loading your plan</Text>}
        {state.status === 'unavailable' && <SaveNotice reason={state.reason} />}
        {state.status === 'ready' && plan === undefined && (
          <View style={styles.invite}>
            <Mascot size={96} />
            <Text accessibilityRole="header" style={styles.inviteTitle}>{planInvite.title}</Text>
            <Text style={styles.inviteText}>{planInvite.detail}, and get a topic for each day.</Text>
            <ChunkyButton label="Set up my plan" onPress={onEdit} />
          </View>
        )}
        {state.status === 'ready' && plan !== undefined && (
          <Plan progress={state.progress} plan={plan} today={today} onEdit={onEdit} onStart={onStart} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

type PlanProps = { progress: Progress; plan: StudyPlan; today: string; onEdit: () => void; onStart: Props['onStart'] };

function Plan({ progress, plan, today, onEdit, onStart }: PlanProps) {
  const left = daysLeft(plan, today);
  const past = left !== null && left < 0;
  const answered = answeredOn(progress.days, today);
  const goal = goalProgress(answered, progress.dailyGoal);
  const coming = comingDays(plan, progress.days, today, DAYS_SHOWN);
  const first = coming[0]?.plan;
  const start = first === undefined ? null : startLabel(first);
  const reminder = useReminderState();
  const reminderNote =
    plan.remind === undefined || past || reminder === null || reminder === 'on' || reminder === 'off' ? null : reminderNotes[reminder];

  return (
    <>
      {past ? (
        <View style={styles.notice}>
          <Text accessibilityRole="header" style={styles.noticeTitle}>{planPast.title}</Text>
          <Text style={styles.noticeText}>{plan.exam !== undefined && `It was set for ${dateText(plan.exam)}. `}Set a new date to keep a plan going, or end this one.</Text>
          <ChunkyButton label="Set a new date" onPress={onEdit} />
        </View>
      ) : (
        <View
          accessible
          accessibilityLabel={
            left === null || plan.exam === undefined
              ? `No exam date set. ${spokenPace(plan)}. ${reminderLine(plan)}`
              : `${countdownText(left)}. Exam on ${spokenDate(plan.exam)}. ${spokenPace(plan)}. ${reminderLine(plan)}`
          }
          style={styles.hero}>
          {left !== null && left > 1 && (
            <View style={styles.count}>
              <Text style={styles.countNumber}>{left}</Text>
              <Text style={styles.countLabel}>DAYS LEFT</Text>
            </View>
          )}
          <View style={styles.heroBody}>
            <Text style={styles.heroTitle}>
              {plan.exam === undefined || left === null ? 'No exam date yet' : left > 1 ? `Exam on ${dateText(plan.exam)}` : countdownText(left)}
            </Text>
            {plan.exam !== undefined && left !== null && left <= 1 && <Text style={styles.heroLine}>{dateText(plan.exam)}</Text>}
            <Text style={styles.heroLine}>{paceLine(plan)}</Text>
            <Text style={styles.heroLine}>{reminderLine(plan)}</Text>
          </View>
        </View>
      )}

      {reminderNote !== null && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{reminderNote}</Text>
          {reminder === 'blocked' && <ChunkyButton tone="plain" label="Open settings" onPress={() => void Linking.openSettings()} />}
          {/* Whatever the phone answers, the next sync shows it. */}
          {reminder === 'unasked' && <ChunkyButton tone="plain" label="Turn on reminders" onPress={() => void askForReminders().then(syncRemindersNow)} />}
        </View>
      )}

      {first !== undefined && (
        <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.label}>TODAY</Text>
          <View style={styles.today}>
            <Text style={styles.todayTitle}>{dayTitle(first)}</Text>
            <Text style={styles.todayLine}>{dayDetail(first)}</Text>
            {first.kind !== 'exam' && goal !== null && (
              <>
                <Text style={styles.todayLine}>{todayLine(goal.answered, goal.goal)}</Text>
                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel="Today's goal progress"
                  accessibilityValue={{ min: 0, max: 100, now: Math.round(goal.fraction * 100) }}
                  style={styles.track}>
                  <View style={[styles.fill, { width: `${goal.fraction * 100}%` }]} />
                </View>
              </>
            )}
            {start !== null && <ChunkyButton tone="yellow" label={start} onPress={() => onStart(first, answered, progress.dailyGoal)} />}
          </View>
        </View>
      )}

      {coming.length > 1 && (
        <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.label}>{`THE NEXT ${coming.length} DAYS`}</Text>
          {coming.map(({ day, plan: planned }, i) => (
            <View
              key={day}
              accessible
              accessibilityLabel={`${i === 0 ? 'Today, ' : ''}${spokenDay(day)}: ${dayTitle(planned)}`}
              style={[styles.day, i === 0 && styles.dayToday]}>
              <View style={styles.dayDate}>
                <Text style={styles.dayWeek}>{weekdayText(day)}</Text>
                <Text style={styles.dayNumber}>{dayNumber(day)}</Text>
              </View>
              <Text style={styles.dayTitle}>{dayTitle(planned)}</Text>
              {i === 0 && <Text style={styles.dayTag}>Today</Text>}
            </View>
          ))}
        </View>
      )}

      {!past && <ComingUp plan={plan} today={today} />}

      <Text style={styles.footnote}>{plan.exam === undefined ? `${planNote} ${noDateNote}` : planNote}</Text>
      <EndPlan />
    </>
  );
}

const reminderNotes = { unasked: reminderUnasked, blocked: reminderBlocked, unsupported: reminderUnsupported, failed: reminderFailed };

type IconName = ComponentProps<typeof Ionicons>['name'];
const milestoneLook: Record<'halfMock' | 'fullMock' | 'review' | 'exam', { icon: IconName; color: string; plan: DayPlan }> = {
  halfMock: { icon: 'timer', color: colors.blue, plan: { kind: 'halfMock' } },
  fullMock: { icon: 'timer', color: colors.blue, plan: { kind: 'fullMock' } },
  review: { icon: 'albums', color: colors.amber, plan: { kind: 'review' } },
  exam: { icon: 'flag', color: colors.green, plan: { kind: 'exam' } },
};

function ComingUp({ plan, today }: { plan: StudyPlan; today: string }) {
  const fixed = milestones(plan);
  const rows = (['halfMock', 'fullMock', 'review', 'exam'] as const).flatMap((kind) => {
    const day = fixed[kind];
    // A fixed day that has gone by is no longer coming up.
    return day === undefined || day < today ? [] : [{ kind, day }];
  });
  if (rows.length === 0) return null;
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.label}>COMING UP</Text>
      {rows.map(({ kind, day }) => {
        const note = milestoneNote(kind);
        const when = `${day === today ? 'Today' : shortDateText(day)}${note === null ? '' : ` · ${note}`}`;
        // Said in full and without the dot, which a screen reader may read aloud.
        const spoken = `${day === today ? 'Today' : spokenDay(day)}${note === null ? '' : `, ${note}`}`;
        return (
          <View key={kind} accessible accessibilityLabel={`${dayTitle(milestoneLook[kind].plan)}. ${spoken}`} style={styles.milestone}>
            <Ionicons name={milestoneLook[kind].icon} size={24} color={milestoneLook[kind].color} />
            <View style={styles.milestoneBody}>
              <Text style={styles.milestoneTitle}>{dayTitle(milestoneLook[kind].plan)}</Text>
              <Text style={styles.milestoneWhen}>{when}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Ending the plan takes two taps: ask, then agree. */
function EndPlan() {
  const [step, setStep] = useState<'idle' | 'confirming' | 'working' | 'failed'>('idle');
  const warning = useRef<ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (step !== 'confirming' && step !== 'failed') return;
    AccessibilityInfo.announceForAccessibility(step === 'failed' ? planEndFailed : endPlanWarning);
    // The button that was focused is gone; put focus on what replaced it.
    focusOn(warning.current);
  }, [step]);

  if (step === 'idle') return <ChunkyButton tone="plain" label="End this plan" onPress={() => setStep('confirming')} />;

  const agree = () => {
    setStep('working');
    // On success the plan is gone and this screen shows the invitation instead.
    void updateProgress((p) => endPlan(p)).then((ok) => {
      if (!ok) setStep('failed');
    });
  };

  return (
    <View style={styles.notice}>
      <Text ref={warning} accessible style={styles.noticeText}>
        {step === 'failed' ? planEndFailed : endPlanWarning}
      </Text>
      <ChunkyButton label={step === 'working' ? 'Ending' : 'Yes, end the plan'} disabled={step === 'working'} onPress={agree} />
      <ChunkyButton tone="plain" label="Keep my plan" disabled={step === 'working'} onPress={() => setStep('idle')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.xl, gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1, fontFamily: fonts.black, fontSize: 26, color: colors.ink },
  note: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.muted },
  invite: { alignItems: 'stretch', gap: space.md, paddingVertical: space.xxl },
  inviteTitle: { fontFamily: fonts.black, fontSize: 22, color: colors.ink },
  inviteText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24, color: colors.muted },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    backgroundColor: colors.green,
    borderRadius: radius.xl,
    borderBottomWidth: CARD_EDGE,
    borderBottomColor: colors.greenEdge,
    padding: space.xl,
  },
  count: { alignItems: 'center' },
  countNumber: { fontFamily: fonts.black, fontSize: 44, lineHeight: 48, color: colors.white },
  countLabel: { fontFamily: fonts.black, fontSize: 13, color: colors.onGreenSoft },
  heroBody: { flex: 1, gap: space.xs },
  heroTitle: { fontFamily: fonts.black, fontSize: 18, color: colors.white },
  heroLine: { fontFamily: fonts.bold, fontSize: 14, color: colors.onGreenSoft },
  notice: { gap: space.md, backgroundColor: colors.yellowTint, borderRadius: radius.lg, padding: space.lg },
  noticeTitle: { fontFamily: fonts.black, fontSize: 18, color: colors.yellowOnTint },
  noticeText: { fontFamily: fonts.extraBold, fontSize: 15, lineHeight: 22, color: colors.yellowOnTint },
  group: { gap: space.sm },
  label: { fontFamily: fonts.black, fontSize: 13, color: colors.muted },
  today: { gap: space.md, borderWidth: 2, borderColor: colors.borderStrong, borderRadius: radius.lg, padding: space.lg },
  todayTitle: { fontFamily: fonts.black, fontSize: 19, color: colors.ink },
  todayLine: { fontFamily: fonts.bold, fontSize: 14, color: colors.muted },
  track: { height: BAR_HEIGHT, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: BAR_HEIGHT, borderRadius: radius.pill, backgroundColor: colors.green },
  day: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  dayToday: { borderColor: colors.green, backgroundColor: colors.greenTint },
  dayDate: { width: 40, alignItems: 'center' },
  dayWeek: { fontFamily: fonts.black, fontSize: 12, color: colors.muted },
  dayNumber: { fontFamily: fonts.black, fontSize: 17, color: colors.ink },
  dayTitle: { flex: 1, fontFamily: fonts.extraBold, fontSize: 15, color: colors.ink },
  dayTag: { fontFamily: fonts.black, fontSize: 13, color: colors.greenOnTint },
  milestone: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
  },
  milestoneBody: { flex: 1 },
  milestoneTitle: { fontFamily: fonts.black, fontSize: 16, color: colors.ink },
  milestoneWhen: { fontFamily: fonts.bold, fontSize: 14, color: colors.muted },
  footnote: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' },
});
