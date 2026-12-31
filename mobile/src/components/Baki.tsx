import { AppText as Text } from '../ui/AppText';
import {useInbox,fetchNotifications,changeNotices} from '../api/notifications';
import { space } from '../ui/designTokens';
import {useEffect,useState,useRef} from 'react';
import { Alert, View } from 'react-native';
import {Circle,Svg} from 'react-native-svg';
import {randomUUID} from 'expo-crypto';
import {Balance,Ledger,Payment,parsePaise,progress,rupees,statusLabel,when} from '../baki';
import {request} from '../shop';
import {useTheme} from '../themeMode';
import {useRole} from '../useRole';
import {Card,Label,Link,Field,Sheet} from './ShopUI';
import Button from './Button';
import FadeSlideIn from './FadeSlideIn';
import {istDateKey} from '../collectionStats';

export function Status({value}:{value:string}){
 const c=useTheme();
 return <Text style={{alignSelf:'flex-start',paddingHorizontal:10,paddingVertical:5,borderRadius:14,
  backgroundColor:c.primaryPale,color:c.primaryDark,fontWeight:'600'}}>{statusLabel(value)}</Text>
}
function BalanceCard({b}:{b:Balance}){
 const c=useTheme(),ratio=progress(b);
 return <Card><View style={{flexDirection:'row',alignItems:'center',gap:space.sm}}>
  <View style={{width:84,height:84,alignItems:'center',justifyContent:'center'}}>
   <Svg width={84} height={84} style={{position:'absolute'}}>
    <Circle cx={42} cy={42} r={35} stroke={c.primaryPale} strokeWidth={8} fill="none"/>
    <Circle cx={42} cy={42} r={35} stroke={c.primary} strokeWidth={8} fill="none"
     strokeDasharray={[220,220]} strokeDashoffset={220*(1-ratio)} rotation={-90} origin="42,42"/>
   </Svg>
   <Label big>{Math.floor(ratio*100)}%</Label>
  </View>
  <View style={{flex:1,gap:space.xxs}}><Label>Still due</Label><Label big>{rupees(b.due)}</Label><Status value={b.status}/></View>
 </View>
 <Label>Total baki   {rupees(b.total)}</Label><Label>Paid   {rupees(b.paid)}</Label>
 {!!b.waived&&<Label>Received {rupees(b.received)} · Waived {rupees(b.waived)}</Label>}
 {!!b.failed&&<Label>Email failed, will retry</Label>}
 </Card>
}
type Mode='PAYMENT'|'WAIVER'|'REVERSAL';
const labels={PAYMENT:'Record payment',WAIVER:'Waive',REVERSAL:'Reverse'};
function RecordSheet({mode,b,original,close,done}:{mode:Mode;b:Balance;original?:Payment;close:()=>void;done:()=>void}){
 const [value,set]=useState(''),[method,pick]=useState('CASH'),[note,write]=useState(''),[date,setDate]=useState('');
 const [reason,explain]=useState(''),[busy,working]=useState(false);
 const id=useRef(randomUUID()),lock=useRef(false);
 const amount=original?.amount_paise??parsePaise(value);
 const after=b.due+(original?amount:-amount);
 const paidAt=date?Date.parse(date+'T00:00:00+05:30'):undefined;
 const invalidDate=paidAt!==undefined&&(!Number.isFinite(paidAt)||paidAt>Date.now()||istDateKey(paidAt)!==date);
 const valid=amount>0&&after>=0&&!invalidDate&&note.length<=500&&reason.length<=500&&(mode==='PAYMENT'||!!reason.trim());
 async function submit(){
  if(lock.current||!valid)return;
  lock.current=true;working(true);
  try{
   const path='khata/payments'+(original?'/'+original.id+'/reverse':'');
   await request(path,'POST',original?{clientId:id.current,reason}:{
    userId:b.id,clientId:id.current,amountPaise:amount,method:mode==='WAIVER'?'OTHER':method,
    type:mode,note,reason,paidAt:paidAt===undefined?undefined:new Date(paidAt).toISOString()});
   done();
  }catch{Alert.alert('Payment not confirmed','Check your connection and the latest balance. Retry here to reuse this request.')}
  finally{lock.current=false;working(false)}
 }
 return <Sheet close={()=>{if(!busy)close()}}>
  <Label big>{labels[mode]}</Label><Label>{b.name} · Due {rupees(b.due)}</Label>
  {original?<Label>{rupees(amount)} · {when(original.paid_at)}</Label>:<>
   <Field label="Amount in rupees" numeric value={value} set={set}/>
   <Link text="Full remaining" press={()=>set((b.due/100).toFixed(2))}/>
   {mode==='PAYMENT'&&<View style={{flexDirection:'row',flexWrap:'wrap'}}>{['CASH','UPI','CARD','BANK','OTHER'].map(m=>
    <Link key={m} text={(method===m?'✓ ':'')+m} press={()=>pick(m)}/>)}</View>}
   <Field label="Note (optional)" value={note} set={write}/>
   <Field label="Date YYYY-MM-DD (blank for now)" value={date} set={setDate}/>
   {invalidDate&&<Label>Choose a valid date up to today.</Label>}
  </>}
  {mode!=='PAYMENT'&&<Field label="Reason (required)" value={reason} set={explain}/>}
  <Label>{after<0?'Amount exceeds remaining baki.':'Still due after this '+(original?'reversal':mode==='WAIVER'?'waiver':'payment')+': '+rupees(after)}</Label>
  <Button label={labels[mode]} disabled={busy||!valid} onPress={()=>Alert.alert(labels[mode]+'?',rupees(amount)+' · '+b.name,
    [{text:'Cancel'},{text:'Confirm',onPress:submit}])}/>
 </Sheet>
}

