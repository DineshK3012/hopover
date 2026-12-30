import { useCallback, type RefObject } from 'react';
import { Keyboard } from 'react-native';

/**
 * onFocus for a field near the bottom of a scrolling screen: once the keyboard is up (and the screen has
 * shrunk), scroll to the end so the field shows above it.
 */
export function useScrollToEndOnKeyboard(scroll: RefObject<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>) {
  return useCallback(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => { sub.remove(); scroll.current?.scrollToEnd({ animated: true }); });
    setTimeout(() => sub.remove(), 1500);
  }, [scroll]);
}
