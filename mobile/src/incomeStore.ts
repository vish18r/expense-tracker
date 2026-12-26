import {collectionViewer} from './api/client';
import {incomeDatabase,incomeChanged} from './db';
import {dayRange,istDateKey} from './collectionStats';
import type {Role} from './menuItems';

export type IncomeSource={clientId:string;name:string;icon:string;color:string;sort:number;updatedAt:number;deletedAt:number|null};
export type IncomeEntry={
  clientId:string;sourceId:string;amountPaise:number;customerName:string;note:string;
  occurredAt:number;createdAt:number;updatedAt:number;addedBy:string;authorName:string;
  expense?:boolean;deletedAt:number|null;voidReason:string|null;
};
export type Input=Pick<IncomeEntry,'clientId'|'sourceId'|'amountPaise'|'customerName'|'note'|'occurredAt'|'expense'>;
type Kind='entries'|'sources';
type DB=Awaited<ReturnType<typeof incomeDatabase>>;
type Change=IncomeSource|IncomeEntry;
const isEntry=(row:Change):row is IncomeEntry=>'amountPaise' in row;
const iso=(ms:number)=>new Date(ms).toISOString();
function wire(row:Change){
  return {...row,updatedAt:iso(row.updatedAt),deletedAt:row.deletedAt?iso(row.deletedAt):null,
    ...(isEntry(row)?{occurredAt:iso(row.occurredAt),createdAt:iso(row.createdAt),addedBy:undefined,authorName:undefined}:{})};
}

async function merge(db:DB,viewer:string,row:Change){
  if(isEntry(row)){
    return db.runAsync(`INSERT INTO daily_income(viewer,client_id,source_id,amount_paise,note,customer_name,
      occurred_at,added_by,author_name,created_at,updated_at,deleted_at,void_reason,expense) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(viewer,client_id) DO UPDATE SET expense=excluded.expense,source_id=excluded.source_id,amount_paise=excluded.amount_paise,
      note=excluded.note,customer_name=excluded.customer_name,occurred_at=excluded.occurred_at,added_by=excluded.added_by,
      author_name=excluded.author_name,updated_at=excluded.updated_at,deleted_at=excluded.deleted_at,void_reason=excluded.void_reason
      WHERE excluded.updated_at>=daily_income.updated_at`,
      viewer,row.clientId,row.sourceId,row.amountPaise,row.note??'',row.customerName??'',row.occurredAt,row.addedBy,
      row.authorName??'',row.createdAt,row.updatedAt,row.deletedAt,row.voidReason,row.expense?1:0);
  }
  return db.runAsync(`INSERT INTO income_sources(viewer,client_id,name,icon,color,sort,updated_at,deleted_at)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(viewer,client_id) DO UPDATE SET name=excluded.name,icon=excluded.icon,
    color=excluded.color,sort=excluded.sort,updated_at=excluded.updated_at,deleted_at=excluded.deleted_at
    WHERE excluded.updated_at>=income_sources.updated_at`,
    viewer,row.clientId,row.name,row.icon,row.color,row.sort,row.updatedAt,row.deletedAt);
}

// Expo shares a connection. Serialize local edits with multi-row restore transactions.
let writes=Promise.resolve();
function transaction(work:(db:DB)=>Promise<void>){
  const result=writes.then(async()=>{
    const db=await incomeDatabase();
    await db.withTransactionAsync(()=>work(db));
  });
  writes=result.catch(()=>{});
  return result;
}

async function persist(viewer:string,changes:Change[]){
  await transaction(async db=>{
    for(const row of changes){
      const result=await merge(db,viewer,row);
      if(result.changes)await db.runAsync('INSERT INTO income_outbox(viewer,kind,payload) VALUES(?,?,?)',
        viewer,isEntry(row)?'entries':'sources',JSON.stringify(wire(row)));
    }
  });
  incomeChanged();
}

