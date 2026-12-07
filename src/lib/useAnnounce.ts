import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Says a status line when it appears or changes, on iOS only: iOS ignores live regions, and Android and web read them already.
 * With `changesOnly`, the first text is not said: it was there when the screen opened, as a live region's first content is not.
 */
export function useAnnounce(text: string | null, changesOnly = false) {
  const shown = useRef(false);
  useEffect(() => {
    if (text === null) return;
    const first = !shown.current;
    shown.current = true;
    if (changesOnly && first) return;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [text, changesOnly]);
}
