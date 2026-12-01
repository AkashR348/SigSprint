import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SpeedRunner } from '@/components/SpeedRunner';
import { drawRound } from '@/lib/speedRound';
import { colors } from '@/theme/tokens';

export default function SpeedRunScreen() {
  const router = useRouter();
  // Each round is drawn afresh; `round` makes Play again start over.
  const [round, setRound] = useState(0);
  const [statements, setStatements] = useState(() => drawRound());
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/games'));
  return (
    <SafeAreaView style={styles.screen}>
      {/* No swipe back: leaving a game goes through Pause, and a swipe is an answer here. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <SpeedRunner
        key={round}
        statements={statements}
        onAgain={() => {
          setStatements(drawRound());
          setRound((r) => r + 1);
        }}
        onLeave={leave}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.yellow },
});
