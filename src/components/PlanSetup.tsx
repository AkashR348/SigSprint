import { Ionicons } from '@expo/vector-icons';
import { useState, useSyncExternalStore } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChunkyButton } from '@/components/ChunkyButton';
import { IconButton } from '@/components/IconButton';
import { SaveNotice } from '@/components/SaveNotice';
import { WhenField } from '@/components/WhenField';
import { addDays, dayKey, dayStart, daysBetween } from '@/lib/days';
import { MAX_PLAN_DAYS, PLAN_MINUTES, type PlanMinutes, type StudyPlan } from '@/lib/planSave';
import {
  awayText,
  dateText,
  minutesNote,
  needDate,
  planSaveFailed,
  reminderBlocked,
  reminderFailed,
  reminderRule,
  reminderUnsupported,
  spokenDate,
  timeText,
} from '@/lib/planText';
import { getProgressState, subscribeProgress, updateProgress } from '@/lib/progressStore';
import { askForReminders } from '@/lib/reminder';
import { examDayAllowed, savePlan } from '@/lib/studyPlan';
import { useAnnounce } from '@/lib/useAnnounce';
import { colors, fonts, minTouch, radius, space } from '@/theme/tokens';

const DEFAULT_MINUTES: PlanMinutes = 20;
const DEFAULT_REMIND = 19 * 60;
// Where the date picker opens before a date is chosen.
const FIRST_OFFER_DAYS = 30;

type Props = { onBack: () => void; onSaved: () => void };

/** The study plan's form: exam date, minutes a day and the reminder. */
export function PlanSetup({ onBack, onSaved }: Props) {
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={onBack} />
          <Text accessibilityRole="header" style={styles.title}>Your study plan</Text>
        </View>
        {state.status === 'loading' && <Text style={styles.note}>Loading your plan</Text>}
        {state.status === 'unavailable' && <SaveNotice reason={state.reason} />}
        {state.status === 'ready' && <PlanForm plan={state.progress.plan} onSaved={onSaved} />}
      </ScrollView>
    </SafeAreaView>
  );
}

type Blocked = 'blocked' | 'unsupported' | 'failed' | null;
const blockedText = { blocked: reminderBlocked, unsupported: reminderUnsupported, failed: reminderFailed };

