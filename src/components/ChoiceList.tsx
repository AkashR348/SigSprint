import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, minTouch, radius, space } from '@/theme/tokens';

type Props<T extends string> = {
  label: string;
  options: readonly { value: T; label: string; detail: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** A choice of one from a few, one per row, for options too long to sit side by side. */
export function ChoiceList<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.list}>
        {options.map((option) => {
          const on = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={`${label}, ${option.label}. ${option.detail}`}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => onChange(option.value)}
              style={[styles.option, on && styles.optionOn]}>
              <View style={[styles.dot, on && styles.dotOn]}>{on && <View style={styles.dotFill} />}</View>
              <View style={styles.text}>
                <Text style={styles.title}>{option.label}</Text>
                <Text style={styles.detail}>{option.detail}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  label: { fontFamily: fonts.black, fontSize: 13, color: colors.muted },
  list: { gap: space.sm },
  option: {
    minHeight: minTouch + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  optionOn: { borderColor: colors.green, backgroundColor: colors.greenTint },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderColor: colors.green },
  dotFill: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },
  text: { flex: 1 },
  title: { fontFamily: fonts.black, fontSize: 17, color: colors.ink },
  detail: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.muted },
});
