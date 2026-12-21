import {useCallback,useEffect,useState} from 'react';
import {Alert,View} from 'react-native';
import {useLocalSearchParams,usePathname} from 'expo-router';
import {useRole} from '../useRole';
import {Row,addLocal,localRows,syncKhata,request,exportRows} from '../shop';
import {istDateKey,formatTimeIST,shiftDay} from '../collectionStats';
import {Page,Card,Label,Link,Sheet,Field,Bars} from '../components/ShopUI';
import Button from '../components/Button';
import FadeSlideIn from '../components/FadeSlideIn';
import SearchBar from '../components/SearchBar';
import {haptic} from '../ui/motion';

const blank={partyName:'',itemName:'',amount:'',note:'',reason:''};
const money=(n:number)=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2});
const day=(row:Row)=>istDateKey(Date.parse(row.occurred_at));
const total=(rows:Row[])=>rows.reduce((n,row)=>n+Number(row.amount_paise),0);
function totals(rows:Row[],key:(r:Row)=>string,top=false){
 const map=new Map<string,number>();
 for(const row of rows)map.set(key(row),(map.get(key(row))||0)+row.amount_paise/100);
 const sorted=[...map].sort((a,b)=>top?b[1]-a[1]:a[0].localeCompare(b[0]));
 return Object.fromEntries(top?sorted.slice(0,10):sorted.slice(-14));
}

