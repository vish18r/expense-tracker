import { useMemo } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SPRING } from '../motion';
import { useAnimationsOn } from './useMotionOn';
import { useTheme } from '../themeMode';

/**
 * Swipe-to-dismiss for a bottom sheet. Only the grab handle (SheetHandle) starts the drag,
 * so scrolling and text inputs inside the sheet are not affected.
 * Dismisses when dragged more than 120 px down or flicked down faster than 800 px/s.
 */
export function useSheetDrag(onDismiss: () => void) {
  const dragY = useSharedValue(0);
  const animate = useAnimationsOn();
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(8)
        .onUpdate((e) => {
          // Pulling up is resisted; pulling down moves the sheet with the finger.
          dragY.value = e.translationY > 0 ? e.translationY : e.translationY * 0.2;
        })
        .onEnd((e) => {
          if (dragY.value > 120 || e.velocityY > 800) {
            runOnJS(onDismiss)();
          } else {
            dragY.value = animate ? withSpring(0, SPRING.snappy) : 0;
          }
        }),
    [onDismiss, animate, dragY],
  );
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: dragY.value }] }));
  return { gesture, style };
}

/** Grab bar at the top of a sheet. Drag it to dismiss; the rest of the sheet keeps normal touch. */
export function SheetHandle({ gesture, color }: { gesture: ReturnType<typeof Gesture.Pan>; color?: string }) {
  const theme = useTheme();
  return (
    <GestureDetector gesture={gesture}>
      <View accessibilityLabel="Drag to close" style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 2 }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: color ?? theme.border }} />
      </View>
    </GestureDetector>
  );
}
