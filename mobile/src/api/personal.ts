import {useCallback,useSyncExternalStore} from 'react';
import {useFocusEffect} from 'expo-router';
import {apiFetch,ApiError,fetchText,getToken,getServerAddress} from './client';
import {watchSession} from '../sessionExit';
import {useRole} from '../useRole';
import type {Summary} from '../personal';
import {saveOfflineCache,loadOfflineCache} from '../offlineCache';

const base='/api/personal-transactions';
export function personal<T>(path:string,method='GET',data?:unknown,signal?:AbortSignal){
 return apiFetch<T>(base+path,{method,signal,body:data?JSON.stringify(data):undefined});
}
export function failure(e:unknown){
 if(e instanceof ApiError){
  if(e.status===401)return 'Your session expired. Please sign in again.';
  if(e.status===403)return 'This account cannot access Personal Transactions.';
  if(e.status===404)return 'This record is unavailable. Refresh and try again.';
  if(e.status===409)return 'Check the repayment amount and dates. Each day’s balance must stay above or equal to zero.';
  if(e.status===400)return 'Check the fields, dates and amount.';
 }
 return 'Could not connect. Check your connection and try again.';
}
let value:Summary|undefined,version=0,inFlight:Promise<Summary>|undefined;
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function publish(next?:Summary){value=next;listeners.forEach(fn=>fn())}
watchSession(()=>{version++;inFlight=undefined;publish()});
const CACHE_KEY='personal:summary';
export function refreshPersonal(force=false){
 if(!force&&inFlight)return inFlight;
 if(force)publish();
 const id=++version;
 const task=personal<Summary>('/summary')
  .then(s=>{
   if(id===version){
    publish(s);
    // Keep the last good copy on the phone so it still shows when the server can't be reached.
    void saveOfflineCache(CACHE_KEY,s).catch(()=>{});
   }
   return s;
  })
  .catch(async e=>{
   // Offline or server down: show the last saved copy if nothing is on screen yet.
   if(id===version&&value===undefined){
    const cached=await loadOfflineCache<Summary>(CACHE_KEY).catch(()=>null);
    if(cached&&id===version&&value===undefined)publish(cached.value);
   }
   throw e;
  })
  .finally(()=>{if(id===version)inFlight=undefined});
 inFlight=task;
 return task;
}
export function usePersonalSummary(auto=true){
 const role=useRole();
 const allowed=role==='ADMIN'||role==='SUPER_ADMIN'||role==='USER';
 const summary=useSyncExternalStore(subscribe,()=>value,()=>value);
 useFocusEffect(useCallback(()=>{
  if(auto&&allowed)void refreshPersonal().catch(()=>{});
 },[allowed,auto]));
 return allowed?(summary??null):undefined;
}
export async function exportPersonal(filters:string){
 const [token,server]=await Promise.all([getToken(),getServerAddress()]);
 if(!token)throw Error();
 const r=await fetchText(server+base+'/export?'+filters,{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Error();
 const text=await r.text();
 if(token!==await getToken())throw Error();
 const {File,Paths}=await import('expo-file-system');
 const {shareAsync}=await import('expo-sharing');
 const file=new File(Paths.cache,'personal-'+Date.now()+'.csv');
 file.create();file.write(text);
 await shareAsync(file.uri,{mimeType:'text/csv'});
}
