import { AppText as Text } from '../ui/AppText';
import {useEffect,useState} from 'react';
import { space } from '../ui/designTokens';
import {router,useLocalSearchParams} from 'expo-router';
import {request} from '../shop';
import {useWhoAmI} from '../useRole';
import {canView,dashboardName,dashboardRoute,deniedMessage} from '../viewRoutes';
import {Page,Card,Label,Link,Bars} from './ShopUI';
import Skeleton from '../ui/Skeleton';
import FadeSlideIn from './FadeSlideIn';
import {useTheme} from '../themeMode';


export type Profile={id:string;first_name:string;last_name:string;shop_name:string;role:string;enabled:boolean;must_change_password:boolean;last_login_at:string};
type Series={label:string;total:number}[];
export type Metrics={today:number;week:number;month:number;entries:number;total:number;days:Series;party_name:Series;item_name:Series};
type Shop=Metrics & {members:number;ranking:(Profile&{total:number;entries:number})[];
 recent:{party_name:string;item_name:string;updated_at:string;deleted_at:string;revision:number}[];
 trail:{action:string;occurred_at:string;actor_id:string}[]};
const money=(value:number)=>'₹'+(value/100).toLocaleString('en-IN',{minimumFractionDigits:2});
const time=(s:string)=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});
const values=(rows:Series)=>Object.fromEntries(rows.map(r=>[r.label,r.total/100]));

export function Blocked(){
 return <Page back title="Dashboard"><Card><Label>{deniedMessage}</Label></Card></Page>
}
export function Waiting(){
 return <Page back title="Dashboard"><Skeleton height={120}/><Skeleton height={180}/><Skeleton height={160}/></Page>
}
export function Header({profile,root}:{profile:Profile;root:boolean}){
 const c=useTheme(),name=dashboardName(profile);
 return <FadeSlideIn><Card>
  {root&&<Label>Admins › {profile.shop_name||'Shop'} › {name}</Label>}
  <Text style={{color:c.primary,fontWeight:'600'}}>Viewing {name}'s data</Text>
  <Label big>{name}</Label><Label>{profile.shop_name||'Shop name unavailable'}</Label>
  <Text style={{alignSelf:'flex-start',backgroundColor:c.primaryPale,color:c.primaryDark,borderRadius:12,padding:space.xs}}>
   {profile.role==='ADMIN'?'Admin':'General user'} · {!profile.enabled?'Disabled':profile.must_change_password?'Password not changed yet':'Active'}
  </Text>
  <Label>Last login · {profile.last_login_at?time(profile.last_login_at):'Never'}</Label>
 </Card></FadeSlideIn>
}
export function Summary({data,shop=false}:{data:Metrics;shop?:boolean}){
 return <><Card><Label big>{money(data.total)} · {data.entries} entries</Label>
  <Label>Today   {money(data.today)}</Label><Label>This week   {money(data.week)}</Label>
  <Label>This month   {money(data.month)}</Label></Card>
  {!shop&&data.entries>0&&<>
   <Bars title="By day · ₹" values={values([...data.days].reverse())}/>
   <Bars title="Top parties · ₹" values={values(data.party_name)}/>
   <Bars title="Top items · ₹" values={values(data.item_name)}/>
  </>}
 </>
}
export function AdminDashboard(){
 const {id}=useLocalSearchParams<{id:string}>(),who=useWhoAmI();
 if(!who.ready)return <Waiting/>;
 if(!canView(who.role,true)||!id)return <Blocked/>;
 return <ShopView key={id+who.role} id={id}/>
}
function ShopView({id}:{id:string}){
 const [page,setPage]=useState(0),[tick,refresh]=useState(0),[busy,setBusy]=useState(true);
 const [data,set]=useState<{profile:Profile;shop:Shop}>(),[error,fail]=useState('');
 useEffect(()=>{
  let current=true;setBusy(true);
  Promise.all([request<Profile>('users/'+id),request<Shop>('admin/admins/'+id+'/dashboard?page='+page)])
   .then(([profile,shop])=>{if(current){set({profile,shop});fail('')}})
   .catch(e=>{if(current){set(undefined);fail(e.message)}})
   .finally(()=>{if(current)setBusy(false)});
  return ()=>{current=false};
 },[id,page,tick]);
 if(error==='VIEW_DENIED')return <Blocked/>;
 if(!data)return busy?<Waiting/>:<Page back title="Shop dashboard"><Link text="Connection failed. Retry" press={()=>refresh(tick+1)}/></Page>;
 const {profile,shop}=data;
 return <Page back title="Shop dashboard" refresh={()=>refresh(tick+1)} busy={busy}>
  <Header profile={profile} root/><Summary data={shop} shop/>
  <Label big>General users · {shop.members}</Label>
  {!shop.members&&<Label>No general users yet</Label>}
  {shop.ranking.map((u,i)=><Card key={u.id}>
   <Label big>{page*50+i+1}. {dashboardName(u)}</Label>
   <Label>{money(u.total)} · {u.entries} entries</Label>
   <Link text="View" press={()=>router.push(dashboardRoute(u.id))}/>
  </Card>)}
  <Card><Label big>Recent activity</Label>
   {!shop.recent.length&&<Label>No activity yet</Label>}
   {shop.recent.map((r,i)=><Label key={i}>{r.party_name} · {r.item_name} · {r.deleted_at?'Deleted':r.revision?'Edited':'Added'} · {time(r.updated_at)}</Label>)}
  </Card>
  <Card><Label big>Audit trail</Label>
   {shop.trail.map((r,i)=><Label key={i}>{r.action.replaceAll('_',' ')} · {time(r.occurred_at)} · {r.actor_id}</Label>)}
  </Card>
  {!!page&&<Link text="Previous" press={()=>setPage(page-1)}/>}
  {(shop.trail.length===50||shop.members>(page+1)*50)&&<Link text="Next" press={()=>setPage(page+1)}/>}
 </Page>
}