import {randomUUID} from 'expo-crypto';
import {File, Paths} from 'expo-file-system';
import {shareAsync} from 'expo-sharing';
import {router} from 'expo-router';
import {clearToken,collectionViewer,getServerAddress,getToken} from './api/client';
import {clearWhoAmI,refreshWhoAmI} from './useRole';
import {incomeDatabase} from './db';

export type Row={id:string;client_id:string;party_name:string;item_name:string;note:string;amount_paise:number;
 occurred_at:string;added_by:string;deleted_at?:string;revision:number;pending?:boolean;reason?:string;action?:string};
export type Draft={partyName:string;itemName:string;amountPaise:number;note:string};
export async function request<T>(path:string,method='GET',data?:unknown,expected?:string):Promise<T>{
 const token=await getToken();
 if(!token || (expected && expected!==token))throw Error('Session changed');
 const response=await fetch((await getServerAddress())+'/api/'+path,{method,headers:{
  Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
 if(token!==await getToken())throw Error('Session changed');
 if(response.status===401){await clearToken();clearWhoAmI();router.replace('/login');throw Error('Sign in again');}
 if(!response.ok)throw Error(response.status===409?'Duplicate account or conflicting change.':'Request failed. Check the fields and your access.');
 const text=await response.text();
 return path.startsWith('khata/export.csv')?text as T:text?JSON.parse(text):undefined as T;
}

export async function exportRows(query:string){
 const csv=await request<string>('khata/export.csv?'+query);
 const file=new File(Paths.cache,'khata-'+randomUUID()+'.csv');
 file.write(csv);
 await shareAsync(file.uri,{mimeType:'text/csv'});
}

async function database(){
 const db=await incomeDatabase();
 await db.execAsync('CREATE TABLE IF NOT EXISTS khata_local(viewer TEXT NOT NULL, client TEXT NOT NULL, payload TEXT NOT NULL, pending INTEGER NOT NULL, PRIMARY KEY(viewer,client))');
 return db;
}
export async function addLocal(draft:Draft){
 const viewer=await collectionViewer(),client=randomUUID();
 if(viewer==='local')throw Error('Sign in first');
 const row:Row={client_id:client,id:client,party_name:draft.partyName,item_name:draft.itemName,amount_paise:draft.amountPaise,
  note:draft.note,added_by:viewer,occurred_at:new Date().toISOString(),revision:0};
 await (await database()).runAsync('INSERT INTO khata_local VALUES(?,?,?,1)',viewer,client,JSON.stringify(row));
}
export async function localRows(){
 const viewer=await collectionViewer();
 const data=await (await database()).getAllAsync<{payload:string;pending:number}>('SELECT payload,pending FROM khata_local WHERE viewer=?',viewer);
 return data.map(r=>({...JSON.parse(r.payload),pending:!!r.pending} as Row)).filter(r=>!r.deleted_at);
}
export async function syncKhata(){
 const token=await getToken();
 if(!token)return;
 const viewer=await collectionViewer();
 await refreshWhoAmI();
 const db=await database();
 const me=await request<{role:string;id:string}>('auth/me','GET',undefined,token);
 if(me.role!=='GENERAL_USER'||me.id!==viewer)throw Error('Session changed');
 for(const r of (await localRows()).filter(r=>r.pending && r.added_by===viewer)){
  await request('khata','POST',{clientId:r.client_id,partyName:r.party_name,itemName:r.item_name,
   amountPaise:r.amount_paise,note:r.note,occurredAt:r.occurred_at},token);
 }
 for(let page=0;;page++){
  const rows=await request<Row[]>('khata?deleted=true&page='+page,'GET',undefined,token);
  await db.withExclusiveTransactionAsync(async tx=>{
   for(const row of rows)if(row.added_by===viewer)await tx.runAsync(
    'INSERT INTO khata_local VALUES(?,?,?,0) ON CONFLICT(viewer,client) DO UPDATE SET payload=excluded.payload,pending=0',
    viewer,row.client_id,JSON.stringify(row));
  });
  if(rows.length<500)break;
 }
}