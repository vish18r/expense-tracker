import {watchSession,signedIn} from '../sessionExit';
import Storage from 'expo-sqlite/kv-store';
import * as System from 'expo-notifications';
import { updateNowFromNotice } from '../appUpdate';
import {router} from 'expo-router';
import {useSyncExternalStore} from 'react';
import {ApiError,apiFetch,collectionViewer,getToken} from './client';
import {applyChange,grouped,routeFor,targetOf,type Notice,type Change} from '../noticeModel';

export type AppNotification=Notice;
export type NotificationType='ALERT'|'AI_INSIGHT'|'PAYMENT'|'BILL';
export type NotificationFilter='all'|'alerts'|'ai'|'payments';
type Inbox={rows:Notice[];pending:Change[];count:number};
const blank=():Inbox=>({rows:[],pending:[],count:0});
let current=blank(),owner='',epoch=0;
const listeners=new Set<()=>void>();
function publish(next:Inbox){
 current=next;
 listeners.forEach(fn=>fn());
}
function persist(next:Inbox){
 if(!owner)return;
 Storage.setItemSync('inbox:'+owner,JSON.stringify(next));
 publish(next);
}
export function useInbox(){
 return useSyncExternalStore(fn=>{listeners.add(fn);return ()=>{listeners.delete(fn)}},()=>current,()=>current);
}
export function forgetInbox(){
 epoch++;
 const previous=owner;
 owner='';publish(blank());
 if(previous)Storage.removeItemSync('inbox:'+previous);
}
// Invalidate in-flight work on every auth boundary, including session expiry.
watchSession(()=>{
 if(!signedIn())forgetInbox();
 else {epoch++;owner='';publish(blank())}
});
async function init(){
 const e=epoch,id=await collectionViewer();
 if(id==='local'||e!==epoch)throw Error('No active session');
 if(id!==owner){
  if(owner)throw Error("Session changed");
  owner=id;
  const cached=Storage.getItemSync('inbox:'+id);
  try{publish(cached?JSON.parse(cached):blank())}
  catch{publish(blank())}
 }
 return e;
}
async function cancel(ids:string[]){
 const matches=(r:System.NotificationRequest)=>ids.includes(String(r.content.data?.notificationId??r.identifier));
 const [shown,scheduled]=await Promise.all([System.getPresentedNotificationsAsync(),System.getAllScheduledNotificationsAsync()]);
 await Promise.allSettled([...shown.filter(n=>matches(n.request)).map(n=>System.dismissNotificationAsync(n.request.identifier)),
  ...scheduled.filter(matches).map(n=>System.cancelScheduledNotificationAsync(n.identifier))]);
}
let tail=Promise.resolve();
function serial<T>(task:()=>Promise<T>){
 const work=tail.then(task);
 tail=work.then(()=>{},()=>{});
 return work;
}
async function flush(e:number){
 while(e===epoch&&current.pending.length){
  const op=current.pending[0];
  for(const id of op.kind==='all'?['read-all']:op.ids){
   if(e!==epoch||!await getToken()||e!==epoch)return;
   const read=op.kind==='read';
   try{
    await apiFetch('/api/notifications/'+encodeURIComponent(id)+(read?'/read':''),{
     method:read?'PATCH':op.kind==='dismiss'?'DELETE':'POST'});
   }catch(err){
    if(!(err instanceof ApiError&&err.status===404&&op.kind!=='all'))throw err;
   }
  }
  if(e===epoch)persist({...current,pending:current.pending.slice(1)});
 }
}
export function changeNotices(kind:Change['kind'],rows=current.rows){
 const selected=new Set(rows.flatMap(n=>n.ids??[n.id]));
 const affected=current.rows.filter(n=>selected.has(n.id)&&(kind==='dismiss'||!n.isRead));
 if(!affected.length&&(kind!=='all'||!current.count))return;
 const op={kind,ids:affected.map(n=>n.id)},e=epoch;
 persist({rows:applyChange(current.rows,op),pending:[...current.pending,op],
  count:kind==='all'?0:Math.max(0,current.count-affected.filter(n=>!n.isRead).length)});
 void cancel([...selected]).catch(()=>{});
 void serial(()=>flush(e)).catch(()=>{});
}
export async function refreshCount(){
 const e=await init();
 return serial(async()=>{
  if(e!==epoch)return;
  await flush(e);
  const data=await apiFetch<{unreadCount:number}>('/api/notifications/unread-count');
  if(e===epoch&&!current.pending.length)persist({...current,count:data.unreadCount});
 });
}
export async function fetchNotifications(filter:NotificationFilter='all'){
 const e=await init();
 return serial(async()=>{
  await flush(e);
  const rows:Notice[]=[];
  for(let page=0;;page++){
   if(e!==epoch)throw Error('Session changed');
   const r=await apiFetch<{items:Notice[];hasNext:boolean}>('/api/notifications?filter='+filter+'&size=100&page='+page);
   rows.push(...r.items.map(n=>({...n,isRead:n.read??n.isRead??!!n.readAt})));
   if(!r.hasNext)break;
  }
  if(e!==epoch)throw Error('Session changed');
  const oldFiltered=current.rows.filter(n=>matchesFilter(n,filter)&&!n.isRead).length;
  const merged=filter==='all'?rows:[...current.rows.filter(n=>!matchesFilter(n,filter)),...rows]
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const unique=[...new Map(merged.map(n=>[n.id,n])).values()];
  const visible=current.pending.reduce(applyChange,unique);
  const unread=visible.filter(n=>!n.isRead);
  const count=filter==='all'?unread.length:Math.max(unread.length,
    current.count-oldFiltered+unread.filter(n=>matchesFilter(n,filter)).length);
  persist({...current,rows:visible,count});
  void cancel(visible.filter(n=>n.isRead).map(n=>n.id)).catch(()=>{});
  return visible;
 });
}
export function matchesFilter(n:Notice,f:NotificationFilter){
 return f==='all'||(f==='ai'?n.type==='AI_INSIGHT':f==='payments'?n.type==='PAYMENT':['BILL','ALERT'].includes(n.type));
}
export async function openNotice(n:Notice,member=false){
 const e=epoch;
 changeNotices('read',[n]);
 const target=targetOf(n),path=routeFor(target,member);
 if(path==='/personal-transactions')return router.push({pathname:path,params:{friendId:target.id}});
 if(path==='/ai-chat')return router.push({pathname:path,params:{notice:n.id,thread:target.conversationId||'personal'}});
 if(path==='/transactions'){
  const id=await import('../db').then(db=>db.localTransactionId(target.id)).catch(()=>null);
  if(e!==epoch)return;
  if(id)return router.push({pathname:'/transaction-details',params:{id:String(id)}});
 }
 if(path==='/khata'&&!member&&target.type==='LEDGER'&&target.id!==n.id)
  return router.push({pathname:'/users/[id]',params:{id:target.id}});
 router.navigate(path);
}
export async function handleResponse(request:System.NotificationRequest,member:boolean,daily:string){
 const e=epoch;
 const id=String(request.content.data?.notificationId??request.identifier);
 void System.dismissNotificationAsync(request.identifier).catch(()=>{});
 const kind=request.content.data?.type;
 if(kind==='APP_RELEASE'||kind==='APP_UPDATE'){await updateNowFromNotice().catch(()=>{});return}
 if(request.identifier===daily){router.navigate(member?'/khata':'/add');return}
 if(!current.rows.some(n=>n.id===id))await fetchNotifications().catch(()=>{});
 if(e!==epoch)return;
 const row=current.rows.find(n=>n.id===id);
 if(!row){router.navigate(member?'/khata':'/notifications');return}
 const group=grouped(current.rows).find(n=>n.ids?.includes(id));
 await openNotice({...row,ids:group?.ids},member);
}
