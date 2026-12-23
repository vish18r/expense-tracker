import {lineHeight,scale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { useEffect } from 'react';
import { useWindowDimensions, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SPRING } from '../motion';
import { useAnimationsOn } from './useMotionOn';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Odometer-style amount: each digit rolls to its new value with a spring. Symbols and commas stay put. */
export default function RollingAmount({ text, style }: { text: string; style: StyleProp<TextStyle> }) {
  const {fontScale}=useWindowDimensions();
  if(fontScale>1.05||text.length>11)return <Text adjustsFontSizeToFit numberOfLines={1} style={[style,{flex:1,minWidth:0,textAlign:"right",fontVariant:["tabular-nums"]}]}>{text}</Text>;
  const flat = StyleSheet.flatten(style) ?? {};
  const lh = lineHeight(flat.fontSize ?? scale.display);
  return (
    <View accessible accessibilityLabel={text} style={styles.row}>
      {text.split('').map((ch, i) =>
        /[0-9]/.test(ch) ? (
          <Digit key={i} d={Number(ch)} lh={lh} style={style} />
        ) : (
          <Text key={i} style={[style, { height: lh, lineHeight: lh }]}>{ch}</Text>
        ),
      )}
    </View>
  );
}

function Digit({ d, lh, style }: { d: number; lh: number; style: StyleProp<TextStyle> }) {
  const on = useAnimationsOn();
  const y = useSharedValue(-d * lh);
  useEffect(() => {
    y.value = on ? withSpring(-d * lh, SPRING.gentle) : -d * lh;
  }, [d, lh, on, y]);
  const column = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ height: lh, overflow: 'hidden' }}>
      <Animated.View style={column}>
        {DIGITS.map((n) => (
          <Text key={n} style={[style, { height: lh, lineHeight: lh, fontVariant: ['tabular-nums'] }]}>{n}</Text>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex:1,justifyContent:'flex-end',flexDirection: 'row', alignItems: 'flex-start' },
});
