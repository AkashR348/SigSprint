import { useRouter } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mascot } from '@/components/Mascot';
import { gamesRule, matchTile, speedTile } from '@/lib/gameText';
import { getProgressState, subscribeProgress } from '@/lib/progressStore';
import { colors, edge as edges, fonts, radius, space } from '@/theme/tokens';

export default function GamesScreen() {
  const router = useRouter();
  const state = useSyncExternalStore(subscribeProgress, getProgressState, getProgressState);
  // Bests show only from a save that was read; an unread save is not "no best yet".
  const games = state.status === 'ready' ? (state.progress.games ?? {}) : null;
  const match = matchTile(games === null ? null : games.match?.['6']);
  const speed = speedTile(games === null ? null : games.speed);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Mascot size={60} />
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={styles.title}>Games</Text>
            <Text style={styles.subtitle}>Quick rounds on drugs and sig codes</Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Match. ${match.detail}${match.best === null ? '' : `. ${match.best}`}`}
          onPress={() => router.push('/match/setup')}
          style={styles.box}>
          {({ pressed }) => (
            <>
              <View style={[styles.edge, { backgroundColor: colors.greenEdge }]} />
              <View style={[styles.face, styles.matchFace, pressed && styles.pressed]}>
                <View style={styles.tileTop}>
                  <Text style={[styles.tileTitle, { color: colors.white }]}>Match</Text>
                  {match.best !== null && <Text style={[styles.badge, styles.badgeYellow]}>{match.best}</Text>}
                </View>
                <Text style={[styles.tileBody, { color: colors.onGreenSoft }]}>{match.detail}</Text>
              </View>
            </>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Speed round. ${speed.detail}${speed.best === null ? '' : `. ${speed.best}`}`}
          onPress={() => router.push('/speed/run')}
          style={styles.box}>
          {({ pressed }) => (
            <>
              <View style={[styles.edge, { backgroundColor: colors.yellowEdge }]} />
              <View style={[styles.face, styles.speedFace, pressed && styles.pressed]}>
                <View style={styles.tileTop}>
                  <Text style={[styles.tileTitle, { color: colors.ink }]}>Speed round</Text>
                  {speed.best !== null && <Text style={[styles.badge, styles.badgeInk]}>{speed.best}</Text>}
                </View>
                <Text style={[styles.tileBody, { color: colors.ink }]}>{speed.detail}</Text>
              </View>
            </>
          )}
        </Pressable>

        <View style={styles.rule}>
          <Text style={styles.ruleTitle}>Points in games</Text>
          <Text style={styles.ruleBody}>{gamesRule}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const EDGE = edges.button;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.xl, gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  title: { fontFamily: fonts.black, fontSize: 30, color: colors.ink },
  subtitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.muted },
  box: { paddingBottom: EDGE },
  edge: { position: 'absolute', top: EDGE, bottom: 0, left: 0, right: 0, borderRadius: radius.xl },
  face: { borderRadius: radius.xl, padding: space.lg, gap: space.sm },
  matchFace: { backgroundColor: colors.green },
  speedFace: { backgroundColor: colors.yellow },
  pressed: { transform: [{ translateY: EDGE }] },
  tileTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  tileTitle: { fontFamily: fonts.black, fontSize: 26 },
  tileBody: { fontFamily: fonts.extraBold, fontSize: 16, lineHeight: 23 },
  badge: { fontFamily: fonts.black, fontSize: 14, borderRadius: radius.pill, overflow: 'hidden', paddingVertical: space.xs, paddingHorizontal: space.md },
  badgeYellow: { backgroundColor: colors.yellow, color: colors.ink },
  badgeInk: { backgroundColor: colors.ink, color: colors.white },
  rule: { backgroundColor: colors.surfaceSoft, borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  ruleTitle: { fontFamily: fonts.black, fontSize: 15, color: colors.ink },
  ruleBody: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.muted },
});
