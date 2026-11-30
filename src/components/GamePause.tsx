import { type ComponentRef, useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';

import { ChunkyButton } from '@/components/ChunkyButton';
import { gameLeaveNotice } from '@/lib/gameText';
import { colors, fonts, radius, space } from '@/theme/tokens';

type Props = { unsaved: number; saving: boolean; onResume: () => void; onLeave: () => void };

/** Shown in place of the board while a game is paused, so the clock and the board both wait. */
export function GamePause({ unsaved, saving, onResume, onLeave }: Props) {
  const title = useRef<ComponentRef<typeof Text>>(null);
  // The panel replaces what had focus, so say it and move a screen reader to it.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('Paused');
    if (Platform.OS !== 'web' && title.current) AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
  }, []);
  return (
    <View style={styles.panel}>
      <Text ref={title} accessibilityRole="header" style={styles.title}>
        Paused
      </Text>
      <Text style={styles.body}>The clock has stopped. {gameLeaveNotice(unsaved, saving)}</Text>
      <ChunkyButton label="Keep playing" onPress={onResume} />
      <ChunkyButton tone="plain" label="Leave game" onPress={onLeave} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, justifyContent: 'center', gap: space.md, padding: space.xl, backgroundColor: colors.surface, borderRadius: radius.xl },
  title: { fontFamily: fonts.black, fontSize: 24, color: colors.ink, textAlign: 'center' },
  body: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24, color: colors.ink, textAlign: 'center' },
});
