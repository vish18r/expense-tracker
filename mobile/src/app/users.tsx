import { withScreen } from '../ui/Screen';
import {useCallback,useEffect,useState,useRef} from 'react';
import { space } from '../ui/designTokens';
import { Alert, Pressable, View } from 'react-native';
import { scale as typeScale } from '../typography';

/** Bordered action box used for the per-user actions (View, Resend, Disable, Activity). */
function ActionBox({ text, press }: { text: string; press: () => void }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={press}
      style={{ borderWidth: 1, borderColor: c.cardBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: space.xs, minHeight: 36, justifyContent: 'center' }}>
      <Text style={{ color: c.primary, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}
import { AppText as Text } from '../ui/AppText';
import SearchBar from '../components/SearchBar';
import {router} from 'expo-router';
import {useTheme} from '../themeMode';
import {dashboardRoute} from '../viewRoutes';
import Skeleton from '../ui/Skeleton';
import {useRole} from '../useRole';
import {request} from '../shop';
import {fetchMeCached as fetchMe} from '../api/offlineReads';
import Button from '../components/Button';
import FadeSlideIn from '../components/FadeSlideIn';
import {Page,Card,Label,Link,Sheet,Field,Bars} from '../components/ShopUI';
import {Card as KitCard} from '../ui/kit';
import {istDateKey} from '../collectionStats';

type User={id:string;first_name:string;last_name:string;role:string;shop_name:string;phone_number:string;email:string;
 enabled:boolean;must_change_password:boolean;entries:number;members:number;last_login_at:string};
type Overview={total:number;active:number;admins:number;members:number;disabled:number;registrations:number;days:{day_key:string;registrations:number}[]};
const blank={firstName:'',lastName:'',email:'',mobile:'',shopName:''};
function Users(){ return <UserList key={useRole()}/> }
function UserList(){
 const c=useTheme();
 const role=useRole(),root=role==='SUPER_ADMIN';
 const [rows,setRows]=useState<User[]>([]),[owner,setOwner]=useState<User>(),[admins,showAdmins]=useState(false);
 const [stats,setStats]=useState<Overview>(),[page,setPage]=useState(0),[busy,working]=useState(false);
 const [form,edit]=useState(blank),[open,toggle]=useState(false),[shop,setShop]=useState('');
 const [audit,setAudit]=useState<string[]>([]);
 const [query,setQuery]=useState('');
 const [visibleCount,setVisibleCount]=useState(15);
 useEffect(()=>setVisibleCount(15),[query,page,admins,owner]);
 const [searchVersion,resetSearch]=useState(0);
 const [expanded,setExpanded]=useState<Record<string,User[]>>({});
 const generation=useRef(0);
 const load=useCallback(async()=>{
  if(!root&&role!=='ADMIN')return;
  const version=++generation.current;
  working(true);
  try{
   const path=admins?'admin/admins':'users';
   const [me,result]=await Promise.all([fetchMe(),
     request<User[]>(path+'?general='+(!admins)+'&page='+page+(owner?'&parent='+owner.id:''))]);
   if(version!==generation.current)return;
   setShop(me.shopName||me.firstName+' Shop');
   setRows(result);
   if(root){
    const overview=await request<Overview>('admin/overview');
    if(version===generation.current)setStats(overview);
   }
  }catch{if(version===generation.current)Alert.alert('Could not load users')}finally{if(version===generation.current)working(false)}
 },[role,root,page,owner,admins]);
 useEffect(()=>{void load();return ()=>{generation.current++}},[load]);
 async function save(path:string,body?:unknown){
  if(busy)return;
  working(true);
  try{
   const result=await request<{sent?:boolean;id:string;emailError?:string;passwordUnchanged?:boolean}>(path,'POST',body);
   toggle(false);edit(blank);
   if(result.sent===false){
    const status=result.passwordUnchanged?'The password was not changed.':
     path==='users'?'The account was saved.':'Check the account before retrying.';
    if(result.emailError==='NOT_CONFIGURED'){
     Alert.alert('Email setup required',status+' Ask the service administrator to configure email, then use Resend.');
    }else{
     Alert.alert('Email could not be sent',status+' Check the email address and mail service before trying again.',[
      {text:'Later'},{text:'Resend',onPress:()=>void save('users/'+result.id+'/reset-password')}]);
    }
   }
   if(result.sent)Alert.alert('Email sent','The temporary password expires in 72 hours.');
   if(path==='users'){
    setQuery('');
    resetSearch(v=>v+1);
    setExpanded({});
    if(admins||page!==0){
     setRows([]);
     showAdmins(false);
     setPage(0);
     return; // The changed tab or page triggers the scoped reload.
    }
   }
   await load();
  }catch(e){Alert.alert('Could not save',String(e))}finally{working(false)}
 }

 async function toggleSubs(u:User){
  if(expanded[u.id]){setExpanded(e=>{const next={...e};delete next[u.id];return next});return}
  try{
   const list=await request<User[]>('users?general=true&page=0&parent='+u.id);
   setExpanded(e=>({...e,[u.id]:list}));
  }catch{Alert.alert('Could not load sub users')}
 }

 if(!root&&role!=='ADMIN')return null;
 const q=query.trim().toLowerCase();
 const shown=q?rows.filter(u=>[u.first_name,u.last_name,u.email,u.phone_number,u.role].join(' ').toLowerCase().includes(q)):rows;
 const days:Record<string,number>={};
 for(let i=29;i>=0;i--)days[istDateKey(Date.now()-i*86400000)]=0;
 stats?.days.forEach(d=>{days[d.day_key]=d.registrations});
 return <Page title="User management" refresh={load} busy={busy}>
  {stats&&<FadeSlideIn><Card><Label big>{stats.total} registered</Label>
   <Label>{stats.admins} admins · {stats.members} general users</Label>
   <Label>{stats.active} active in 7 days · {stats.registrations} new this week · {stats.disabled} disabled</Label>
   <Label>Registrations · 30 days</Label>
   <View style={{flexDirection:'row',alignItems:'flex-end',height:64,gap:3}}>{Object.entries(days).map(([day,v])=>
    <View key={day} accessibilityLabel={day+' '+v} style={{flex:1,borderRadius:4,height:2+60*v/Math.max(1,...Object.values(days)),backgroundColor:c.primary}}/>)}</View>
  </Card></FadeSlideIn>}
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:space.xs,marginTop:space.xs}}>
   <Label big>Users ({rows.length})</Label>
   <Button label="+ Add subuser" disabled={busy} style={{width:'auto',marginBottom:0,paddingHorizontal:space.sm}} onPress={()=>{edit({...blank,shopName:owner?.shop_name||shop});toggle(true)}}/>
  </View>
  <SearchBar key={searchVersion} onChange={setQuery} label="Search users"/>
  {root?<View style={{flexDirection:'row'}}>
   {['Admins','General users'].map((tab,i)=><Link key={tab} text={(admins===(i===0)?'✓ ':'')+tab}
    press={()=>{showAdmins(i===0);setOwner(undefined);setPage(0);setRows([])}}/>)}
  </View>:<Label big>My users</Label>}
  {busy&&!rows.length&&<Skeleton height={120}/>}
  {owner&&<Link text="← Back to all users" press={()=>{setOwner(undefined);setPage(0);setRows([])}}/>}
  {owner&&<Label big>{owner.shop_name||owner.first_name}</Label>}
  {audit.length>0&&<Card>{audit.map((line,i)=><Label key={i}>{line}</Label>)}<Link text="Close activity" press={()=>setAudit([])}/></Card>}
  {!shown.length&&!busy&&<Label>{q?'No matches on this page. Try a different search.':'No users found.'}</Label>}
  {shown.slice(0,visibleCount).map(u=><KitCard key={u.id} style={{alignItems:'stretch'}}>
   <View style={{flexDirection:'row',alignItems:'flex-start',gap:12}}>
    <View style={{width:40,height:40,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:c.primaryPale}}>
     <Text style={{color:c.primary,fontWeight:'700'}}>{((u.first_name[0]||'')+(u.last_name[0]||'')).toUpperCase()}</Text>
    </View>
    <View style={{flex:1,minWidth:0,gap:space.xxs}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:space.xs}}>
      <Text numberOfLines={1} ellipsizeMode="tail" style={{flexShrink:1,fontWeight:'600',fontSize:typeScale.heading,color:c.textPrimary}}>{u.first_name} {u.last_name}</Text>
      <View style={{flexShrink:0,paddingHorizontal:space.xs,paddingVertical:2,borderRadius:10,backgroundColor:c.primaryPale}}>
       <Text style={{color:c.primary,fontSize:typeScale.caption,fontWeight:'600'}}>{u.role.replace('_',' ')}</Text>
      </View>
     </View>
    </View>
   </View>
   <Label>{u.email}</Label>
   <Label>{u.phone_number}</Label>
   <Label>{u.shop_name}</Label>
   <Label>{!u.enabled?'Disabled':u.must_change_password?'Password not changed yet':'Active'} · {u.entries} entries</Label>
   <Label>Last login · {u.last_login_at?new Date(u.last_login_at).toLocaleString():'Never'}</Label>
   {u.role==='ADMIN'&&<Link text={(expanded[u.id]?'Hide':'Show')+' sub users ('+u.members+')'} press={()=>void toggleSubs(u)}/>}
   {expanded[u.id]?.map(s=><View key={s.id} style={{paddingLeft:12,paddingVertical:space.xxs}}>
    <Label big>{s.first_name} {s.last_name}</Label>
    <Label>{s.email} · {s.phone_number}</Label>
    <Label>{!s.enabled?'Disabled':s.must_change_password?'Password not changed yet':'Active'}</Label>
    <Link text="Open account" press={()=>router.push(dashboardRoute(s.id,false))}/>
   </View>)}
   {expanded[u.id]&&!expanded[u.id].length&&<Label>No sub users yet</Label>}
   {u.role==='ADMIN'&&<Link text={'View '+u.members+' general users'} press={()=>{setOwner(u);showAdmins(false);setPage(0);setRows([])}}/>}
   <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:space.xs,marginTop:space.xxs}}>
   <ActionBox text="View" press={()=>router.push(dashboardRoute(u.id,u.role!=='GENERAL_USER'))}/>
   {u.role!=='SUPER_ADMIN'&&['reset-password',u.enabled?'disable':'enable'].map(action=>{
    const text=action==='reset-password'?(u.must_change_password?'Resend':'Reset password'):u.enabled?'Disable':'Enable';
    return <ActionBox key={action} text={text} press={()=>Alert.alert(text+'?',u.first_name,[{text:'Cancel'},{text:'Confirm',onPress:()=>void save('users/'+u.id+'/'+action)}])}/>
   })}
   <ActionBox text="Activity" press={async()=>{try{
     const list=await request<{action:string;occurred_at:string;actor_id:string}[]>('users/'+u.id+'/audit');
     setAudit(list.length?list.map(e=>e.action+' · '+new Date(e.occurred_at).toLocaleString()+' · '+e.actor_id):['No activity']);
    }catch{Alert.alert('Could not load activity')}}}/>
   </View>
  </KitCard>)}
  {shown.length>visibleCount&&<Link text="Show more users" press={()=>setVisibleCount(n=>n+15)}/>}
  {page>0&&<Link text="Previous" press={()=>setPage(page-1)}/>}
  {rows.length===100&&<Link text="Next" press={()=>setPage(page+1)}/>}
  {open&&<Sheet close={()=>toggle(false)}><Label big>Create general user</Label>
   {(['firstName','lastName','email','mobile','shopName'] as const).map((key,i)=><Field key={key}
    label={['First name','Last name','Email','Mobile','Shop name'][i]} value={form[key]} numeric={key==='mobile'}
    locked={key==='shopName'&&(!root||!!owner)} set={v=>edit({...form,[key]:v})}/>)}
   <Button label="Create and email password" disabled={busy||Object.values(form).some(v=>!v.trim())} onPress={()=>save('users',{...form,parentAdminId:owner?.id})}/>
  </Sheet>}
 </Page>
}

export default withScreen(Users, { keyboard:true });