export default function Khata(){
 const role=useRole(),member=role==='GENERAL_USER',manager=role==='ADMIN'||role==='SUPER_ADMIN';
 const dashboard=usePathname()==='/shop-dashboard';
 const {user}=useLocalSearchParams<{user?:string}>();
 const [limit,setLimit]=useState(50);
 const [rows,setRows]=useState<Row[]>([]),[q,search]=useState(''),[busy,working]=useState(false);
 const [filters,setFilters]=useState({from:'',to:'',party:'',item:'',min:'',max:'',user:user||''});
 const [advanced,toggle]=useState(false),[deleted,include]=useState(false),[offline,setOffline]=useState(false);
 const [action,choose]=useState(''),[editing,select]=useState<Row>(),[form,edit]=useState(blank);
 const [history,setHistory]=useState<Row[]>([]),[saved,mark]=useState(false);
 const [names,setNames]=useState<Record<string,string>>({});
 const query=member?'':Object.entries({...filters,deleted:String(deleted),q}).filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 const load=useCallback(async()=>{
  if(!member&&!manager)return;
  working(true);
  try{
   if(member){
    setRows(await localRows());
    await syncKhata();
    setRows(await localRows());
   }else{
    const entries:Row[]=[];
    for(let page=0;;page++){
     const batch=await request<Row[]>('khata?'+query+'&page='+page);
     entries.push(...batch);if(batch.length<500)break;
    }
    setRows(entries);
   }
   setOffline(false);
  }catch{setOffline(true)}finally{working(false)}
 },[member,manager,query]);
 useEffect(()=>{void load();if(member){const timer=setInterval(load,45000);return ()=>clearInterval(timer)}},[load,member]);
 useEffect(()=>{if(manager)request<{id:string;first_name:string;last_name:string;role:string}[]>('users').then(data=>
  setNames(Object.fromEntries(data.filter(u=>u.role==='GENERAL_USER').map(u=>[u.id,u.first_name+' '+u.last_name])))).catch(()=>{})},[manager]);
 if(!member&&!manager)return null;
 const today=istDateKey(Date.now()),monday=shiftDay(today,-((new Date(today).getUTCDay()+6)%7));
 const filtered=rows.filter(r=>!member||[r.party_name,r.item_name,r.note,r.amount_paise/100,day(r)].join(' ').toLowerCase().includes(q.toLowerCase()))
  .sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
 const active=filtered.filter(r=>!r.deleted_at);
 const start=(mode:string,row?:Row)=>{
  select(row);choose(mode);mark(false);
  edit(row?{partyName:row.party_name,itemName:row.item_name,note:row.note||'',amount:String(row.amount_paise/100),reason:''}:blank);
 };
 const amountPaise=Math.round(Number(form.amount)*100);
 const valid=form.partyName.trim()&&form.itemName.trim()&&/^\d+(\.\d{1,2})?$/.test(form.amount)&&amountPaise>0&&amountPaise<=999999999999&&form.note.length<=500&&form.partyName.length<=120&&form.itemName.length<=120;
 async function save(){
  if(busy)return;
  working(true);
  try{
   const draft={partyName:form.partyName.trim(),itemName:form.itemName.trim(),amountPaise,note:form.note};
   if(member&&action==='Add baki')await addLocal(draft);
   else if(manager&&editing)await request('khata/'+editing.id+(action==='Restore'?'/restore':''),
    action==='Edit'?'PUT':action==='Restore'?'POST':'DELETE',{...draft,clientId:editing.client_id,reason:form.reason});
   else return;
   choose('');mark(true);haptic.success();await load();
  }catch{Alert.alert('Could not save','Check the details and try again.')}finally{working(false)}
 }
 return <Page title={dashboard?'Dashboard':'Khata book'} busy={busy} refresh={load}>
  {offline&&<Label>{member?'Offline · pending entries will retry automatically':'Unable to refresh. Check the filters and connection.'}</Label>}
  {saved&&<FadeSlideIn><Label big>✓ Saved</Label></FadeSlideIn>}
  {!dashboard&&<SearchBar label="Party, item, amount or YYYY-MM-DD" onChange={search}/>}
  {manager&&<Card>
   <Link text={advanced?'Hide filters':'Filter entries'} press={()=>toggle(!advanced)}/>
   {advanced&&<>
    {(Object.keys(filters) as (keyof typeof filters)[]).map((key,i)=><Field key={key} value={filters[key]}
      label={['From YYYY-MM-DD','To YYYY-MM-DD','Party','Item','Minimum ₹','Maximum ₹','User ID'][i]}
      set={v=>setFilters({...filters,[key]:v})}/>)}
    {Object.entries(names).map(([id,name])=><Link key={id} text={name} press={()=>setFilters({...filters,user:id})}/>)}
    <Link text={deleted?'Hide deleted':'Include deleted'} press={()=>include(!deleted)}/>
   </>}
   <Link text="Share CSV" press={()=>exportRows(query).catch(()=>Alert.alert('Export failed'))}/>
  </Card>}
  <Card><Label big>{money(total(active))} · {active.length} entries</Label>
   <Label>Today   {money(total(active.filter(r=>day(r)===today)))}</Label>
   <Label>This week   {money(total(active.filter(r=>day(r)>=monday)))}</Label>
   <Label>This month   {money(total(active.filter(r=>day(r).slice(0,7)===today.slice(0,7))))}</Label>
  </Card>
  {(dashboard||manager)&&<>
   {manager&&<Bars title="By user · ₹" values={totals(active,r=>names[r.added_by]?names[r.added_by]+" · "+r.added_by.slice(0,6):r.added_by,true)}/>}
   <Bars title="By day · ₹" values={totals(active,day)}/>
   <Bars title="Top parties · ₹" values={totals(active,r=>r.party_name,true)}/>
   <Bars title="Top items · ₹" values={totals(active,r=>r.item_name,true)}/>
  </>}
  {member&&!dashboard&&<Button label="Add baki" onPress={()=>start('Add baki')}/>}
  {!filtered.length&&<Label>No entries yet</Label>}
  {!dashboard&&filtered.slice(0,limit).map(r=><Card key={r.id}>
   <Label big>{r.party_name} · {money(r.amount_paise)}</Label>
   <Label>{r.item_name} {r.note}</Label>
   <Label>{day(r)} · {formatTimeIST(Date.parse(r.occurred_at))} {r.pending?'· Pending':r.deleted_at?'· Deleted':r.revision?'· Edited':''}</Label>
   {manager&&<><Label>{names[r.added_by]||r.added_by}</Label><View style={{flexDirection:'row'}}>
    {(r.deleted_at?['Restore']:['Edit','Delete']).map(mode=><Link key={mode} text={mode} press={()=>start(mode,r)}/>)}
    {!!r.revision&&<Link text="History" press={()=>request<Row[]>('khata/'+r.id+'/history').then(setHistory).catch(()=>Alert.alert('Could not load history'))}/>}
   </View></>}
  </Card>)}
  {!dashboard&&filtered.length>limit&&<Link text="Show more" press={()=>setLimit(limit+50)}/>}
  {history.length>0&&<Sheet close={()=>setHistory([])}><Label big>History</Label>{history.map(r=><Card key={r.id}>
    <Label>{r.action} · {r.reason}</Label><Label>{r.party_name} · {r.item_name} · {money(r.amount_paise)} · {r.note}</Label>
  </Card>)}</Sheet>}
  {!!action&&<Sheet close={()=>choose('')}><Label big>{action}</Label>
   {editing&&<Label>Previous · {editing.party_name} · {editing.item_name} · {money(editing.amount_paise)} · {editing.note}</Label>}
   {(member||action==='Edit')&&(['partyName','itemName','amount','note'] as const).map((key,i)=><View key={key}>
    <Field label={['Party name','Item name','Amount ₹','Note (optional)'][i]} numeric={key==='amount'} value={form[key]} set={v=>edit({...form,[key]:v})}/>
    {member&&i<2&&<View style={{flexDirection:'row',flexWrap:'wrap'}}>{[...new Set(rows.map(r=>i?r.item_name:r.party_name))]
     .filter(v=>v.toLowerCase().startsWith(form[key].toLowerCase())).slice(0,3).map(v=><Link key={v} text={v} press={()=>edit({...form,[key]:v})}/>)}</View>}
   </View>)}
   {manager&&<Field label="Reason (required)" value={form.reason} set={reason=>edit({...form,reason})}/>}
   <Button label={action} disabled={busy||!valid||(manager&&!form.reason.trim())}
    onPress={()=>Alert.alert(action+'?',member?'You cannot edit or delete this after saving':form.reason,[{text:'Cancel'},{text:'Confirm',onPress:save}])}/>
  </Sheet>}
 </Page>
}