function PlanForm({ plan, onSaved }: { plan: StudyPlan | undefined; onSaved: () => void }) {
  const today = dayKey(new Date());
  // An exam date that has passed is not kept; the student picks a new one. Today's is, so exam day can still be edited.
  const [exam, setExam] = useState(plan?.exam !== undefined && plan.exam >= today ? plan.exam : undefined);
  const [noDate, setNoDate] = useState(plan !== undefined && plan.exam === undefined);
  const [minutes, setMinutes] = useState<PlanMinutes>(plan?.minutes ?? DEFAULT_MINUTES);
  const [remindOn, setRemindOn] = useState(plan?.remind !== undefined);
  const [remind, setRemind] = useState(plan?.remind ?? DEFAULT_REMIND);
  const [blocked, setBlocked] = useState<Blocked>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const blockedNote = blocked === null ? null : blockedText[blocked];
  useAnnounce(blockedNote);
  useAnnounce(failed ? planSaveFailed : null);

  const toggleReminder = (on: boolean) => {
    setBlocked(null);
    if (!on) return setRemindOn(false);
    // The phone is asked only now, when the reminder is wanted.
    void askForReminders().then((answer) => {
      if (answer === 'allowed') setRemindOn(true);
      else setBlocked(answer);
    });
  };

  const canSave = noDate || exam !== undefined;
  const save = () => {
    setSaving(true);
    setFailed(false);
    const choice = { minutes, exam: noDate ? undefined : exam, remind: remindOn ? remind : undefined };
    void updateProgress((p) => savePlan(p, choice, dayKey(new Date()))).then((ok) => {
      setSaving(false);
      if (ok) onSaved();
      else setFailed(true);
    });
  };

  const remindAt = dayStart(today);
  remindAt.setHours(Math.floor(remind / 60), remind % 60, 0, 0);

  return (
    <>
      <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.label}>EXAM DATE</Text>
        {!noDate && (
          <WhenField
            mode="date"
            label="Exam date"
            icon="calendar"
            text={exam === undefined ? 'Pick your exam date' : dateText(exam)}
            spoken={exam === undefined ? 'not chosen' : spokenDate(exam)}
            detail={exam === undefined ? undefined : exam === today ? 'Today' : awayText(daysBetween(today, exam))}
            value={dayStart(exam ?? addDays(today, FIRST_OFFER_DAYS))}
            min={dayStart(addDays(today, 1))}
            max={dayStart(addDays(today, MAX_PLAN_DAYS))}
            action={exam === undefined ? 'Choose' : 'Change'}
            onChange={(picked) => {
              const day = dayKey(picked);
              if (examDayAllowed(day, today)) setExam(day);
            }}
          />
        )}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="I don't have a date yet"
          accessibilityState={{ checked: noDate }}
          aria-checked={noDate}
          onPress={() => setNoDate(!noDate)}
          style={styles.check}>
          <View style={[styles.box, noDate && styles.boxOn]}>{noDate && <Ionicons name="checkmark" size={18} color={colors.white} />}</View>
          <Text style={styles.checkText}>{"I don't have a date yet"}</Text>
        </Pressable>
      </View>

      <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.label}>MINUTES A DAY</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Minutes a day" style={styles.counts}>
          {PLAN_MINUTES.map((n) => {
            const on = n === minutes;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={`${n} minutes a day`}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => setMinutes(n)}
                style={[styles.count, on && styles.countOn]}>
                <Text style={[styles.countText, on && styles.countTextOn]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.note}>{minutesNote(minutes)}</Text>
      </View>

      <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.label}>DAILY REMINDER</Text>
        <View style={styles.switchRow}>
          <Ionicons name="notifications" size={24} color={colors.amber} />
          {/* The switch carries the same words as its label, so a screen reader skips these. */}
          <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.switchText}>
            Remind me to study
          </Text>
          <Switch
            accessibilityLabel="Remind me to study"
            value={remindOn}
            onValueChange={toggleReminder}
            trackColor={{ false: colors.borderStrong, true: colors.green }}
            thumbColor={colors.white}
          />
        </View>
        {remindOn && (
          <WhenField
            mode="time"
            label="Reminder time"
            icon="time"
            text={timeText(remind)}
            value={remindAt}
            action="Change"
            onChange={(picked) => setRemind(picked.getHours() * 60 + picked.getMinutes())}
          />
        )}
        {blocked !== null && (
          <View style={styles.notice}>
            <Text accessibilityLiveRegion="polite" style={styles.noticeText}>{blockedNote}</Text>
            {blocked === 'blocked' && <ChunkyButton tone="plain" label="Open settings" onPress={() => void Linking.openSettings()} />}
          </View>
        )}
        <Text style={styles.note}>{reminderRule}</Text>
      </View>

      {!canSave && <Text style={styles.note}>{needDate}</Text>}
      {failed && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {planSaveFailed}
        </Text>
      )}
      <ChunkyButton label={saving ? 'Saving' : 'Save my plan'} disabled={!canSave || saving} onPress={save} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.xl, gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1, fontFamily: fonts.black, fontSize: 26, color: colors.ink },
  group: { gap: space.sm },
  label: { fontFamily: fonts.black, fontSize: 13, color: colors.muted },
  note: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.muted },
  error: { fontFamily: fonts.extraBold, fontSize: 15, lineHeight: 22, color: colors.red },
  check: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: space.md },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.green, borderColor: colors.green },
  checkText: { flex: 1, fontFamily: fonts.extraBold, fontSize: 15, color: colors.ink },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  count: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: minTouch + space.xs,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countOn: { backgroundColor: colors.green, borderColor: colors.green },
  countText: { fontFamily: fonts.black, fontSize: 17, color: colors.ink },
  countTextOn: { color: colors.white },
  switchRow: {
    minHeight: minTouch + space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
  },
  switchText: { flex: 1, fontFamily: fonts.black, fontSize: 17, color: colors.ink },
  notice: { gap: space.md, backgroundColor: colors.yellowTint, borderRadius: radius.lg, padding: space.lg },
  noticeText: { fontFamily: fonts.extraBold, fontSize: 15, lineHeight: 22, color: colors.yellowOnTint },
});
