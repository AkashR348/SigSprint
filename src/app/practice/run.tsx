import { useLocalSearchParams, useRouter } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChunkyButton } from '@/components/ChunkyButton';
import { PracticeRunner } from '@/components/PracticeRunner';
import type { Question } from '@/content/questions';
import { fromParams, pickQuestions, type TestConfig } from '@/lib/practice';
import { loadingQuestions, setupBroken } from '@/lib/practiceText';
import { usePracticePool } from '@/lib/useBank';
import { colors, fonts, space } from '@/theme/tokens';

type Leave = { onLeave: () => void; onNewTest: () => void };

function Broken({ onNewTest }: Pick<Leave, 'onNewTest'>) {
  return (
    <View style={styles.broken}>
      <Text accessibilityRole="header" style={styles.text}>{setupBroken}</Text>
      <ChunkyButton label="Back" onPress={onNewTest} />
    </View>
  );
}

function Drawn({ pool, config, ...leave }: { pool: readonly Question[]; config: TestConfig } & Leave) {
  // Drawn once, so a redraw or a download never reshuffles a test in progress.
  const [questions] = useState(() => pickQuestions(pool, config));
  if (questions.length === 0) return <Broken onNewTest={leave.onNewTest} />;
  return <PracticeRunner questions={questions} config={config} {...leave} />;
}

export default function PracticeRunScreen() {
  const router = useRouter();
  const config = fromParams(useLocalSearchParams());
  // null until the phone's copy of the bank is read; the draw waits for it, so it is made from every question there.
  const pool = usePracticePool();
  // Goes back to the setup screen if it is underneath, and opens it if it is not.
  const newTest = () => router.dismissTo('/practice/setup');

  return (
    <SafeAreaView style={styles.screen}>
      {/* No swipe back: leaving a test goes through the question the close button asks. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      {config === null ? (
        <Broken onNewTest={newTest} />
      ) : pool === null ? (
        <View style={styles.broken}>
          <Text accessibilityRole="header" style={styles.text}>{loadingQuestions}</Text>
        </View>
      ) : (
        <Drawn pool={pool} config={config} onLeave={() => router.dismissTo('/')} onNewTest={newTest} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  broken: { flex: 1, justifyContent: 'center', padding: space.xxl, gap: space.lg },
  text: { fontFamily: fonts.black, fontSize: 18, lineHeight: 26, color: colors.ink, textAlign: 'center' },
});
