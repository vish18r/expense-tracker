import {digestStringAsync,CryptoDigestAlgorithm} from 'expo-crypto';
import {getSyncMeta,setSyncMeta} from './db';
import {getToken,collectionViewer} from './api/client';
import type {Plan} from './assistantPlan';

type Event={at:number;kind:Plan['kind'];state:'started'|'returned'|'uncertain';fingerprint?:string};
let chain=Promise.resolve();
export function protectAction(p:Plan,token:string,execute:()=>Promise<string>){
 const task=chain.then(async()=>{
   if(token!==await getToken())throw Error('Session changed');
   const actor=await collectionViewer();
   if(actor==='local')throw Error('Session changed');
   const key='ayra-journal:'+actor;
   const events:Event[]=JSON.parse(await getSyncMeta(key)??'[]');
   const at=Date.now();
   // Store no raw utterances, names, amounts or credentials. Deliberate "another"
   // commands and corrections still require explicit review.
   const identity=p.kind==='payment'?[p.book,p.expense,p.period,p.name.toLowerCase(),p.amount,p.payment,p.category.toLowerCase(),p.note.toLowerCase().replace(/[.,?!।\s]/g,'')]:
     p.kind==='goal'?[p.operation,p.name,p.amount]:p.kind==='baki'&&p.amount?[p.name,p.amount,p.method]:p.kind==='change'?[p.id,p.remove,p.amount,p.type,p.payment,p.category,p.yesterday]:undefined;
   const fingerprint=identity?await digestStringAsync(CryptoDigestAlgorithm.SHA256,JSON.stringify([actor,identity])):undefined;
   if(fingerprint&&events.some(e=>e.fingerprint===fingerprint&&at-e.at<60000))throw new Error('RECENT_ACTION');
   const event:Event={kind:p.kind,at,state:'started',fingerprint};
   const recent=[...events.slice(-99),event];
   const write=()=>setSyncMeta(key,JSON.stringify(recent));
   await write();
   try{
     if(token!==await getToken())throw Error('Session changed');
     const result=await execute();
     event.state='returned';
     return result;
   }catch(e){
     event.state='uncertain';throw e;
   }finally{
     if(token===await getToken().catch(()=>null))await write().catch(()=>{});
   }
 });
 chain=task.then(()=>{},()=>{});
 return task;
}

