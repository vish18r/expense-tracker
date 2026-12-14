import { useRef, useState } from 'react';
import { FlatList, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '../theme/colors';
import { useFontFamily } from '../theme/FontContext';
import { markOnboardingSeen } from '../onboarding';
import { LogoHorizontal } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

type Slide = { key: string; icon: keyof typeof Ionicons.glyphMap; title: string; text: string };

const SLIDES: Slide[] = [
  { key: 'track', icon: 'receipt-outline', title: 'Track spending', text: 'Add an expense in seconds, import from SMS, and see where every rupee goes.' },
  { key: 'plan', icon: 'wallet-outline', title: 'Plan budgets', text: 'Set a monthly limit for each category and get a heads-up before you overspend.' },
  { key: 'goals', icon: 'trending-up-outline', title: 'Reach savings goals', text: 'Watch your savings grow with clear insights and friendly nudges along the way.' },
];

function Dot({ index, scrollX, width }: { index: number; scrollX: { value: number }; width: number }) {
  const reduce = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const active = Math.abs(scrollX.value / width - index) < 0.5;
    return {
      width: withTiming(active ? 26 : 8, { duration: reduce ? 0 : 200 }),
      backgroundColor: active ? colors.primary : colors.primaryStrongTint,
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { deleted } = useLocalSearchParams<{ deleted?: string }>();
  const [bannerVisible, setBannerVisible] = useState(deleted === '1');
  const listRef = useRef<FlatList<Slide>>(null);
  const scrollX = useSharedValue(0);
  const [page, setPage] = useState(0);
  const titleFont = useFontFamily('Poppins_700Bold');
  const regularFont = useFontFamily('Poppins_400Regular');
  const semiFont = useFontFamily('Poppins_600SemiBold');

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
        <Text style={[styles.skipText, { fontFamily: semiFont }]}>Skip</Text>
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
              <Text style={[styles.title, { fontFamily: titleFont }]}>{item.title}</Text>
              <Text style={[styles.text, { fontFamily: regularFont }]}>{item.text}</Text>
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
        <PressableScale onPress={next} style={styles.primaryBtn} accessibilityRole="button">
          <Text style={[styles.primaryText, { fontFamily: semiFont }]}>
            {page === SLIDES.length - 1 ? 'Get Started' : 'Next'}
          </Text>
          <Ionicons name="arrow-forward" size={18} color={colors.white} />
        </PressableScale>
        <PressableScale onPress={() => goTo('/login')} style={styles.secondaryBtn} accessibilityRole="button">
          <Text style={[styles.secondaryText, { fontFamily: semiFont }]}>I already have an account</Text>
        </PressableScale>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  deletedBanner: { marginHorizontal: 16, marginTop: 8, minHeight: 44, borderRadius: 12, backgroundColor: colors.incomePale, paddingHorizontal: 14, justifyContent: 'center' },
  deletedBannerText: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.ink },
  skip: { position: 'absolute', top: 48, right: 12, zIndex: 2, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  skipText: { color: colors.inkMuted, fontSize: 14 },
  slide: { flex: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: 24 },
  logoSlot: { height: 120, justifyContent: 'center', marginTop: 16 },
  iconCircle: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: colors.inkSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    alignSelf: 'center',
  },
  title: { fontSize: 26, color: colors.inkText, textAlign: 'center', marginTop: 32 },
  text: { fontSize: 15, color: colors.inkMuted, textAlign: 'center', marginTop: 12, lineHeight: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginVertical: 18 },
  dot: { height: 8, borderRadius: 4 },
  actions: { paddingHorizontal: 24, paddingBottom: 12 },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: { color: colors.white, fontSize: 16 },
  secondaryBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  secondaryText: { color: colors.primaryLight, fontSize: 14 },
});
