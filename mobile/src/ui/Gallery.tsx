import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from './designTokens';
import HomeHeader from '../components/home/HomeHeader';
import React,{useState} from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {PreviewTheme,useTheme} from '../themeMode';
import {PreviewSize,ScreenHeader,HeaderTitle} from './Screen';
import {Card,ListRow,EmptyState,Amount} from './kit';
import {cases} from './galleryCases';

export function Fixture({item,width,scale}:{item:string[];width:number;scale:number}){
 const [key,title,...rows]=item;
 const c=useTheme();
 const money=['transactions','(tabs)/home','daily-income','khata','admin-ledger'].includes(key);
 return <PreviewSize.Provider value={{width,scale}}>
  <View style={{width,backgroundColor:c.background,paddingVertical:space.sm,gap:space.sm}}>
   {key==='(tabs)/home'?<View pointerEvents="none" style={{paddingHorizontal:20}}>
    <HomeHeader unread={3} onMenu={()=>{}}/>
   </View>:<ScreenHeader><HeaderTitle>{title}</HeaderTitle></ScreenHeader>}
   <View style={{paddingHorizontal:20,gap:space.sm}}>
    <Text style={{color:c.textPrimary,fontSize:typeScale.body*scale}}>₹1,25,000.50 · नमस्ते भारत</Text>
    {key==='empty'?<EmptyState icon="notifications-outline" title={rows[0]}/>:<Card>
     {rows.map((label,i)=><ListRow key={label} title={label} icon={key==='notifications'?'notifications-outline':'person-outline'}
      subtitle={i===1?'Sample neighbourhood grocery and household supplies':''}
      trailing={money?<Amount style={{fontSize: typeScale.body*scale}} text="₹1,250"/>:undefined}/>)}
    </Card>}
   </View>
  </View>
 </PreviewSize.Provider>;
}
export default function Gallery(){
 const [width,size]=useState(360),[scale,font]=useState(1),[dark,theme]=useState(false);
 const [index,select]=useState(0);
 const c=useTheme();
 const button=(label:string,press:()=>void,active=false)=><Pressable key={label} onPress={press}
  style={{padding:12,backgroundColor:active?c.tint:c.card,borderRadius:16}}>
   <Text style={{color:c.textPrimary}}>{label}</Text></Pressable>;
 return <ScrollView contentContainerStyle={{gap:space.sm,paddingVertical:space.sm}}>
  <View style={{flexDirection:'row',flexWrap:'wrap',paddingHorizontal:20,gap:space.xs}}>
   {[360,412].map(w=>button(String(w),()=>size(w),w===width))}
   {button('Text '+scale+'×',()=>font(scale===1?1.5:scale===1.5?2:1),scale>1)}
   {!c.blackTheme && button('Dark',()=>theme(!dark),dark)}
   {button('Previous',()=>select((index+cases.length-1)%cases.length))}
   {button('Next',()=>select((index+1)%cases.length))}
  </View>
  <Text style={{color:c.textSecondary,paddingHorizontal:20}}>Mock layout {index+1} of {cases.length} · {cases[index][0]}</Text>
  <ScrollView horizontal><PreviewTheme dark={dark}>
   <Fixture item={cases[index]} width={width} scale={scale}/>
  </PreviewTheme></ScrollView>
  <View style={{flexDirection:'row',flexWrap:'wrap',paddingHorizontal:20,gap:space.xs}}>
   {cases.map(([key],i)=>button(key,()=>select(i),i===index))}
  </View>
 </ScrollView>;
}