export function BakiPanel({target,revision,changed}:{target?:string;revision:number;changed?:()=>void}){
 const root=useRole()==='SUPER_ADMIN'&&!!target;
 const [ledger,update]=useState<Ledger>(),[page,setPage]=useState(0),[retry,reload]=useState(0);
 const [mode,choose]=useState<Mode>(),[original,select]=useState<Payment>(),[error,fail]=useState(false);
 const [saved,mark]=useState(false),[sending,send]=useState(false),[expanded,expand]=useState(false);
 const path=target?'users/'+target+'/ledger':'me/ledger';
 useEffect(()=>{
  let live=true;
  request<Ledger>(path+'?page='+page).then(result=>{if(live){update(result);fail(false)}})
   .catch(()=>{if(live){fail(true);update(undefined)}});
  return ()=>{live=false};
 },[path,page,revision,retry]);
 if(!ledger)return error?<Link text="Balance unavailable · Retry online" press={()=>reload(n=>n+1)}/>:<Label>Loading balance…</Label>;
 const b=ledger.balance;
 function start(kind:Mode,payment?:Payment){choose(kind);select(payment);mark(false)}
 async function remind(){
  if(sending)return;
  send(true);
  try{await request('khata/reminders/'+b.id,'POST');Alert.alert('Reminder queued');reload(n=>n+1)}
  catch(e){Alert.alert(e instanceof Error&&e.message==='REMINDER_LIMIT'?'Reminder already sent today':'Could not send reminder')}
  finally{send(false)}
 }
 return <>
  <BalanceCard b={b}/>
  {saved&&<FadeSlideIn><Label big>✓ Saved</Label></FadeSlideIn>}
  {root&&b.due>0&&<>
   <Button label="Record payment" onPress={()=>start('PAYMENT')}/>
   <View style={{flexDirection:'row'}}><Link text="Waive" press={()=>start('WAIVER')}/>
    <Link text="Send reminder" press={()=>Alert.alert('Send reminder?',b.name,[{text:'Cancel'},{text:'Send',onPress:remind}])}/></View>
  </>}
  <Card><Link text={expanded?'Payments  ▴':'Payments  ▾'} press={()=>expand(!expanded)}/>
   {expanded&&<>
    {!ledger.payments.length&&<Label>No payments yet</Label>}
    {ledger.payments.map(p=><View key={p.id} style={{gap:space.xxs,paddingVertical:space.xs}}>
     <Label big><Text style={{textDecorationLine:p.reversed_reason?'line-through':'none'}}>{p.type} · {rupees(p.amount_paise)}</Text></Label>
     <Label>{p.method} · {when(p.paid_at)} · {p.recorder}</Label>
     {!!p.reason&&<Label>{p.reason}</Label>}
     {!!p.reversed_reason&&<Label>Reversed · {p.reversed_reason}</Label>}
     {root&&p.type!=='REVERSAL'&&!p.reversed_reason&&<Link text="Reverse" press={()=>start('REVERSAL',p)}/>}
    </View>)}
    {page>0&&<Link text="Newer payments" press={()=>setPage(page-1)}/>}
    {ledger.payments.length===50&&<Link text="Older payments" press={()=>setPage(page+1)}/>}
   </>}
  </Card>
  {root&&mode&&<RecordSheet mode={mode} b={b} original={original} close={()=>choose(undefined)} done={()=>{
   choose(undefined);mark(true);setPage(0);reload(n=>n+1);changed?.();
  }}/>}
 </>
}

export function BakiNotices({close,showLedger}:{close:()=>void;showLedger:()=>void}){
 const {rows}=useInbox();
 const items=rows.filter(n=>n.type==='PAYMENT');
 const [loading,setLoading]=useState(true),[error,fail]=useState(false);
 useEffect(()=>{void fetchNotifications('payments').catch(()=>fail(true)).finally(()=>setLoading(false))},[]);
 return <Sheet close={close}><Label big>Notifications</Label>
  {error&&<Label>Showing saved notifications.</Label>}
  {loading&&!items.length?<Label>Loading…</Label>:!items.length?<Label>No notifications yet</Label>:<>
    <Link text="Mark all as read" press={()=>changeNotices('read',items)}/>
    {items.map(n=><Card key={n.id}>
      <Link text={(n.isRead?'':'Unread · ')+n.body} press={()=>{changeNotices('read',[n]);showLedger()}}/>
      <Label>{when(n.createdAt)}</Label><Link text="Dismiss" press={()=>changeNotices('dismiss',[n])}/>
    </Card>)}</>}
 </Sheet>
}
