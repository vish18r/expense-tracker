import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput, AnimatedAppText } from '../ui/AppText';
import { space } from '../ui/designTokens';
import Overlay from '../ui/Overlay';
import {haptic} from '../ui/motion';
import {prepareManualEntry} from '../collectionEntry';
import {collectionColors, fonts} from '../theme';
import Animated,{FadeInUp,FadeOut,runOnJS,useAnimatedStyle,useSharedValue,withSpring} from 'react-native-reanimated';
import {Gesture,GestureDetector} from 'react-native-gesture-handler';
import {SPRING} from '../motion';
import {useAnimationsOn} from '../ui/useMotionOn';
import {useRef,useEffect, useState} from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import Button from './Button';
import {useTheme} from '../themeMode';
import {editIncome, insertCollectionEntry, saveShopSource} from '../db';
import {istDateKey} from '../collectionStats';
import type {Input} from '../incomeStore';

export type Channel = {clientId:string; name:string; icon:string; color:string};
export const defaults:Channel[] = [
  ['CASH','Cash','₹',collectionColors[0]],['PHONEPE','PhonePe','P',collectionColors[1]],['GPAY','GPay','G',collectionColors[2]],
  ['BHARATPE','BharatPe','B',collectionColors[3]],['CARD','Card','▣',collectionColors[4]],['BANK_TRANSFER','Bank transfer','⇄',collectionColors[5]],
  ['CREDIT_RECEIVED','Credit received','↙',collectionColors[6]],['OTHER','Other','•',collectionColors[7]],['PAYTM','Paytm','P',collectionColors[8]],
].map(([clientId,name,icon,color])=>({clientId,name,icon,color}));

export const incomeDefaults:Channel[]=[
  defaults[0],{clientId:'UPI',name:'UPI',icon:'↗',color:collectionColors[1]},...defaults.slice(4,8)
];
export const sourceIcons=['₹','▣','●','✦','★','◆'];
const stamp = (ms:number) => new Date(ms+19800000).toISOString().slice(0,16).replace('T',' ');

type SheetRow={id:number;source?:string;amount:number;note?:string;payerName:string;occurredAt:number};
type Props = {expense?:boolean;channels:Channel[]; editing:SheetRow|null; last?:SheetRow; day:string;
  onEntry?:(entry:Input)=>Promise<void>;todayOnly?:boolean;
  close:()=>void; saved:(day:string)=>void; owner:boolean};

