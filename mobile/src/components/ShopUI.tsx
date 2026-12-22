import {router} from 'expo-router';
import React from 'react';
import {Text,View,TextInput,Pressable,ScrollView,RefreshControl,Modal,KeyboardAvoidingView} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTheme} from '../themeMode';
import {fonts} from '../theme';
import HamburgerButton from './HamburgerButton';


type Children={children:React.ReactNode};
export function Label({children,big=false}:Children & {big?:boolean}){
 const c=useTheme();
 return <Text style={{color:c.textPrimary,fontFamily:big?fonts.semiBold:fonts.regular,fontSize:big?19:14}}>{children}</Text>
}
export function Page({title,children,refresh,busy=false,back=false}:Children & {back?:boolean;title:string;refresh?:()=>void;busy?:boolean}){
 const c=useTheme();
 return <SafeAreaView style={{flex:1,backgroundColor:c.background}}>
  <View style={{flexDirection:'row',alignItems:'center',padding:12,gap:12}}>{back?<Link text="‹ Back" press={()=>router.canGoBack()?router.back():router.replace('/')} />:<HamburgerButton/>}<Label big>{title}</Label></View>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:14,paddingBottom:90}}
   refreshControl={refresh?<RefreshControl refreshing={busy} onRefresh={refresh}/>:undefined}>{children}</ScrollView>
 </SafeAreaView>
}
export function Card({children}:Children){
 const c=useTheme();
 return <View style={{backgroundColor:c.card,borderColor:c.cardBorder,borderRadius:18,borderWidth:1,padding:16,gap:9}}>{children}</View>
}
export function Field({label,value,set,numeric,locked}:{
 label:string;value:string;set:(v:string)=>void;numeric?:boolean;locked?:boolean}){
 const c=useTheme();
 return <TextInput accessibilityLabel={label} editable={!locked} placeholder={label} placeholderTextColor={c.textSecondary}
  autoCapitalize="none" keyboardType={numeric?'decimal-pad':'default'} style={{fontSize:16,color:c.textPrimary,borderRadius:14,padding:12,borderWidth:1,borderColor:c.cardBorder}}
  value={value} onChangeText={set}/>
}
export function Link({text,press}:{text:string;press:()=>void}){
 const c=useTheme();
 return <Pressable accessibilityRole="button" onPress={press} style={{paddingVertical:9,paddingRight:12}}><Text style={{color:c.primary,fontFamily:fonts.semiBold}}>{text}</Text></Pressable>
}
export function Sheet({children,close,menu=false}:Children & {close:()=>void;menu?:boolean}){
 const c=useTheme();
 return <Modal transparent animationType="slide" onRequestClose={close}>
  <KeyboardAvoidingView behavior="padding" style={{flex:1,justifyContent:'flex-end',backgroundColor:c.overlay}}>
   <Pressable accessibilityLabel="Dismiss" style={{flex:1}} onPress={close}/>
   <ScrollView keyboardShouldPersistTaps="handled" style={{flexGrow:0,maxHeight:'90%',backgroundColor:c.background,borderTopLeftRadius:24,borderTopRightRadius:24}}
    contentContainerStyle={{padding:22,gap:12,paddingBottom:60}}>
    {children}{!menu&&<Link text="Cancel" press={close}/>}
   </ScrollView>
  </KeyboardAvoidingView>
 </Modal>
}
export function Bars({title,values}:{title:string;values:Record<string,number>}){
 const c=useTheme(),max=Math.max(1,...Object.values(values));
 return <Card><Label big>{title}</Label>{Object.entries(values).map(([name,value])=><View key={name}>
  <Label>{name}   {value.toLocaleString('en-IN')}</Label>
  <View style={{backgroundColor:c.primary,width:`${100*value/max}%`,height:6,borderRadius:5}}/>
 </View>)}</Card>
}