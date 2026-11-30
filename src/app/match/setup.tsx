import { useRouter } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoiceList } from '@/components/ChoiceList';
import { ChunkyButton } from '@/components/ChunkyButton';
import { IconButton } from '@/components/IconButton';
import { Segmented } from '@/components/Segmented';
import { MATCH_DECKS, matchBestLine, matchDeckIntro, matchRule } from '@/lib/gameText';
import { deckPairs, PAIR_COUNTS, type MatchDeck } from '@/lib/matchGame';
import { getProgressState, subscribeProgress } from '@/lib/progressStore';
import { colors, fonts, space } from '@/theme/tokens';

const SIZES = PAIR_COUNTS.map((n) => ({ value: String(n) as '4' | '6' | '8', label: String(n) }));

export default function MatchSetupScreen() {
  const router = useRouter();
  const [deck, setDeck] = useState<MatchDeck>('names');
  const [size, setSize] = useState<'4' | '6' | '8'>('6');
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);
  const best = matchBestLine(state.status, state.status === 'ready' ? state.progress.games?.match?.[size] : undefined, Number(size));

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <Text accessibilityRole="header" style={styles.title}>Match</Text>
        </View>
        <ChoiceList
          label="What to match"
          options={MATCH_DECKS.map((d) => ({ ...d, detail: matchDeckIntro(d.value, deckPairs(d.value).length) }))}
          value={deck}
          onChange={setDeck}
        />
        <View style={styles.row}>
          <Segmented label="Pairs on the board" options={SIZES} value={size} onChange={setSize} />
        </View>
        <View style={styles.rule}>
          <Text style={styles.ruleTitle}>How it works</Text>
          <Text style={styles.ruleBody}>{matchRule}</Text>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {best !== null && <Text style={styles.summary}>{best}</Text>}
        <ChunkyButton label="Start match" onPress={() => router.push({ pathname: '/match/run', params: { deck, pairs: size } })} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.xl, gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { fontFamily: fonts.black, fontSize: 26, color: colors.ink },
  row: { flexDirection: 'row' },
  rule: { backgroundColor: colors.yellowTint, borderRadius: 18, padding: space.lg, gap: space.xs },
  ruleTitle: { fontFamily: fonts.black, fontSize: 15, color: colors.yellowOnTint },
  ruleBody: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.yellowOnTint },
  footer: { padding: space.xl, paddingTop: space.md, gap: space.sm },
  summary: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
});
