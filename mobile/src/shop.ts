import {randomUUID} from 'expo-crypto';
import {File, Paths} from 'expo-file-system';
import {shareAsync} from 'expo-sharing';
import {router} from 'expo-router';
import {clearToken,collectionViewer,fetchText, getServerAddress,getToken} from './api/client';
import {clearWhoAmI,rememberRole} from './useRole';
import {openDatabaseAsync,type SQLiteDatabase} from 'expo-sqlite';

export type Row={status?:string;paid_paise?:number;due_date?:string;id:string;client_id:string;party_name:string;item_name:string;note:string;amount_paise:number;
 occurred_at:string;added_by:string;deleted_at?:string;revision:number;pending?:boolean;reason?:string;action?:string};
export type Draft={partyName:string;itemName:string;amountPaise:number;note:string};
export async function request<T>(path:string,method='GET',data?:unknown,expected?:string):Promise<T>{
 const [token,server]=await Promise.all([getToken(),getServerAddress()]);
 if(!token || (expected && expected!==token))throw Error('Session changed');
 const response=await fetchText(server+'/api/'+path,{method,headers:{
  Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
 if(token!==await getToken())throw Error('Session changed');
 if(response.status===401){await clearToken();clearWhoAmI();router.replace('/login');throw Error('Sign in again');}
 if(response.status===404||response.status===403)throw Error('VIEW_DENIED');
 if(response.status===429)throw Error('REMINDER_LIMIT');
 if(!response.ok)throw Error(response.status===409?'Duplicate account or conflicting change.':'Request failed. Check the fields and your access.');
 const text=await response.text();
 return path.split('?')[0].endsWith('/export.csv')?text as T:text?JSON.parse(text):undefined as T;
}

export async function exportRows(query:string,base='khata'){
 const csv=await request<string>(base+'/export.csv?'+query);
 const file=new File(Paths.cache,'khata-'+randomUUID()+'.csv');
 file.write(csv);
 await shareAsync(file.uri,{mimeType:'text/csv'});
}

let connection:Promise<SQLiteDatabase>|undefined;
let legacy:Promise<SQLiteDatabase>|undefined;
let session=0;
const migrated=new Set<string>();
async function previous(){
 const db=await (legacy??=Promise.resolve(openDatabaseAsync('expenses.db')));
 return await db.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type='table' AND name='khata_local'")?db:null;
}
async function database(viewer:string){
 const current=session;
 const db=await (connection??=Promise.resolve(openDatabaseAsync('khata.db')));
 await db.execAsync('CREATE TABLE IF NOT EXISTS khata_local(viewer TEXT NOT NULL, client TEXT NOT NULL, payload TEXT NOT NULL, pending INTEGER NOT NULL, PRIMARY KEY(viewer,client))');
 if(!migrated.has(viewer)){
  const old=await previous();
  if(old&&old!==db){
   const rows=await old.getAllAsync<{client:string;payload:string;pending:number}>('SELECT client,payload,pending FROM khata_local WHERE viewer=?',viewer);
   await db.withExclusiveTransactionAsync(async tx=>{
    for(const r of rows)if(current===session)await tx.runAsync('INSERT OR IGNORE INTO khata_local VALUES(?,?,?,?)',viewer,r.client,r.payload,r.pending);
   });
  }
  if(current===session)migrated.add(viewer);
 }
 if(current!==session)throw Error('Session changed');
 return db;
}
export async function clearMemberRows(viewer:string){
 session++;
 const db=await (connection??=Promise.resolve(openDatabaseAsync('khata.db')));
 const old=await previous();
 if(old&&old!==db)await old.runAsync('DELETE FROM khata_local WHERE viewer=?',viewer);
 if(await db.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type='table' AND name='khata_local'"))
  await db.runAsync('DELETE FROM khata_local WHERE viewer=?',viewer);
 migrated.delete(viewer);
}
export async function addLocal(draft:Draft){
 const viewer=await collectionViewer(),client=randomUUID();
 if(viewer==='local')throw Error('Sign in first');
 const row:Row={client_id:client,id:client,party_name:draft.partyName,item_name:draft.itemName,amount_paise:draft.amountPaise,
  note:draft.note,added_by:viewer,occurred_at:new Date().toISOString(),revision:0};
 await (await database(viewer)).runAsync('INSERT INTO khata_local VALUES(?,?,?,1)',viewer,client,JSON.stringify(row));
 return row;
}
export async function localRows(){
 const viewer=await collectionViewer();
 const data=await (await database(viewer)).getAllAsync<{payload:string;pending:number}>('SELECT payload,pending FROM khata_local WHERE viewer=?',viewer);
 return data.map(r=>({...JSON.parse(r.payload),pending:!!r.pending} as Row)).filter(r=>!r.deleted_at);
}
export async function syncKhata(checked?:{token:string;me:import('./api/client').MeResponse}){
 const current=session;
 const token=await getToken();
 if(!token)return;
 const viewer=await collectionViewer();
 if(checked && checked.token!==token)throw Error('Session changed');
 const me=checked?.me??await request<import('./api/client').MeResponse>('auth/me','GET',undefined,token);
 if(!checked)await rememberRole(me);
 if(current!==session||token!==await getToken())return;
 const db=await database(viewer);
 if(me.role!=='GENERAL_USER'||me.id!==viewer)throw Error('Session changed');
 for(const r of (await localRows()).filter(r=>r.pending && r.added_by===viewer)){
  await request('khata','POST',{clientId:r.client_id,partyName:r.party_name,itemName:r.item_name,
   amountPaise:r.amount_paise,note:r.note,occurredAt:r.occurred_at},token);
 }
 for(let page=0;;page++){
  const rows=await request<Row[]>('khata?deleted=true&page='+page,'GET',undefined,token);
  await db.withExclusiveTransactionAsync(async tx=>{
   for(const row of rows)if(session===current&&row.added_by===viewer)await tx.runAsync(
    'INSERT INTO khata_local VALUES(?,?,?,0) ON CONFLICT(viewer,client) DO UPDATE SET payload=excluded.payload,pending=0 WHERE khata_local.pending<>0 OR khata_local.payload<>excluded.payload',
    viewer,row.client_id,JSON.stringify(row));
  });
  if(rows.length<500)break;
 }
}