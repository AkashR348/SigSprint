import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChunkyButton } from '@/components/ChunkyButton';
import { MatchRunner } from '@/components/MatchRunner';
import { MATCH_DECKS } from '@/lib/gameText';
import { drawPairs, toMatchDeck, toPairCount } from '@/lib/matchGame';
import { colors, fonts, space } from '@/theme/tokens';

export default function MatchRunScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const deck = toMatchDeck(params.deck);
  const count = toPairCount(params.pairs);
  // Each new board is drawn afresh; `round` makes Play again start over.
  const [round, setRound] = useState(0);
  const [pairs, setPairs] = useState(() => (deck !== null && count !== null ? drawPairs(deck, count) : []));
  const leave = () => (router.canDismiss() ? router.dismiss(2) : router.replace('/games'));

  if (deck === null || count === null || pairs.length !== count) {
    return (
      <SafeAreaView style={[styles.screen, styles.broken]}>
        <Text accessibilityRole="header" style={styles.text}>
          This game couldn&apos;t be set up. Go back and choose again.
        </Text>
        <ChunkyButton label="Back" onPress={() => router.dismissTo('/match/setup')} />
      </SafeAreaView>
    );
  }

  const label = MATCH_DECKS.find((d) => d.value === deck)?.label ?? '';
  return (
    <SafeAreaView style={styles.screen}>
      {/* No swipe back: leaving a game goes through Pause, and a swipe is an answer here. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <MatchRunner
        key={round}
        pairs={pairs}
        deckLabel={label}
        onAgain={() => {
          setPairs(drawPairs(deck, count));
          setRound((r) => r + 1);
        }}
        onLeave={leave}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.green },
  broken: { justifyContent: 'center', padding: space.xxl, gap: space.lg, backgroundColor: colors.surface },
  text: { fontFamily: fonts.black, fontSize: 18, lineHeight: 26, color: colors.ink, textAlign: 'center' },
});
