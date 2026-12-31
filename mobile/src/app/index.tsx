import {scale as typeScale} from '../typography';
import { AnimatedAppText } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {DURATION as timings} from '../motion';
import { withScreen } from '../ui/Screen';
import { useEffect } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useAnimationsOn } from '../ui/useMotionOn';
import { getToken } from '../api/client';
import { nextRouteAfterLogin } from '../afterLogin';
import { hasSeenOnboarding } from '../onboarding';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { CoinMark } from '../ui/Logo';
import { DURATION } from '../ui/motion';
import { APP_NAME } from '../brand';

function LaunchGate() {
  const styles = useStyles(makeStyles);
  const reduce = !useAnimationsOn();
  const coin = useSharedValue(0);
  const name = useSharedValue(0);
  const nameFont = '600' as const;

  useEffect(() => {
    let cancelled = false;
    const go = async () => {
      const loggedIn = await getToken();
      const seen = loggedIn ? true : await hasSeenOnboarding();
      if (cancelled) return;
      const route = loggedIn ? await nextRouteAfterLogin(loggedIn) : seen ? '/login' : '/onboarding';
      const current = await getToken();
      if (!cancelled && (current === loggedIn || !current)) router.replace(current ? route : loggedIn ? '/login' : route);
    };

    const check = () => {
      void go().catch(() => {
        if (cancelled) return;
        Alert.alert('Unable to open your account', 'Check your connection and try again.', [
          {text:'Try again',onPress:()=>{if(!cancelled)check();}},
          {text:'Go to login',onPress:()=>{if(!cancelled)router.replace('/login');}},
        ], {cancelable:false});
      });
    };
    check();
    return () => { cancelled=true; };
  }, []);

  useEffect(() => {
    if (reduce) {
      coin.value = 1;
      name.value = 1;
      return;
    }

    coin.value = withTiming(1, { duration: DURATION.splash, easing: Easing.out(Easing.cubic) });
    name.value = withDelay(90, withTiming(1, { duration: timings.pulse, reduceMotion: ReduceMotion.System }));
    return () => {
      cancelAnimation(coin);
      cancelAnimation(name);
    };
  }, [reduce, coin, name]);

  const coinStyle = useAnimatedStyle(() => ({
    opacity: coin.value,
    transform: [{ scale: 0.4 + 0.6 * coin.value }],
  }));
  const nameStyle = useAnimatedStyle(() => ({
    opacity: name.value,
    transform: [{ translateY: (1 - name.value) * 12 }],
  }));

  return (
    <View style={styles.screen}>
      <Animated.View style={coinStyle}>
        <CoinMark size={200} />
      </Animated.View>
      <AnimatedAppText style={[styles.name, { fontWeight: nameFont }, nameStyle]}>{APP_NAME}</AnimatedAppText>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
  name: { color: colors.textPrimary, fontSize: typeScale.title, marginTop: space.md, letterSpacing: 0.5 },
});

export default withScreen(LaunchGate, { top:true, bottom:true });
