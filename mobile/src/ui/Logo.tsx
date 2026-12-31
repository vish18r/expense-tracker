import {AppText} from './AppText';
import {scale} from '../typography';
import { space } from './designTokens';
import {useTheme} from '../themeMode';
import {View} from 'react-native';
import { Image, ImageStyle, StyleProp } from 'react-native';
import { APP_NAME } from '../brand';

type Props = { size?: number; style?: StyleProp<ImageStyle> };

/** The coin mark only. */
export function CoinMark({ size = 36, style }: Props) {
  const colors = useTheme();
  return (
    <Image
      source={require('../../assets/coin-mark.png')}
      style={[{ width: size, height: size }, style, colors.blackTheme && {backgroundColor: colors.background, tintColor: colors.primary}]}
      resizeMode="contain"
      accessibilityLabel={`${APP_NAME} logo`}
    />
  );
}

// Keep the original mark and render the name with the active app face.
export function LogoHorizontal({height=64}:{height?:number}){
  const colors=useTheme();
  return <View style={{minHeight:height,maxWidth:'100%',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:space.xs}}>
    <CoinMark size={Math.min(48,height)}/>
    <AppText numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header"
      style={{color:colors.textPrimary,textAlign:'center',flexShrink:1,fontWeight:'700',
        fontSize:height>=64?scale.title:scale.heading}}>{APP_NAME}</AppText>
  </View>;
}
