import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors } from '../theme/colors';
import { markOnboardingSeen } from '../onboarding';
import FadeSlideIn from '../components/FadeSlideIn';

const FEATURES = ['Quick entry', 'SMS import', 'Spending insights'];

export default function OnboardingScreen() {
  const goTo = async (path: '/login' | '/signup') => {
    await markOnboardingSeen();
    router.replace(path);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Pressable onPress={() => goTo('/login')} style={styles.skip}>
        <Text style={styles.skipText}>Skip</Text>
      </Pressable>

      <View style={styles.heroWrap}>
        <FadeSlideIn>
          <View style={styles.heroBand}>
            <Image source={require('../../assets/header-logo.png')} style={styles.heroLogo} resizeMode="contain" />
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={120}>
          <View style={[styles.floatCard, styles.floatCardLeft]}>
            <Text style={styles.floatIcon}>↑</Text>
            <View>
              <Text style={styles.floatLabel}>Saved this month</Text>
              <Text style={[styles.floatValue, { color: colors.incomeGreen }]}>+₹640</Text>
            </View>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={200}>
          <View style={[styles.floatCard, styles.floatCardRight]}>
            <Text style={styles.floatIcon}>🍔</Text>
            <View>
              <Text style={styles.floatLabel}>Food spending</Text>
              <Text style={[styles.floatValue, { color: colors.expenseRed }]}>-12%</Text>
            </View>
          </View>
        </FadeSlideIn>
      </View>

      <FadeSlideIn delay={260}>
        <View style={styles.content}>
          <Text style={styles.title}>
            Meet Expense Tracker,{'\n'}your <Text style={styles.titleItalic}>smart money</Text> companion
          </Text>
          <Text style={styles.subtitle}>
            Track spending, scan bills, and see where your money goes — add an expense in seconds.
          </Text>

          <View style={styles.pillRow}>
            {FEATURES.map((f) => (
              <View key={f} style={styles.pill}>
                <Text style={styles.pillText}>{f}</Text>
              </View>
            ))}
          </View>

          <Pressable onPress={() => goTo('/signup')} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>Get Started →</Text>
          </Pressable>
          <Pressable onPress={() => goTo('/login')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>I already have an account</Text>
          </Pressable>
        </View>
      </FadeSlideIn>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  skip: { position: 'absolute', top: 16, right: 20, zIndex: 2, paddingHorizontal: 14, paddingVertical: 6 },
  skipText: { color: colors.textSecondary, fontWeight: '600' },
  heroWrap: {
    height: 300,
    backgroundColor: colors.primary,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBand: { alignItems: 'center', justifyContent: 'center' },
  heroLogo: { width: 96, height: 96 },
  floatCard: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  floatCardLeft: { top: 60, left: 20 },
  floatCardRight: { bottom: 40, right: 20 },
  floatIcon: { fontSize: 18 },
  floatLabel: { fontSize: 10, color: colors.textSecondary, fontWeight: '600' },
  floatValue: { fontSize: 14, fontWeight: '800', marginTop: 1 },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 28 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary, lineHeight: 32 },
  titleItalic: { fontStyle: 'italic', color: colors.primary },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 12, lineHeight: 20 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 },
  pill: { backgroundColor: colors.trackBg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 32,
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  pressed: { opacity: 0.85 },
  secondaryBtn: { alignItems: 'center', paddingVertical: 16 },
  secondaryText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
});
