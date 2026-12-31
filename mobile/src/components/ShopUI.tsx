import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import Animated,{useSharedValue,useAnimatedStyle,withSpring,runOnJS} from 'react-native-reanimated';
import {Gesture,GestureDetector} from 'react-native-gesture-handler';
import {SPRING} from '../motion';
import {useAnimationsOn} from '../ui/useMotionOn';
import {Card as Surface} from '../ui/kit';
import { ScreenHeader, HeaderTitle } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import {router} from 'expo-router';
import React from 'react';
import { View, Pressable, ScrollView, RefreshControl, KeyboardAvoidingView } from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTheme} from '../themeMode';
import {fonts} from '../theme';
import HamburgerButton from './HamburgerButton';


type Children={children:React.ReactNode};
export function Label({children,big=false}:Children & {big?:boolean}){
 const c=useTheme();
 return <Text style={{flexShrink:1,textAlign:'left',fontVariant:['tabular-nums'],color:c.textPrimary,fontWeight:big?fonts.semiBold:fonts.regular,fontSize:big?typeScale.heading:typeScale.body}}>{children}</Text>
}
export function Page({title,children,refresh,busy=false,back=false}:Children & {back?:boolean;title:string;refresh?:()=>void;busy?:boolean}){
 const c=useTheme();
 return <SafeAreaView edges={['top','bottom']} style={{flex:1,backgroundColor:c.background}}>
  <ScreenHeader style={{flexDirection:'row',alignItems:'center',paddingVertical:space.xs,gap:space.xs}}>{back?<Link text="‹ Back" press={()=>router.canGoBack()?router.back():router.replace('/')} />:<HamburgerButton/>}<HeaderTitle>{title}</HeaderTitle><View style={{width:44}}/></ScreenHeader>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:space.sm,paddingBottom:space.md}}
   refreshControl={refresh?<RefreshControl refreshing={busy} onRefresh={refresh}/>:undefined}>{children}</ScrollView>
 </SafeAreaView>
}
export function Card({children}:Children){
 return <Surface style={{gap:space.xs,alignItems:'stretch'}}>{children}</Surface>
}
export function Field({label,value,set,numeric,locked}:{
 label:string;value:string;set:(v:string)=>void;numeric?:boolean;locked?:boolean}){
 const c=useTheme();
 return <TextInput accessibilityLabel={label} editable={!locked} placeholder={label} placeholderTextColor={c.textSecondary}
  autoCapitalize="none" keyboardType={numeric?'decimal-pad':'default'} style={{fontSize: typeScale.body,color:c.textPrimary,borderRadius:14,padding:12,...(c.blackTheme && {backgroundColor:c.inputBackground}),borderWidth:1,borderColor:c.cardBorder}}
  value={value} onChangeText={set}/>
}
export function Link({text,press}:{text:string;press:()=>void}){
 const c=useTheme();
 return <Pressable accessibilityRole="button" onPress={press} style={{minHeight:44,justifyContent:'center',paddingRight:12}}><Text style={{color:c.primary,fontWeight:fonts.semiBold}}>{text}</Text></Pressable>
}
export function Sheet({children,close,menu=false}:Children & {close:()=>void;menu?:boolean}){
 const c=useTheme();
 const move=useSharedValue(0),motion=useAnimationsOn();
 const slide=useAnimatedStyle(()=>({transform:[{translateY:move.value}]}));
 const drag=Gesture.Pan().activeOffsetY(6).onUpdate(e=>{move.value=Math.max(0,e.translationY)})
  .onFinalize((e,success)=>{
   if(success&&(e.translationY>80||e.velocityY>900))runOnJS(close)();
   else move.value=motion?withSpring(0,SPRING.snappy):0;
  });
 return <Overlay transparent animationType="slide"  onRequestClose={close}>
  <KeyboardAvoidingView behavior="padding" style={{flex:1,justifyContent:'flex-end',backgroundColor:c.overlay}}>
   <Pressable accessibilityLabel="Dismiss" style={{flex:1}} onPress={close}/>
   <Animated.View style={[{maxHeight:'90%',backgroundColor:c.background,...(c.blackTheme && {backgroundColor:c.card,borderWidth:1,borderColor:c.cardBorder}),borderTopLeftRadius:24,borderTopRightRadius:24},slide]}>
    <GestureDetector gesture={drag}>
     <Animated.View style={{height:32,alignItems:'center',justifyContent:'center'}}>
      <View style={{width:40,height:4,borderRadius:2,backgroundColor:c.border}}/>
     </Animated.View>
    </GestureDetector>
   <ScrollView keyboardShouldPersistTaps="handled" style={{flexGrow:0}}
    contentContainerStyle={{padding:20,gap:space.sm,paddingBottom:space.md}}>
    {children}{!menu&&<Link text="Cancel" press={close}/>}
   </ScrollView>
   </Animated.View>
  </KeyboardAvoidingView>
 </Overlay>
}
/** Grows from 0 to its share of the largest value with a spring; jumps there when animations are off. */
function BarFill({fraction,color}:{fraction:number;color:string}){
 const on=useAnimationsOn();
 const width=useSharedValue(0);
 React.useEffect(()=>{width.value=on?withSpring(fraction,SPRING.gentle):fraction},[fraction,on,width]);
 const bar=useAnimatedStyle(()=>({width:`${width.value*100}%`}));
 return <Animated.View style={[{backgroundColor:color,height:6,borderRadius:5},bar]}/>;
}

export function Bars({title,values}:{title:string;values:Record<string,number>}){
 const c=useTheme(),max=Math.max(1,...Object.values(values));
 return <Card><Label big>{title}</Label>{Object.entries(values).map(([name,value])=><View key={name}>
  <Label>{name}   {value.toLocaleString('en-IN')}</Label>
  <View style={{height:6,borderRadius:5,backgroundColor:c.primaryPale}}>
   <BarFill fraction={value/max} color={c.primary}/>
  </View>
 </View>)}</Card>
}