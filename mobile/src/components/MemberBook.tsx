import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { ScreenHeader } from '../ui/Screen';
import {confirmLogout} from './confirmLogout';
import {useInbox,refreshCount} from '../api/notifications';
import {isExiting} from '../sessionExit';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {BakiPanel,BakiNotices,Status} from './Baki';
import {Ionicons} from '@expo/vector-icons';
import { Alert, AppState, Pressable, SectionList, View } from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import {Card,Field,Label,Link,Sheet} from './ShopUI';
import {groupBaki} from '../memberBook';
import {formatTimeIST,istDateKey,dayLabel} from '../collectionStats';
import {addLocal,localRows,syncKhata,type Row} from '../shop';
import {useWhoAmI,clearWhoAmI} from '../useRole';
import {clearToken} from '../api/client';
import {authedRequest,failureText} from '../api/authedRequest';
import {validateNewPasswordForm} from '../passwordRules';
import {useTheme} from '../themeMode';
import {haptic} from '../ui/motion';
import Button from './Button';
import PasswordField from './PasswordField';
import Skeleton from '../ui/Skeleton';
import FadeSlideIn from './FadeSlideIn';

const money=(value:number)=>'₹'+(value/100).toLocaleString('en-IN',{minimumFractionDigits:2});
const empty={partyName:'',itemName:'',amount:'',note:''};
type Panel='notifications'|'menu'|'profile'|'password'|'add'|'dates'|'';
export default function MemberBook(){
 const c=useTheme(),who=useWhoAmI();
 const [rows,setRows]=useState<Row[]>([]),[panel,open]=useState<Panel>(''),[draft,edit]=useState(empty);
 const [date,filter]=useState(''),[highlight,mark]=useState('');
 const [loading,load]=useState(true),[busy,working]=useState(false),[offline,disconnected]=useState(false);
 const [saving,saveBusy]=useState(false),[now,clock]=useState(Date.now);
 const list=useRef<SectionList<Row>>(null),syncing=useRef(false),again=useRef(false);
 const sync=useCallback(async()=>{
  if(isExiting())return;
  void refreshCount().catch(()=>{});
  if(syncing.current){again.current=true;return}
  syncing.current=true;working(true);
  try{
   const cached=await localRows();
   setRows(cached);
   if(cached.length)load(false);
   await syncKhata();
   setRows(await localRows());disconnected(false);
  }catch{disconnected(true)}
  finally{
   load(false);working(false);syncing.current=false;clock(Date.now());
   if(again.current){again.current=false;void sync()}
  }
 },[]);
 useEffect(()=>{
  void sync();
  const timer=setInterval(sync,45000);
  const sub=AppState.addEventListener('change',state=>{if(state==='active')void sync()});
  return ()=>{clearInterval(timer);sub.remove()};
 },[sync]);
 const summary=useMemo(()=>groupBaki(rows,'',date,now),[rows,date,now]);
 const dates=useMemo(()=>[...new Set(rows.map(r=>istDateKey(Date.parse(r.occurred_at))))].sort().reverse(),[rows]);
 useEffect(()=>{
  if(!highlight)return;
  const timer=setTimeout(()=>mark(''),2200);
  return ()=>clearTimeout(timer);
 },[highlight]);
 const top=()=>list.current?.getScrollResponder()?.scrollTo({y:0,animated:false});
 const amountPaise=Math.round(Number(draft.amount)*100);
 const valid=draft.partyName.trim()&&draft.itemName.trim()&&draft.partyName.length<=120&&draft.itemName.length<=120&&
  draft.note.length<=500&&/^\d+(\.\d{1,2})?$/.test(draft.amount)&&amountPaise>0&&amountPaise<=999999999999;
 async function save(){
  if(saving||!valid)return;
  saveBusy(true);
  try{
   const row=await addLocal({partyName:draft.partyName.trim(),itemName:draft.itemName.trim(),amountPaise,note:draft.note.trim()});
   setRows(old=>[row,...old.filter(r=>r.client_id!==row.client_id)]);
   filter('');edit(empty);open('');load(false);clock(Date.now());mark(row.client_id);
   haptic.success();requestAnimationFrame(top);void sync();
  }catch{Alert.alert('Could not save','Please try again.')}finally{saveBusy(false)}
 }
 const inbox=useInbox();
 const logout=()=>{if(!saving)confirmLogout(()=>open(''),async()=>{
   if((await localRows()).some(r=>r.pending)){
    try{await syncKhata()}catch{}
    if((await localRows()).some(r=>r.pending)){
     Alert.alert('Sync needed','Connect to the internet and refresh before logging out to keep your pending entries.');return false;
    }
   }
   return true;
 })};
 const close=()=>open('');
 return <SafeAreaView style={{flex:1,backgroundColor:c.background}}>
  <ScreenHeader style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:8}}>
   <Label big>Khata book</Label>
   <Pressable style={{marginLeft:'auto',padding:12}} accessibilityRole="button" accessibilityLabel="Baki notifications" onPress={()=>open('notifications')}>
    <Ionicons name="notifications-outline" size={23} color={c.textPrimary}/>
    {inbox.count>0&&<Text style={{color:c.primary,fontWeight:'700'}}>{inbox.count}</Text>}
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Account menu" onPress={()=>open('menu')}
    style={{width:40,height:40,borderRadius:20,backgroundColor:c.primaryPale,alignItems:'center',justifyContent:'center'}}>
    <Text style={{fontWeight:'700',color:c.primaryDark}}>{who.name.trim().charAt(0).toUpperCase()||'U'}</Text>
   </Pressable>
  </ScreenHeader>
  <SectionList ref={list} sections={summary.sections} stickySectionHeadersEnabled
   contentContainerStyle={{paddingHorizontal: 20,paddingBottom:16}} keyboardShouldPersistTaps="handled"
   refreshing={!loading&&busy} onRefresh={sync} keyExtractor={item=>item.client_id} extraData={highlight}
   ListHeaderComponent={<View style={{gap:12}}>
    <BakiPanel revision={now}/>
    {loading?<Skeleton height={120}/>:<Card>
     <Label>Today · {summary.count} {summary.count===1?'entry':'entries'}</Label>
     <Text style={{fontSize: typeScale.display,color:c.primary,fontWeight:'700'}}>{money(summary.todayTotal)}</Text>
     <Label>This month   {money(summary.monthTotal)}</Label>
    </Card>}
    {offline&&<Label>Offline · pending entries will sync automatically</Label>}
    <View style={{flexDirection:'row',justifyContent:'space-between'}}>
     <Link text={date?dayLabel(date):'Filter by date'} press={()=>open('dates')}/>
     {!!date&&<Link text="Clear" press={()=>{filter('')}}/>}
    </View>
   </View>}
   ListEmptyComponent={loading?<Skeleton height={80}/>:<Card><Label>{rows.length?'No matching entries':'No baki added yet'}</Label></Card>}
   renderSectionHeader={({section})=><View style={{backgroundColor:c.background,paddingVertical:12,flexDirection:'row',justifyContent:'space-between'}}>
    <Label>{section.title} · {section.data.length} {section.data.length===1?'entry':'entries'}</Label><Label>{money(section.total)}</Label>
   </View>}
   renderItem={({item})=><View style={{padding:14,borderRadius:14,marginBottom:6,flexDirection:'row',gap:12,
     backgroundColor:highlight===item.client_id?c.primaryPale:c.card}}>
    <View style={{flex:1}}><Label big>{item.party_name}</Label><Label>{item.item_name}</Label>{!!item.status&&<Status value={item.status}/>}</View>
    <View style={{alignItems:'flex-end',maxWidth:'48%'}}><Label big>{money(item.amount_paise)}</Label>
     <Label>{item.pending?'Pending · ':''}{formatTimeIST(Date.parse(item.occurred_at))}</Label></View>
   </View>}/>
  <View style={{paddingHorizontal:20,paddingVertical:8,gap:8,borderTopWidth:1,borderColor:c.cardBorder}}>
   {!!highlight&&<FadeSlideIn><Label>✓ Saved</Label></FadeSlideIn>}
   <Button label="Add baki" onPress={()=>open('add')}/>
  </View>
  {panel==='notifications'&&<BakiNotices close={close} showLedger={()=>{close();top()}}/>}
  {!!panel&&panel!=='notifications'&&<Sheet close={close} menu={panel==='menu'}>
   {panel==='menu'&&<>
    <Link text="Profile" press={()=>open('profile')}/>
    <Link text="Change password" press={()=>open('password')}/>
    <Link text="Log out" press={logout}/>
   </>}
   {panel==='profile'&&<><Label big>Profile</Label><Label>{who.name}</Label><Label>{who.email}</Label></>}
   {panel==='password'&&<ChangePassword close={close}/>}
   {panel==='dates'&&<>
    <Label big>Filter by date</Label>
    <Link text="All days" press={()=>{filter('');close();top()}}/>
    {dates.map(key=><Link key={key} text={dayLabel(key)} press={()=>{filter(key);close();top()}}/>)}
   </>}
   {panel==='add'&&<>
    <Label big>Add baki</Label>
    {(['partyName','itemName','amount','note'] as const).map((key,i)=><View key={key}>
     <Field label={['Party name','Item name','Amount ₹','Note (optional)'][i]} numeric={key==='amount'} value={draft[key]} set={v=>edit({...draft,[key]:v})}/>
     {i<2&&<View style={{flexDirection:'row',flexWrap:'wrap'}}>{[...new Set(rows.map(r=>i?r.item_name:r.party_name))]
      .filter(v=>v.toLowerCase().startsWith(draft[key].toLowerCase())).slice(0,3).map(v=><Link key={v} text={v} press={()=>edit({...draft,[key]:v})}/>)}</View>}
    </View>)}
    <Button label="Save" disabled={saving||!valid} onPress={()=>Alert.alert('Add baki?','You cannot edit or delete this after saving',
     [{text:'Cancel'},{text:'Confirm',onPress:save}])}/>
   </>}
  </Sheet>}
 </SafeAreaView>
}
function ChangePassword({close}:{close:()=>void}){
 const [current,setCurrent]=useState(''),[next,setNext]=useState(''),[repeat,setRepeat]=useState(''),[busy,setBusy]=useState(false);
 async function change(){
  const issue=validateNewPasswordForm(current,next,repeat);
  if(issue){Alert.alert('Change password',issue);return}
  setBusy(true);
  try{
   const result=await authedRequest('/api/auth/change-password',{method:'POST',body:{currentPassword:current,newPassword:next}});
   if(result.kind==='ok'){close();Alert.alert('Password changed')}
   else Alert.alert('Change password',failureText(result));
  }finally{setBusy(false)}
 }
 return <><Label big>Change password</Label>
  <PasswordField label="Current password" value={current} onChangeText={setCurrent}/>
  <PasswordField label="New password" value={next} onChangeText={setNext}/>
  <PasswordField label="Confirm new password" value={repeat} onChangeText={setRepeat}/>
  <Button label="Change password" onPress={change} disabled={busy}/>
 </>
}
