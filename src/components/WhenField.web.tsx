import { Ionicons } from '@expo/vector-icons';
import { createElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { dayKey, dayStart, isDayKey } from '@/lib/days';
import { colors, fonts, minTouch, radius, space } from '@/theme/tokens';

import type { WhenFieldProps } from './WhenField';

const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** The browser has no phone picker, so the row holds the browser's own date or time input. */
export function WhenField({ mode, label, text, detail, icon, value, min, max, action, onChange }: WhenFieldProps) {
  const read = (typed: string) => {
    if (mode === 'date') {
      if (isDayKey(typed)) onChange(dayStart(typed));
      return;
    }
    const m = /^(\d{2}):(\d{2})$/.exec(typed);
    if (m === null) return;
    const next = new Date(value);
    next.setHours(Number(m[1]), Number(m[2]), 0, 0);
    onChange(next);
  };

  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={24} color={colors.green} />
      <View style={styles.words}>
        <Text style={styles.text}>{action === 'Choose' ? text : (detail ?? text)}</Text>
      </View>
      {createElement('input', {
        type: mode,
        'aria-label': label,
        // Empty until a value is chosen, so the browser does not show one nobody picked.
        value: action === 'Choose' ? '' : mode === 'date' ? dayKey(value) : clock(value),
        min: mode === 'date' && min ? dayKey(min) : undefined,
        max: mode === 'date' && max ? dayKey(max) : undefined,
        onChange: (event: { target: { value: string } }) => read(event.target.value),
        style: { minHeight: minTouch, fontFamily: fonts.black, fontSize: 16, color: colors.ink, border: `2px solid ${colors.borderStrong}`, borderRadius: radius.md, padding: `0 ${space.sm}px` },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouch + space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
  },
  words: { flex: 1 },
  text: { fontFamily: fonts.black, fontSize: 16, color: colors.ink },
});