export function IncomeSheet({expense=false,channels,editing,last,day,close,saved,owner,onEntry,todayOnly}:Props) {
  const animOn = useAnimationsOn();
  const dragY = useSharedValue(0);
  const dismissSheet = () => close();
  const sheetPan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      dragY.value = e.translationY > 0 ? e.translationY : e.translationY * 0.2;
    })
    .onEnd((e) => {
      if (dragY.value > 120 || e.velocityY > 800) {
        runOnJS(dismissSheet)();
      } else {
        dragY.value = animOn ? withSpring(0, SPRING.snappy) : 0;
      }
    });
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: dragY.value }] }));
  const c=useTheme();
  const [check,setCheck]=useState(0);
  useEffect(()=>{
    if(!check)return;
    const timer=setTimeout(()=>setCheck(0),1100);
    return ()=>clearTimeout(timer);
  },[check]);
  const [amount,setAmount]=useState(editing?String(editing.amount):'');
  const [source,setSource]=useState(editing&&editing.source!=='manual'?editing.source??'CASH':'CASH');
  const [name,setName]=useState(editing?.payerName??'');
  const [note,setNote]=useState(editing?.note??'');
  const initial=()=>editing?stamp(editing.occurredAt):day===istDateKey(Date.now())?'':day+stamp(Date.now()).slice(10);
  const [time,setTime]=useState(initial);
  const [manage,setManage]=useState(false);
  const [custom,setCustom]=useState('');
  const [icon,setIcon]=useState('★');
  const [color,setColor]=useState(defaults[0].color);
  const lock=useRef(false);
  const client=useRef<ReturnType<typeof prepareManualEntry>|null>(null);
  const input=useRef<React.ElementRef<typeof TextInput>>(null);
  const field={backgroundColor:c.inputBackground,color:c.textPrimary,borderRadius:16,borderWidth:1,borderColor:c.cardBorder,paddingHorizontal:14,paddingVertical:12,minHeight:52,fontWeight:fonts.regular,fontSize: typeScale.body};
  const row={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:space.xs};
  function chip(label:string,press:()=>void,active=false,tint=c.primary,key=label) {
    return <Pressable key={key} onPress={press} accessibilityRole="button" accessibilityState={{selected:active}}
      style={{minHeight:44,paddingHorizontal:14,justifyContent:'center',borderRadius:999,borderWidth:active?2:1,borderColor:tint,backgroundColor:active?c.primaryPale:c.card}}>
      <Text style={{color:c.textPrimary,fontWeight:active?fonts.semiBold:fonts.regular,fontSize: typeScale.body}}>{label}</Text></Pressable>;
  }
  async function save(again:boolean) {
    if(lock.current) return;
    lock.current=true;
    try {
      if(manage) {
        if(!custom.trim()) return Alert.alert('Enter a source name');
        const clientId=Crypto.randomUUID();
        await saveShopSource({clientId,name:custom.trim(),icon,color,updatedAt:Date.now(),deleted:0});
        setSource(clientId); setManage(false); setCustom(''); saved(day);
        return;
      }
      const paise=Math.round(Number(amount)*100);
      if(!/^\d+(?:\.\d{1,2})?$/.test(amount)||paise<1||paise>1e10) return Alert.alert('Enter a positive amount with up to two decimals');
      const occurredAt=time?Date.parse(time.replace(' ','T')+':00+05:30'):Date.now();
      if(!Number.isFinite(occurredAt)||(time && stamp(occurredAt)!==time)) return Alert.alert('Use YYYY-MM-DD HH:mm in IST');
      if(todayOnly&&istDateKey(occurredAt)!==istDateKey(Date.now()))return Alert.alert('Choose a time today in IST');
      if(onEntry){
        const draft=client.current??=prepareManualEntry(()=>Crypto.randomUUID());
        await onEntry({clientId:draft.clientId,sourceId:source,amountPaise:paise,customerName:name.trim(),note:note.trim(),
          occurredAt:editing&&time===stamp(editing.occurredAt)?editing.occurredAt:occurredAt});
        client.current=null;
      }else if(editing) await editIncome(editing.id,source,name.trim(),note.trim(),paise,
        time===stamp(editing.occurredAt)?editing.occurredAt:occurredAt);
      else {
        const draft=client.current??=prepareManualEntry(()=>Crypto.randomUUID());
        await insertCollectionEntry({...draft,
          source,eventType:source==='CASH'?'CASH_SALE':'UPI_SALE',payerName:name.trim(),note:note.trim(),amount:paise/100,occurredAt});
        client.current=null;
      }
      saved(istDateKey(occurredAt));
      if(!again) close();
      else {if(onEntry)setCheck(Date.now());setName('');setNote('');setAmount('');setTime('');input.current?.focus();}
    } catch {Alert.alert('Could not save. Try again.');}
    finally {lock.current=false;}
  }
  return <Overlay transparent animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,justifyContent:'flex-end',backgroundColor:c.overlay}}>
      <Animated.View style={[{backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24,maxHeight:'94%'},sheetStyle]}>
        <GestureDetector gesture={sheetPan}>
          <View style={{alignItems:'center',paddingTop:10,paddingBottom:2}}>
            <View style={{width:44,height:5,borderRadius:3,backgroundColor:c.border}}/>
          </View>
        </GestureDetector>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,paddingBottom:space.md,gap:12}}>
          <View style={{...row,justifyContent:'space-between'}}>
            <Text style={{color:c.textPrimary,fontWeight:fonts.semiBold,fontSize: typeScale.heading}}>{manage?'Manage sources':expense?(editing?'Edit expense':'Add expense'):editing?'Edit income':'Add income'}</Text>
            {!!check&&<AnimatedAppText key={check} entering={FadeInUp} exiting={FadeOut} style={{color:c.income,fontWeight:fonts.semiBold}}>✓ Saved</AnimatedAppText>}
            {chip(manage?'Back':'Close',()=>manage?setManage(false):close())}
          </View>
          {manage?<><TextInput style={field} placeholder="Source name" placeholderTextColor={c.textSecondary} maxLength={60} value={custom} onChangeText={setCustom}/>
            <View style={row}>{sourceIcons.map(i=>chip(i,()=>setIcon(i),icon===i,color))}</View>
            <View style={row}>{defaults.map(x=>chip(color===x.color?'✓':'   ',()=>setColor(x.color),color===x.color,x.color,x.color))}</View>
          </>:<>
            <TextInput ref={input} style={{...field,fontWeight:fonts.bold,fontSize: typeScale.display,fontVariant:['tabular-nums']}} autoFocus placeholder="₹ Amount" placeholderTextColor={c.textSecondary} keyboardType="decimal-pad" value={amount} onChangeText={setAmount}/>
            <View style={row}>{[10,20,50,100,200,500].map(n=>chip('₹'+n,()=>{haptic.light();setAmount(String(n));}))}
              {last&&!editing&&chip('Repeat last',()=>{setAmount(String(last.amount));setName(last.payerName);setNote(last.note??'');setSource(last.source==='manual'?'CASH':last.source??'CASH');})}</View>
            <View style={row}>{channels.filter(x=>x.clientId!=='PAYTM'&&(!expense||x.clientId!=='CREDIT_RECEIVED')).map(x=>chip(x.icon+' '+x.name,()=>setSource(x.clientId),source===x.clientId,x.color,x.clientId))}
              {owner&&chip('Manage sources',()=>setManage(true))}</View>
            <TextInput style={field} placeholder={expense?"Supplier or shop (optional)":onEntry?"Customer (optional)":"Payer (optional)"} placeholderTextColor={c.textSecondary} maxLength={200} value={name} onChangeText={setName}/>
            <TextInput style={field} placeholder={expense?"Item or material (optional)":"Note (optional)"} placeholderTextColor={c.textSecondary} maxLength={500} value={note} onChangeText={setNote}/>
            <Text style={{color:c.textSecondary}}>IST · YYYY-MM-DD HH:mm</Text>
            <TextInput style={field} placeholder={'Now · '+stamp(Date.now())} placeholderTextColor={c.textSecondary} value={time} onChangeText={setTime}/>
            {!editing&&<Button label="Save and add another" onPress={()=>void save(true)}/>}
          </>}
          <Button label={manage?'Add source':'Save'} onPress={()=>void save(false)} variant="outline"/>
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  </Overlay>;
}