export async function writeIncome(input:Input,role:Role|undefined,author:string,previous?:IncomeEntry,remove=false){
  const viewer=await collectionViewer();
  if(!role||viewer==='local')throw new Error('Sign in to add income');
  if(previous&&(previous.clientId!==input.clientId||(role!=='SUPER_ADMIN'&&previous.addedBy!==viewer)))throw new Error('Access denied');
  const now=Math.max(Date.now(),(previous?.updatedAt??0)+1);
  const today=istDateKey(Date.now());
  if(role==='STAFF'&&(istDateKey(input.occurredAt)!==today||(previous&&istDateKey(previous.occurredAt)!==today)))
    throw new Error('Staff can only change today’s entries');
  await persist(viewer,[{...input,expense:previous?.expense??input.expense??false,createdAt:previous?.createdAt??now,updatedAt:now,
    addedBy:previous?.addedBy??viewer,authorName:previous?.authorName??author,
    deletedAt:remove?now:null,voidReason:remove?'Manual deletion':null}]);
}

export async function writeSources(items:IncomeSource[],role:Role|undefined){
  const viewer=await collectionViewer();
  if(!role||role==='STAFF'||viewer==='local')throw new Error('Access denied');
  await persist(viewer,items.map(s=>({...s,updatedAt:Math.max(Date.now(),s.updatedAt+1)})));
}

export async function incomeSources(){
  const db=await incomeDatabase();
  return db.getAllAsync<IncomeSource>(`SELECT client_id clientId,name,icon,color,sort,updated_at updatedAt,deleted_at deletedAt
    FROM income_sources WHERE viewer=? ORDER BY sort,name`,await collectionViewer());
}

export async function incomeRows(role:Role|undefined,start=0,end=Number.MAX_SAFE_INTEGER,includeExpenses=false){
  if(!role)return [];
  const db=await incomeDatabase();
  const viewer=await collectionViewer();
  if(role==='STAFF'){
    const today=dayRange(istDateKey(Date.now()));
    start=Math.max(start,today.start);end=Math.min(end,today.end);
  }
  const rows=await db.getAllAsync<Omit<IncomeEntry,"expense"> & {expense:number}>(`SELECT expense,client_id clientId,source_id sourceId,amount_paise amountPaise,
    customer_name customerName,note,occurred_at occurredAt,added_by addedBy,author_name authorName,
    created_at createdAt,updated_at updatedAt,deleted_at deletedAt,void_reason voidReason
    FROM daily_income WHERE viewer=? ${includeExpenses?"":"AND expense=0"} AND deleted_at IS NULL AND occurred_at>=? AND occurred_at<?
    ${role==='SUPER_ADMIN'?'':'AND added_by=viewer'} ORDER BY occurred_at DESC,created_at DESC`,viewer,start,end);
  return rows.map(row=>({...row,expense:!!row.expense}));
}

export async function pendingIncome(viewer:string,kind:Kind){
  const db=await incomeDatabase();
  return db.getAllAsync<{seq:number;payload:string}>(`SELECT seq,payload FROM income_outbox
    WHERE viewer=? AND kind=? AND accepted=0 ORDER BY seq LIMIT 500`,viewer,kind);
}
export async function acknowledgeIncome(viewer:string,seq:number[]){
  if(!seq.length)return;
  const db=await incomeDatabase();
  await db.runAsync(`UPDATE income_outbox SET payload=NULL,accepted=1 WHERE viewer=? AND seq IN (${seq.map(()=>'?').join(',')})`,viewer,...seq);
}
export async function incomePendingCount(){
  const db=await incomeDatabase();
  return (await db.getFirstAsync<{n:number}>('SELECT count(*) n FROM income_outbox WHERE viewer=? AND accepted=0',await collectionViewer()))?.n??0;
}
export type RemoteChange={clientId:string;updatedAt:string;deletedAt:string|null} & (
  Omit<IncomeSource,'updatedAt'|'deletedAt'> |
  (Omit<IncomeEntry,'updatedAt'|'deletedAt'|'occurredAt'|'createdAt'> & {occurredAt:string;createdAt:string}));
export async function mergeIncomePage(viewer:string,items:RemoteChange[]){
  await transaction(async db=>{
    for(const item of items){
      const timestamps={updatedAt:Date.parse(item.updatedAt),deletedAt:item.deletedAt?Date.parse(item.deletedAt):null};
      const change:Change='amountPaise' in item?
        {...item,...timestamps,occurredAt:Date.parse(item.occurredAt),createdAt:Date.parse(item.createdAt)}:
        {...item,...timestamps};
      await merge(db,viewer,change);
    }
  });
}
