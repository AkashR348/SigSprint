import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChunkyButton } from '@/components/ChunkyButton';
import { Mascot } from '@/components/Mascot';
import { SourceLink } from '@/components/SourceLink';
import type { Source } from '@/content/questions';
import { colors, fonts, radius, space } from '@/theme/tokens';

export type Stat = { label: string; value: string; spoken?: string; good?: boolean };
export type ResultRow = { key: string; text: string; detail?: string; source: Source };

type Props = {
  title: string;
  // A line under the title, such as a new best; null while it is not known.
  badge: string | null;
  stats: readonly Stat[];
  notes: readonly string[];
  listTitle: string;
  rows: readonly ResultRow[];
  onAgain: () => void;
  onDone: () => void;
};

/** The end of a game: the numbers, what to look at again, and where each fact was read. */
export function GameResults({ title, badge, stats, notes, listTitle, rows, onAgain, onDone }: Props) {
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <Mascot size={84} />
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {badge !== null && (
            <Text accessibilityLiveRegion="polite" style={styles.badge}>
              {badge}
            </Text>
          )}
        </View>
        <View style={styles.stats}>
          {stats.map((s) => (
            <View
              key={s.label}
              accessible
              accessibilityLabel={`${s.label}, ${s.spoken ?? s.value}`}
              style={[styles.stat, s.good && styles.statGood]}>
              <Text style={[styles.statValue, s.good && styles.statValueGood]}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
        {notes.map((n) => (
          <Text key={n} accessibilityLiveRegion="polite" style={styles.note}>
            {n}
          </Text>
        ))}
        {rows.length > 0 && (
          <View style={styles.list}>
            <Text accessibilityRole="header" style={styles.listTitle}>
              {listTitle.toUpperCase()}
            </Text>
            {rows.map((r) => (
              <View key={r.key} style={styles.row}>
                <Text style={styles.rowText}>{r.text}</Text>
                {r.detail !== undefined && <Text style={styles.rowDetail}>{r.detail}</Text>}
                <SourceLink source={r.source} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <ChunkyButton label="Play again" onPress={onAgain} />
        <ChunkyButton tone="plain" label="Back to games" onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.xl, gap: space.lg },
  top: { alignItems: 'center', gap: space.sm },
  title: { fontFamily: fonts.black, fontSize: 28, color: colors.ink, textAlign: 'center' },
  badge: {
    fontFamily: fonts.black,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.yellow,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingVertical: space.xs,
    paddingHorizontal: space.lg,
  },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, alignItems: 'center', backgroundColor: colors.surfaceSoft, borderRadius: radius.lg, padding: space.md },
  statGood: { backgroundColor: colors.greenTint },
  statValue: { fontFamily: fonts.black, fontSize: 26, color: colors.ink, fontVariant: ['tabular-nums'] },
  statValueGood: { color: colors.greenOnTint },
  statLabel: { fontFamily: fonts.extraBold, fontSize: 14, color: colors.muted },
  note: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  list: { gap: space.sm },
  listTitle: { fontFamily: fonts.black, fontSize: 14, color: colors.muted },
  row: { borderBottomWidth: 2, borderBottomColor: colors.surfaceSoft, paddingVertical: space.sm },
  rowText: { fontFamily: fonts.black, fontSize: 16, lineHeight: 22, color: colors.ink },
  rowDetail: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.ink },
  footer: { padding: space.xl, paddingTop: space.md, gap: space.sm },
});
