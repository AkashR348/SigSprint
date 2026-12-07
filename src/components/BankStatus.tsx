import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { starterQuestions } from '@/content/starterQuestions';
import { bankLine, type BankLine } from '@/lib/bankText';
import { dayKey } from '@/lib/progress';
import { useAnnounce } from '@/lib/useAnnounce';
import { useBank } from '@/lib/useBank';
import { colors, fonts, radius, space } from '@/theme/tokens';

// Each tone's text on its tint is a pair already in the tokens.
const looks: Record<BankLine['tone'], { icon: keyof typeof Ionicons.glyphMap; back: string; ink: string }> = {
  ok: { icon: 'checkmark-circle', back: colors.greenTint, ink: colors.greenOnTint },
  busy: { icon: 'download-outline', back: colors.blueTint, ink: colors.blueOnTint },
  warn: { icon: 'cloud-offline-outline', back: colors.yellowTint, ink: colors.yellowOnTint },
};

/** How many questions are on the phone and whether the bank was reached, in one line. */
export function BankStatus() {
  const line = bankLine(useBank(), starterQuestions.length, dayKey(new Date()));
  useAnnounce(line?.text ?? null);
  if (line === null) return null;
  const look = looks[line.tone];
  return (
    <View style={[styles.line, { backgroundColor: look.back }]}>
      <Ionicons name={look.icon} size={18} color={look.ink} />
      <Text accessibilityLiveRegion="polite" style={[styles.text, { color: look.ink }]}>
        {line.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  text: { flex: 1, fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
});
