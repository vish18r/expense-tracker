import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {useAnimationsOn} from '../ui/useMotionOn';
import { withScreen } from '../ui/Screen';
import { useRef, useState } from 'react';
import { FlatList, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle,  useSharedValue, withTiming } from 'react-native-reanimated';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';
import Button from '../components/Button';
import { markOnboardingSeen } from '../onboarding';
import { LogoHorizontal } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

type Slide = { key: string; icon: keyof typeof Ionicons.glyphMap; title: string; text: string };

const SLIDES: Slide[] = [
  { key: 'track', icon: 'receipt-outline', title: 'Track spending', text: 'Add an expense in seconds, import from messages, and see where every rupee goes.' },
  { key: 'plan', icon: 'wallet-outline', title: 'Plan budgets', text: 'Set a monthly limit for each category and get a heads-up before you overspend.' },
  { key: 'goals', icon: 'trending-up-outline', title: 'Reach savings goals', text: 'Watch your savings grow with clear insights and friendly nudges along the way.' },
];

function Dot({ index, scrollX, width }: { index: number; scrollX: { value: number }; width: number }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const reduce = !useAnimationsOn();
  const style = useAnimatedStyle(() => {
    const active = Math.abs(scrollX.value / width - index) < 0.5;
    return {
      width: withTiming(active ? 26 : 8, { duration: reduce ? 0 : 200 }),
      backgroundColor: active ? colors.primary : colors.primaryStrongTint,
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

function OnboardingScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const { deleted } = useLocalSearchParams<{ deleted?: string }>();
  const [bannerVisible, setBannerVisible] = useState(deleted === '1');
  const listRef = useRef<FlatList<Slide>>(null);
  const scrollX = useSharedValue(0);
  const [page, setPage] = useState(0);
  const titleFont = '700' as const;
  const regularFont = '400' as const;
  const semiFont = '600' as const;

  const goTo = async (path: '/login' | '/signup') => {
    await markOnboardingSeen();
    router.replace(path);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    scrollX.value = x;
    const p = Math.round(x / width);
    if (p !== page) setPage(p);
  };

  const next = () => {
    haptic.light();
    if (page < SLIDES.length - 1) {
      listRef.current?.scrollToIndex({ index: page + 1, animated: true });
    } else {
      goTo('/signup');
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {bannerVisible ? (
        <PressableScale
          accessibilityRole="alert"
          accessibilityLabel="Your account and data have been deleted. Tap to dismiss."
          onPress={() => setBannerVisible(false)}
          style={styles.deletedBanner}
        >
          <Text style={styles.deletedBannerText}>Your account and data have been deleted.</Text>
        </PressableScale>
      ) : null}
      <PressableScale
        onPress={() => goTo('/login')}
        style={styles.skip}
        accessibilityRole="button"
        accessibilityLabel="Skip onboarding"
      >
        <Text style={[styles.skipText, { fontWeight: semiFont }]}>Skip</Text>
      </PressableScale>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index }) => (
          <View style={[styles.slide, { width }]}>
            <View style={styles.logoSlot}>{index === 0 ? <LogoHorizontal height={110} /> : null}</View>
            <Stagger index={0}>
              <View style={styles.iconCircle}>
                <Ionicons name={item.icon} size={64} color={colors.primary} />
              </View>
            </Stagger>
            <Stagger index={1}>
              <Text style={[styles.title, { fontWeight: titleFont }]}>{item.title}</Text>
              <Text style={[styles.text, { fontWeight: regularFont }]}>{item.text}</Text>
            </Stagger>
          </View>
        )}
      />

      <View style={styles.dots} accessibilityElementsHidden>
        {SLIDES.map((s, i) => (
          <Dot key={s.key} index={i} scrollX={scrollX} width={width} />
        ))}
      </View>

      <View style={styles.actions}>
        <Button label={page === SLIDES.length - 1 ? 'Get Started' : 'Next'} onPress={next} variant="solid" />
        <Button label="I already have an account" onPress={() => goTo('/login')} variant="ghost" />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  deletedBanner: { marginHorizontal: 20, marginTop: space.xs, minHeight: 44, borderRadius: 16, backgroundColor: colors.incomePale, paddingHorizontal: 20, justifyContent: 'center' },
  deletedBannerText: { color: colors.textPrimary, fontSize: typeScale.body, fontWeight: fonts.semiBold },
  screen: { flex: 1, backgroundColor: colors.background },
  skip: { position: 'absolute', top: 48, right: 12, zIndex: 2, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  skipText: { color: colors.textSecondary, fontSize: typeScale.body },
  slide: { flex: 1, alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.md },
  logoSlot: { height: 120, justifyContent: 'center', marginTop: space.sm },
  iconCircle: {
    width: 160,
    height: 160,
    borderRadius: 40,
    backgroundColor: colors.primaryPale,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
    alignSelf: 'center',
  },
  title: { fontSize: typeScale.title, color: colors.textPrimary, textAlign: 'center', marginTop: space.xl },
  text: { fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', marginTop: 12, lineHeight: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs, marginVertical: space.md },
  dot: { height: 8, borderRadius: 4 },
  actions: { paddingHorizontal: 20, paddingBottom: space.sm, gap: space.xs },
});

export default withScreen(OnboardingScreen);
