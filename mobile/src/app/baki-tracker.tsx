import {useCallback,useState,useRef} from 'react';
import {router,useFocusEffect} from 'expo-router';
import {View,Alert,Pressable} from 'react-native';
import {Page,Card,Link,Label,Field} from '../components/ShopUI';
import {Balance,progress,rupees,statusLabel,when} from '../baki';
import {Status} from '../components/Baki';
import {dashboardRoute} from '../viewRoutes';
import {request,exportRows} from '../shop';
import {useRole} from '../useRole';
import {useTheme} from '../themeMode';
import SearchBar from '../components/SearchBar';
import Skeleton from '../ui/Skeleton';
import {Blocked} from '../components/ViewedDashboard';

type Report={summary:{total:number;received:number;waived:number;due:number;owing:number;overdue:number;members:number};rows:Balance[]};
export default function Tracker(){
 const role=useRole(),c=useTheme();
 const [filters,apply]=useState({q:'',status:'',shop:'',admin:'',overdue:'',sort:'due'});
 const [report,update]=useState<Report>(),[page,setPage]=useState(0),[busy,working]=useState(false),[error,fail]=useState(false);
 const [admins,list]=useState<{id:string;first_name:string;shop_name:string}[]>([]),[open,toggle]=useState(false);
 const change=useCallback((key:keyof typeof filters,value:string)=>{
  apply(old=>({...old,[key]:value}));setPage(0);
 },[]);
 const search=useCallback((v:string)=>change('q',v),[change]);
 const query=Object.entries(filters).filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 const allowed=role==='ADMIN'||role==='SUPER_ADMIN',version=useRef(0);
 const load=useCallback(async()=>{
  if(!allowed)return;
  const id=++version.current;
  working(true);
  try{
   const result=await request<Report>('khata/tracker?'+query+'&page='+page);
   if(id===version.current){update(result);fail(false)}
  }catch{if(id===version.current){fail(true);update(undefined)}}
  finally{if(id===version.current)working(false)}
 },[query,page,allowed,role]);
 useFocusEffect(useCallback(()=>{void load();return ()=>{version.current++}},[load]));
 useFocusEffect(useCallback(()=>{
  if(role!=='SUPER_ADMIN'||!open)return;
  let live=true;
  async function fetchAdmins(){
   const all:typeof admins=[];
   for(let n=0;live;n++){
    const batch=await request<typeof admins>('admin/admins?page='+n);
    all.push(...batch);if(batch.length<100)break;
   }
   if(live)list(all);
  }
  void fetchAdmins().catch(()=>{if(live)Alert.alert('Could not load admins')});
  return ()=>{live=false}
 },[role,open]));
 if(!allowed)return <Blocked/>;
 const s=report?.summary;
 return <Page title="Baki tracker" busy={busy} refresh={load}>
  <SearchBar label="Search name, mobile or email" onChange={search}/>
  <View style={{flexDirection:'row',justifyContent:'space-between'}}>
   <Link text={open?'Hide filters':'Filter and sort'} press={()=>toggle(!open)}/>
   <Link text="Share CSV" press={()=>exportRows(query,'khata/tracker').catch(()=>Alert.alert('Could not export'))}/>
  </View>
  {open&&<Card>
   <Field label="Shop name" value={filters.shop} set={v=>change('shop',v)}/>
   <View style={{flexDirection:'row',flexWrap:'wrap'}}>{['','OPEN','PARTIALLY_PAID','PAID'].map(v=>
    <Link key={v} text={(filters.status===v?'✓ ':'')+(v?statusLabel(v):'All')} press={()=>change('status',v)}/>)}</View>
   <Link text={(filters.overdue?'✓ ':'')+'Overdue only'} press={()=>change('overdue',filters.overdue?'':'true')}/>
   <Label>Sort by</Label><View style={{flexDirection:'row',flexWrap:'wrap'}}>{['due','lastPayment','name'].map((v,i)=>
    <Link key={v} text={(filters.sort===v?'✓ ':'')+['Still due','Last payment','Name'][i]} press={()=>change('sort',v)}/>)}</View>
   {role==='SUPER_ADMIN'&&<>
    <Link text="All admins" press={()=>change('admin','')}/>
    {admins.map(a=><Link key={a.id} text={(filters.admin===a.id?'✓ ':'')+a.first_name+' · '+(a.shop_name||'Shop')} press={()=>change('admin',a.id)}/>)}
   </>}
  </Card>}
  {error&&<Link text="Could not load tracker · Retry" press={load}/>}
  {busy&&!s&&<Skeleton height={148}/>}
  {s&&<Card><Label big>Still due   {rupees(s.due)}</Label>
   <Label>Total baki   {rupees(s.total)}</Label><Label>Received   {rupees(s.received)}</Label>
   <Label>Waived   {rupees(s.waived)}</Label>
   <Label>{s.owing} users with dues · {s.overdue} overdue</Label>
  </Card>}
  {report&&!report.rows.length&&<Label>No matching users</Label>}
  {report?.rows.map(b=><Pressable key={b.id} accessibilityRole="button" onPress={()=>router.push(dashboardRoute(b.id))}><Card>
   <Label big>{b.name} ›</Label>
   <Label>{b.shop_name} {b.overdue?'· Overdue':''}</Label>
   <Status value={b.status}/><Label big>Due {rupees(b.due)}</Label>
   <Label>Paid {rupees(b.paid)} of {rupees(b.total)}</Label>
   <View style={{height:7,borderRadius:5,backgroundColor:c.primaryPale}}>
    <View style={{height:7,borderRadius:5,backgroundColor:c.primary,width:`${100*progress(b)}%`}}/>
   </View>
   <Label>Last payment · {when(b.last_payment)}</Label>
   <Label>Last reminder · {when(b.last_reminder)}</Label>
   {!!b.failed&&<Label>Email failed, will retry</Label>}
  </Card></Pressable>)}
  {page>0&&<Link text="Previous" press={()=>setPage(page-1)}/>}
  {s&&s.members>(page+1)*50&&<Link text="Next" press={()=>setPage(page+1)}/>}
 </Page>
}