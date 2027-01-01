import { withScreen } from '../ui/Screen';
import {BakiPanel,Status} from '../components/Baki';
import {Blocked,Waiting,Summary,Header,type Profile,type Metrics} from '../components/ViewedDashboard';
import {useCallback,useEffect,useState,useRef} from 'react';
import { Alert, View } from 'react-native';
import {useLocalSearchParams,usePathname} from 'expo-router';
import {useRole} from '../useRole';
import MemberBook from '../components/MemberBook';
import {Row,request,exportRows} from '../shop';
import {readThroughCache as cachedRead} from '../api/offlineReads';
import {istDateKey,formatTimeIST,shiftDay} from '../collectionStats';
import {Page,Card,Label,Link,Sheet,Field,Bars} from '../components/ShopUI';
import Button from '../components/Button';
import FadeSlideIn from '../components/FadeSlideIn';
import Stagger from '../ui/Stagger';
import {haptic} from '../ui/motion';

const blank={partyName:'',itemName:'',amount:'',note:'',dueDate:'',reason:''};
const money=(n:number)=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2});
const day=(row:Row)=>istDateKey(Date.parse(row.occurred_at));
const total=(rows:Row[])=>rows.reduce((n,row)=>n+Number(row.amount_paise),0);
function totals(rows:Row[],key:(r:Row)=>string,top=false){
 const map=new Map<string,number>();
 for(const row of rows)map.set(key(row),(map.get(key(row))||0)+row.amount_paise/100);
 const sorted=[...map].sort((a,b)=>top?b[1]-a[1]:a[0].localeCompare(b[0]));
 return Object.fromEntries(top?sorted.slice(0,10):sorted.slice(-14));
}

