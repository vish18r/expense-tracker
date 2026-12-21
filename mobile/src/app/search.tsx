import {SafeAreaView} from 'react-native-safe-area-context';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {router} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import SearchResults from '../components/SearchResults';
import {useStyles, useTheme} from '../themeMode';
import {fonts, type Palette} from '../theme';
export default function GlobalSearch(){
  const c=useTheme();
  const styles=useStyles(makeStyles);
  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <Pressable onPress={()=>router.back()} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={c.textPrimary}/>
        <Text style={styles.title}>Global search</Text>
      </Pressable>
    </View>
    <SearchResults/>
  </SafeAreaView>;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, alignSelf: 'flex-start' },
  title: { fontFamily: fonts.bold, fontSize: 24, color: colors.textPrimary },
});
