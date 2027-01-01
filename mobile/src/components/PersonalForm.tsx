import React,{useEffect,useRef,useState} from 'react';
import AppSwitch from '../ui/AppSwitch';
import {KeyboardAvoidingView,Platform,Pressable,ScrollView,View,type TextInputProps} from 'react-native';
import {showPersonalNotice} from '../personalNotice';
import DateTimePicker from '@react-native-community/datetimepicker';
import {randomUUID} from 'expo-crypto';
import {AppText as Text,AppTextInput as Input} from '../ui/AppText';
import Overlay from '../ui/Overlay';
import Animated from 'react-native-reanimated';
import { SheetHandle, useSheetDrag } from '../ui/sheetDrag';
import Chip from '../ui/Chip';
import Button from './Button';
import {Action,row} from './PersonalCards';
import {scale} from '../typography';
import {useTheme} from '../themeMode';
import {formatMoney,toISODate} from '../format';
import {showSuccessBurst} from '../successBurst';
import {istDateKey} from '../collectionStats';
import {label,methods,query,readable,validAmount,type Friend,type Kind,type Transfer,type Page,type Method} from '../personal';
import {failure,personal,refreshPersonal} from '../api/personal';
import {ApiError} from '../api/client';

export function Field({title,...props}:TextInputProps&{title:string}){
 const c=useTheme();
 return <Input accessibilityLabel={title} placeholder={title} placeholderTextColor={c.textSecondary}
  style={{minHeight:50,padding:12,backgroundColor:c.inputBackground,color:c.textPrimary,borderRadius:14,borderWidth:1,borderColor:c.cardBorder}} {...props}/>;
}
export function DateField({title,value,set,optional=false}:{title:string;value:string;set:(v:string)=>void;optional?:boolean}){
 const c=useTheme(),[open,show]=useState(false);
 return <View>
  <View style={row}>
   <Pressable accessibilityRole="button" style={{flex:1,minHeight:44,justifyContent:'center'}} onPress={()=>show(!open)}>
    <Text style={{color:c.primary}}>{title} · {value?readable(value):'Choose date'}</Text>
   </Pressable>
   {optional&&value!==''&&<Action title="Clear" press={()=>set('')}/>}
  </View>
  {open&&<DateTimePicker {...(c.blackTheme && {themeVariant:'dark' as const,accentColor:c.primary,textColor:c.textPrimary})} value={value?new Date(value+'T12:00:00'):new Date()} mode="date" display={Platform.OS==='ios'?'inline':'default'}
    onChange={(event,date)=>{show(false);if(date&&event.type!=='dismissed')set(toISODate(date))}}/>}
 </View>;
}
export type Editor={friend?:Friend;kind?:Kind;entry?:Transfer};
type Props={editor:Editor;close:()=>void;refresh:()=>void};
export default function PersonalForm({editor,close,refresh}:Props){
 const c=useTheme(),{entry,kind}=editor;
 const receive=kind==='MONEY_RECEIVED';
 const [friend,pick]=useState(editor.friend);
 const [contact,manage]=useState(!kind);
 const [name,setName]=useState(!kind?friend?.name??'':'');
 const [phone,setPhone]=useState(!kind?friend?.phoneNumber??'':'');
 const [email,setEmail]=useState(!kind?friend?.email??'':'');
 const [memo,setMemo]=useState(!kind?friend?.notes??'':'');
 const [reminders,enable]=useState(!kind&&!!friend?.reminders);
 const [amount,setAmount]=useState(entry?String(entry.amount):'');
 const [date,setDate]=useState(entry?.transactionDate??istDateKey(Date.now()));
 const [due,setDue]=useState(entry?.expectedRepaymentDate??'');
 const [method,setMethod]=useState<Method>(entry?.paymentMethod??'CASH');
 const [notes,setNotes]=useState(entry?.notes??''),[reference,setReference]=useState(entry?.referenceNumber??'');
 const [clientId]=useState(()=>randomUUID());
 const [busy,working]=useState(false),lock=useRef(false);
 const [error,fail]=useState('');
 const [search,find]=useState(''),[page,go]=useState(0);
 const [results,list]=useState<Page<Friend>>();
 const [preview,update]=useState<{balance:number;maximum:number;key:string}>();
 const key=[friend?.id,kind,amount].join('/');
 useEffect(()=>{
  if(contact||friend)return;
  const ctrl=new AbortController();
  list(undefined);
  const timer=setTimeout(()=>void personal<Page<Friend>>('/friends?'+query({active:'true',q:search,page:String(page),size:'8'}),'GET',undefined,ctrl.signal)
   .then(data=>{if(!ctrl.signal.aborted){fail('');list(data)}}).catch(e=>{if(!ctrl.signal.aborted)fail(failure(e))}),250);
  return ()=>{clearTimeout(timer);ctrl.abort()};
 },[contact,friend,search,page]);
 useEffect(()=>{
  if(!kind||!friend||!validAmount(amount))return;
  const ctrl=new AbortController();
  const timer=setTimeout(()=>void personal<{balance:number;maximum:number}>('/preview','POST',
    {id:entry?.id,friendId:friend.id,transactionType:kind,amount},ctrl.signal)
    .then(data=>{if(!ctrl.signal.aborted){fail('');update({...data,key})}}).catch(e=>{if(!ctrl.signal.aborted)fail(failure(e))}),250);
  return ()=>{clearTimeout(timer);ctrl.abort()};
 },[key,kind,amount,friend,entry]);
 const tooMuch=receive&&(preview?.key===key?preview.balance<0:!entry&&!!friend&&Number(amount)>friend.outstandingBalance);
 async function save(){
  if(lock.current)return;
  fail('');
  if(contact){
   if(!name.trim())return fail('Enter a friend name.');
   if(phone&&!/^[+]?[0-9][0-9 -]{5,22}$/.test(phone.trim()))return fail('Check the mobile number.');
   if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return fail('Check the email address.');
  }else{
   if(!friend)return fail('Choose a friend first.');
   if(!validAmount(amount))return fail('Enter a positive amount with up to two decimal places.');
   if(tooMuch)return fail('The amount exceeds the outstanding balance.');
   if(due&&due<date)return fail('Repayment must be due on or after the transaction date.');
  }
  lock.current=true;working(true);
  try{
   if(contact){
    const edit=!kind&&friend;
    const result=await personal<{id:string}>('/friends'+(edit?'/'+edit.id:''),edit?'PUT':'POST',
      {name:name.trim(),phoneNumber:phone.trim()||null,email:email.trim()||null,notes:memo.trim(),reminders});
    refresh();
    if(kind){
     manage(false);find(name.trim());go(0);setName('');setEmail('');setMemo('');setPhone('');enable(false);
     pick(await personal<Friend>('/friends/'+result.id));
     return;
    }
   }else{
    await personal('/transactions'+(entry?'/'+entry.id:''),entry?'PUT':'POST',{
     clientId,friendId:friend!.id,transactionType:kind,amount,transactionDate:date,paymentMethod:method,
     expectedRepaymentDate:due||null,notes:notes.trim(),referenceNumber:reference.trim()});
    refresh();
   }
   close();
   if(contact)showPersonalNotice('Friend saved');
   else showSuccessBurst({title:'Transaction Successful',amount:formatMoney(Number(amount)),
    detail:(friend?.name??'')+' · '+(receive?'Money received':'Money given'),accent:receive?'income':'expense'});
  }catch(e){
   if(contact&&!kind&&friend&&e instanceof ApiError&&e.status===404){
    void refreshPersonal(true).catch(()=>{});
    close();
    showPersonalNotice('Friend not found','This friend is no longer available. The list has been refreshed.');
   }else fail(failure(e));
  }finally{lock.current=false;working(false)}
 }
 const cancel=()=>{if(!lock.current){if(contact&&kind)manage(false);else close()}};
 const { gesture: sheetPan, style: sheetDrag } = useSheetDrag(cancel);
 return <Overlay visible transparent animationType="slide" onRequestClose={cancel}>
  <KeyboardAvoidingView style={{flex:1,justifyContent:'flex-end',backgroundColor:c.overlay}} behavior={Platform.OS==='ios'?'padding':'height'}>
   <Animated.View style={[{maxHeight:'96%',maxWidth:640,width:'100%',alignSelf:'center',backgroundColor:c.background,padding:20,gap:12,borderTopLeftRadius:24,borderTopRightRadius:24},sheetDrag]}>
    <SheetHandle gesture={sheetPan} color={c.border} />
    <View style={row}>
     <Text style={{flex:1,fontWeight:'700',fontSize:scale.title,color:c.textPrimary}}>
      {contact?(!kind&&friend?'Edit Friend':'Add Friend'):entry?'Edit Transaction':receive?'Receive Money':'Give Money'}
     </Text>
     <Action title="Cancel" press={cancel}/>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" style={{flexGrow:0}} contentContainerStyle={{gap:12,paddingBottom:12}}>
     {contact?<>

      <Field title="Friend name *" maxLength={120} value={name} onChangeText={setName}/>
      <Field title="Mobile number" keyboardType="phone-pad" maxLength={24} value={phone} onChangeText={setPhone}/>
      <Field title="Email address" keyboardType="email-address" autoCapitalize="none" maxLength={254} value={email} onChangeText={setEmail}/>
      <Field title="Notes" multiline maxLength={1000} value={memo} onChangeText={setMemo}/>
      <View style={row}><Text style={{flex:1,color:c.textPrimary}}>Remind me in the app when repayment is due</Text>
       <AppSwitch accessibilityLabel="Repayment reminders" value={reminders} onValueChange={enable}/></View>
      <Text style={{color:c.textSecondary}}>Only you receive reminders. Your friend will not be contacted.</Text>
     </>:!friend?<>

      <Field title="Search by friend name or phone" value={search} onChangeText={v=>{find(v);go(0)}}/>
      {!receive&&<Action title="Add New Friend" press={()=>manage(true)}/>}
      {!results?<Text style={{color:c.textSecondary}}>Loading friends…</Text>:!results.items.length?
       <Text style={{color:c.textSecondary}}>No matching friends</Text>:results.items.map(f=>
        <Action key={f.id} title={f.name+' · '+formatMoney(f.outstandingBalance)} press={()=>{pick(f);fail('')}}/>)}
      <View style={row}>{page>0&&<Action title="Previous" press={()=>go(page-1)}/>}
       {results?.hasNext&&<Action title="Next" press={()=>go(page+1)}/>}</View>
     </>:<>
      <View style={row}><Text style={{flex:1,color:c.textPrimary,fontWeight:'700'}}>{friend.name}</Text>
       {!entry&&<Action title="Change friend" press={()=>pick(undefined)}/>}</View>
      <Text style={{color:c.textSecondary}}>Outstanding · {formatMoney(friend.outstandingBalance)}</Text>
      <View style={row}><Text style={{color:c.textPrimary,fontSize:scale.title}}>₹</Text>
       <Input maxLength={17} accessibilityLabel="Amount" placeholder="0.00" placeholderTextColor={c.textSecondary} keyboardType="decimal-pad"
        style={{flex:1,color:c.textPrimary,textAlign:'right',fontVariant:['tabular-nums'],fontSize:scale.display,minHeight:60}}
        value={amount} onChangeText={setAmount}/></View>
      {receive&&<Action title="Full Repayment" press={()=>setAmount(String(entry?preview?.maximum??friend.outstandingBalance:friend.outstandingBalance))}/>}
      {tooMuch?<Text style={{color:c.expense}}>Repayment exceeds the balance.</Text>:preview?.key===key&&
       <Text style={{color:c.primary}}>New outstanding balance · {formatMoney(preview.balance)}</Text>}
      <DateField title="Transaction date" value={date} set={setDate}/>
      {!receive&&<DateField title="Expected repayment" value={due} set={setDue} optional/>}
      <View style={row}>{methods.map(m=><Chip key={m} label={label(m)} selected={m===method} onPress={()=>setMethod(m)}/>)}</View>
      <Field title="Notes" multiline maxLength={1000} value={notes} onChangeText={setNotes}/>
      <Field title="Reference number" maxLength={120} value={reference} onChangeText={setReference}/>
     </>}
    </ScrollView>
    {!!error&&<Text accessibilityRole="alert" style={{color:c.expense}}>{error}</Text>}
    {(contact||friend)&&<Button loading={busy} disabled={busy||(!contact&&tooMuch)} label={contact?'Save Friend':receive?'Save Repayment':'Save Transaction'} onPress={save}/>}
   </Animated.View>
  </KeyboardAvoidingView>
 </Overlay>;
}