function Khata(){
 const role=useRole();
 return role==='GENERAL_USER'?<MemberBook/>:<Book key={role}/>;
}
export function Book({target}:{target?:string}){
 const [revision,refreshLedger]=useState(0);
 const [profile,setProfile]=useState<Profile>(),[metrics,setMetrics]=useState<Metrics>();
 const [denied,block]=useState(false),[more,setMore]=useState(false);
 const sequence=useRef(0);
 const role=useRole(),manager=role==='ADMIN'||role==='SUPER_ADMIN';
 const dashboard=usePathname()==='/shop-dashboard';
 const {user,party}=useLocalSearchParams<{user?:string;party?:string}>();
 const [saving,setSaving]=useState(false);
 const [limit,setLimit]=useState(50);
 const [rows,setRows]=useState<Row[]>([]),[busy,working]=useState(false);
 const [filters,setFilters]=useState({from:'',to:'',party:party||'',item:'',min:'',max:'',user:target||user||''});
 const [advanced,toggle]=useState(!!party),[deleted,include]=useState(false),[offline,setOffline]=useState(false);
 const [action,choose]=useState(''),[editing,select]=useState<Row>(),[form,edit]=useState(blank);
 const [history,setHistory]=useState<Row[]>([]),[saved,mark]=useState(false);
 const [names,setNames]=useState<Record<string,string>>({});
 const query=Object.entries({...filters,deleted:String(deleted)}).filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 const load=useCallback(async()=>{
  if(!manager)return;
  const version=++sequence.current;
  working(true);
  try{
   if(target){
    if(!manager){block(true);return}
    const dates=['from','to'].map(key=>key+'='+encodeURIComponent(key==='from'?filters.from:filters.to)).filter(s=>!s.endsWith('=')).join('&');
    const base='users/'+target;
    const [person,summary,entries]=await Promise.all([
     cachedRead('shop:'+base+':profile',()=>request<Profile>(base)),cachedRead('shop:'+base+':metrics:'+dates,()=>request<Metrics>(base+'/dashboard?'+dates)),cachedRead('shop:'+base+':rows:'+query,()=>request<Row[]>(base+'/khata?'+query))]);
    if(version!==sequence.current)return;
    refreshLedger(n=>n+1);setProfile(person);setMetrics(summary);setRows(entries);setMore(entries.length===500);setLimit(50);
   }else{
    const entries:Row[]=[];
    for(let page=0;;page++){
     const batch=await cachedRead('shop:khata:'+query+':page:'+page,()=>request<Row[]>('khata?'+query+'&page='+page));
     entries.push(...batch);if(batch.length<500)break;
    }
    setRows(entries);
   }
   setOffline(false);
  }catch(e){
   if(version!==sequence.current)return;
   if(target&&e instanceof Error&&e.message==='VIEW_DENIED'){block(true);setRows([]);setProfile(undefined);setMetrics(undefined)}
   else setOffline(true);
  }finally{if(version===sequence.current)working(false)}
 },[manager,query,target,dashboard,filters.from,filters.to]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{if(manager&&!target)cachedRead('shop:users',()=>request<{id:string;first_name:string;last_name:string;role:string}[]>('users')).then(data=>
  setNames(Object.fromEntries(data.filter(u=>u.role==='GENERAL_USER').map(u=>[u.id,u.first_name+' '+u.last_name])))).catch(()=>{})},[manager,target]);
 if(target&&(!manager||denied))return <Blocked/>;
 if(target&&!profile)return offline?<Page back title="Dashboard"><Link text="Connection failed. Retry" press={load}/></Page>:<Waiting/>;
 if(!manager)return null;
 const today=istDateKey(Date.now()),monday=shiftDay(today,-((new Date(today).getUTCDay()+6)%7));
 const filtered=[...rows]
  .sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
 const active=filtered.filter(r=>!r.deleted_at);
 const start=(mode:string,row?:Row)=>{
  select(row);choose(mode);mark(false);
  edit(row?{partyName:row.party_name,itemName:row.item_name,note:row.note||'',amount:String(row.amount_paise/100),dueDate:row.due_date||'',reason:''}:blank);
 };
 const amountPaise=Math.round(Number(form.amount)*100);
 const valid=/^\d+(\.\d{1,2})?$/.test(form.amount)&&amountPaise>0&&amountPaise<=999999999999&&form.note.length<=500&&form.itemName.length<=120;
 async function save(){
  if(saving||busy)return;
  setSaving(true);
  try{
   const draft={itemName:form.itemName.trim(),amountPaise,note:form.note,dueDate:form.dueDate||null};
   if(manager&&editing)await request('khata/'+editing.id+(action==='Restore'?'/restore':''),
    action==='Edit'?'PUT':action==='Restore'?'POST':'DELETE',{...draft,clientId:editing.client_id,reason:form.reason});
   else return;
   choose('');mark(true);haptic.success();void load();
  }catch{Alert.alert('Could not save','Check the details and try again.')}finally{setSaving(false)}
 }
 async function nextPage(){
  if(!target||busy)return;
  const version=sequence.current;
  working(true);
  try{
   const batch=await cachedRead('shop:users:'+target+':khata:'+query+':page:'+Math.floor(rows.length/500),()=>request<Row[]>('users/'+target+'/khata?'+query+'&page='+Math.floor(rows.length/500)));
   if(version===sequence.current){setRows([...rows,...batch]);setMore(batch.length===500);setLimit(limit+50)}
  }catch(e){if(e instanceof Error&&e.message==='VIEW_DENIED')block(true);else setOffline(true)}
  finally{if(version===sequence.current)working(false)}
 }
 const fields=<>
   {action==='Edit'&&(['itemName','amount','note'] as const).map((key,i)=><View key={key}>
    <Field label={['Item name (optional)','Amount ₹','Note (optional)'][i]} numeric={key==='amount'} value={form[key]} set={v=>{mark(false);edit({...form,[key]:v})}}/>
   </View>)}
   {action==='Edit'&&<Field label="Due date (YYYY-MM-DD, optional)" value={form.dueDate} set={dueDate=>edit({...form,dueDate})}/>}
   {manager&&<Field label="Reason (required)" value={form.reason} set={reason=>edit({...form,reason})}/>}
   <Button label={action} disabled={saving||busy||!valid||(manager&&!form.reason.trim())}
    onPress={()=>Alert.alert(action+'?',form.reason,[{text:'Cancel'},{text:'Confirm',onPress:save}])}/>
 </>;
 return <Page back={!!target} title={dashboard||target?'Dashboard':'Khata book'} busy={busy} refresh={load}>
  {profile&&<Header profile={profile} root={role==='SUPER_ADMIN'}/>}
  {target&&<BakiPanel target={target} revision={revision} changed={load}/>}
  {metrics&&(target||(dashboard&&!offline))&&<Summary data={metrics}/>}
  {offline&&<Label>{'Unable to refresh. Check the filters and connection.'}</Label>}
  {saved&&<FadeSlideIn><Label big>✓ Saved</Label></FadeSlideIn>}
  {manager&&<Card>
   <Link text={advanced?'Hide filters':'Filter entries'} press={()=>toggle(!advanced)}/>
   {advanced&&<>
    {(Object.keys(filters).filter(k=>!target||k!=='user') as (keyof typeof filters)[]).map((key,i)=><Field key={key} value={filters[key]}
      label={['From YYYY-MM-DD','To YYYY-MM-DD','Party','Item','Minimum ₹','Maximum ₹','User ID'][i]}
      set={v=>setFilters({...filters,[key]:v})}/>)}
    {Object.entries(names).map(([id,name])=><Link key={id} text={name} press={()=>setFilters({...filters,user:id})}/>)}
    <Link text={deleted?'Hide deleted':'Include deleted'} press={()=>include(!deleted)}/>
   </>}
   <Link text="Share CSV" press={()=>exportRows(query).catch(()=>Alert.alert('Export failed'))}/>
  </Card>}
  {!target&&(!dashboard||offline||!metrics)&&<><Card><Label big>{money(total(active))} · {active.length} entries</Label>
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
  </>}
  {!filtered.length&&<Label>No entries yet</Label>}
  {!dashboard&&filtered.slice(0,limit).map((r,i)=><Stagger key={r.id} index={i}><Card>
   <Label big>{r.party_name} · {money(r.amount_paise)}</Label>
   <Label>{r.item_name} {r.note}</Label>
   {!r.deleted_at&&r.status&&<Status value={r.status}/>}
   {r.due_date&&<Label>Due {r.due_date}</Label>}
   <Label>{day(r)} · {formatTimeIST(Date.parse(r.occurred_at))} {r.pending?'· Pending':r.deleted_at?'· Deleted':r.revision?'· Edited':''}</Label>
   {manager&&<>{!target&&<Label>{names[r.added_by]||r.added_by}</Label>}<View style={{flexDirection:'row'}}>
    {(r.deleted_at?['Restore']:['Edit','Delete']).map(mode=><Link key={mode} text={mode} press={()=>start(mode,r)}/>)}
    {!!r.revision&&<Link text="History" press={()=>request<Row[]>('khata/'+r.id+'/history').then(setHistory).catch(()=>Alert.alert('Could not load history'))}/>}
   </View></>}
  </Card></Stagger>)}
  {!dashboard&&filtered.length>limit&&<Link text="Show more" press={()=>setLimit(limit+50)}/>}
  {target&&more&&limit>=filtered.length&&<Link text="Show more" press={nextPage}/>}
  {history.length>0&&<Sheet close={()=>setHistory([])}><Label big>History</Label>{history.map(r=><Card key={r.id}>
    <Label>{r.action} · {r.reason}</Label><Label>{r.party_name} · {r.item_name} · {money(r.amount_paise)} · {r.note}</Label>
  </Card>)}</Sheet>}
  {!!action&&<Sheet close={()=>choose('')}><Label big>{action}</Label>
   {editing&&<Label>Previous · {editing.party_name} · {editing.item_name} · {money(editing.amount_paise)} · {editing.note}</Label>}
   {fields}
  </Sheet>}
 </Page>
}

export default withScreen(Khata, { keyboard:true });
