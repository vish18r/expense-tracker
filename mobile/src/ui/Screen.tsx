import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import React,{type ReactNode,type ComponentType} from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../themeMode';
import {grid,layoutMetrics} from './layout';
import {fonts} from '../theme';
import Animated, {FadeIn, ReduceMotion} from 'react-native-reanimated';
import {MOTION} from '../motion';
import {useAnimationsOn} from './useMotionOn';
import {ScreenMotion,type ScreenMotionValue} from './screenMotion';

export const PreviewSize=React.createContext({width:0,scale:1});
export function useGrid(){
 const preview=React.useContext(PreviewSize);
 const {width,fontScale}=useWindowDimensions();
 const safe=useSafeAreaInsets();
 if(preview.width)return layoutMetrics(preview.width,preview.scale,0);
 return layoutMetrics(width-safe.left-safe.right,fontScale,safe.bottom);
}

type Options={top?:boolean;bottom?:boolean;keyboard?:boolean};
/** Every screen fades in, and its cards and rows then enter one after another (skipped when Reduce animations is on). */
function ScreenEnter({children}:{children:ReactNode}){
 const on=useAnimationsOn();
 const motion=React.useRef<ScreenMotionValue>({start:Date.now(),next:{current:0}});
 return <ScreenMotion.Provider value={motion.current}>
  <Animated.View style={{flex:1}} entering={on?FadeIn.duration(MOTION.fast).reduceMotion(ReduceMotion.System):undefined}>{children}</Animated.View>
 </ScreenMotion.Provider>;
}

export function Screen({children,top,bottom,keyboard}:Options&{children:ReactNode}){
 const safe=useSafeAreaInsets(),colors=useTheme();
 const style={flex:1,backgroundColor:colors.background,paddingLeft:safe.left,paddingRight:safe.right,
   paddingTop:top?safe.top:0,paddingBottom:bottom?safe.bottom:0};
 if(keyboard)return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={style}><ScreenEnter>{children}</ScreenEnter></KeyboardAvoidingView>;
 return <View style={style}><ScreenEnter>{children}</ScreenEnter></View>;
}

// Edge-to-edge screens handle vertical insets in their own scrollable content.
export function withScreen(Content:ComponentType,options:Options={}){
 function RouteScreen(){return <Screen {...options}><Content/></Screen>}
 RouteScreen.displayName='Screen('+Content.displayName+')';
 return RouteScreen;
}

export function ScreenHeader({children,style}: {children:ReactNode;style?:StyleProp<ViewStyle>}){
 const {rowHeight}=useGrid();
 return <View style={[styles.header,style,{minHeight:rowHeight}]}>{children}</View>;
}
export function HeaderTitle({children}:{children:ReactNode}){
 const c=useTheme();
 return <Text accessibilityRole="header" numberOfLines={2} style={[styles.title,{color:c.textPrimary,fontSize: typeScale.heading*React.useContext(PreviewSize).scale}]}>{children}</Text>;
}
const styles=StyleSheet.create({
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:grid.step,paddingHorizontal:grid.gutter},
 title:{flex:1,minWidth:0,textAlign:'center',fontWeight:fonts.semiBold,fontSize: typeScale.heading},
});
