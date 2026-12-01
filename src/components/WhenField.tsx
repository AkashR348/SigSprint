import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ChunkyButton } from '@/components/ChunkyButton';
import { colors, fonts, minTouch, radius, space } from '@/theme/tokens';

export type WhenFieldProps = {
  mode: 'date' | 'time';
  // `label` names the field for a screen reader; `text` is the value as shown, and `spoken` as said.
  label: string;
  text: string;
  spoken?: string;
  detail?: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  // The value the picker opens on.
  value: Date;
  min?: Date;
  max?: Date;
  // `Choose` before there is a value, `Change` after.
  action: 'Choose' | 'Change';
  onChange: (value: Date) => void;
};

/** A date or a time, shown as a row that opens the phone's own picker. */
export function WhenField({ mode, label, text, spoken, detail, icon, value, min, max, action, onChange }: WhenFieldProps) {
  // iOS draws its picker in the page; Android opens a dialog.
  const [open, setOpen] = useState(false);

  const press = () => {
    if (Platform.OS !== 'android') {
      // The picker opens showing `value`, so with nothing chosen yet that becomes the choice.
      if (!open && action === 'Choose') onChange(value);
      return setOpen(!open);
    }
    DateTimePickerAndroid.open({ value, mode, minimumDate: min, maximumDate: max, is24Hour: false, onValueChange: (_event, picked) => onChange(picked) });
  };

  return (
    <View style={styles.group}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${spoken ?? text}. ${action}`}
        accessibilityState={Platform.OS === 'android' ? undefined : { expanded: open }}
        onPress={press}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Ionicons name={icon} size={24} color={colors.green} />
        <View style={styles.words}>
          <Text style={styles.text}>{text}</Text>
          {detail !== undefined && <Text style={styles.detail}>{detail}</Text>}
        </View>
        <Text style={styles.action}>{action}</Text>
      </Pressable>
      {open && Platform.OS !== 'android' && (
        <View style={styles.picker}>
          <DateTimePicker
            accessibilityLabel={label}
            value={value}
            mode={mode}
            display={mode === 'date' ? 'inline' : 'spinner'}
            minimumDate={min}
            maximumDate={max}
            accentColor={colors.green}
            themeVariant="light"
            onValueChange={(_event, picked) => onChange(picked)}
          />
          <ChunkyButton tone="plain" label="Done" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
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
  pressed: { backgroundColor: colors.surfaceSoft },
  words: { flex: 1 },
  text: { fontFamily: fonts.black, fontSize: 17, color: colors.ink },
  detail: { fontFamily: fonts.bold, fontSize: 14, color: colors.muted },
  action: { fontFamily: fonts.black, fontSize: 15, color: colors.greenOnTint },
  picker: { gap: space.sm, borderWidth: 2, borderColor: colors.border, borderRadius: radius.lg, padding: space.md },
});
