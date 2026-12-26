import {dayRange,istDateKey} from './collectionStats';
import {readFileSync} from 'node:fs';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import ts from 'typescript';

export function phone(){
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    execAsync: (sql:string) => sqlite.exec(sql),
    runAsync: (sql:string,...args:SQLInputValue[]) => {
      const result=sqlite.prepare(sql).run(...args);
      // Match expo-sqlite's spelling of the generated primary key.
      return {...result,lastInsertRowId:Number(result.lastInsertRowid)};
    },
    getFirstAsync: (sql:string,...args:SQLInputValue[]) => sqlite.prepare(sql).get(...args),
    getAllAsync: (sql:string,...args:SQLInputValue[]) => sqlite.prepare(sql).all(...args),
    withExclusiveTransactionAsync: (work:(tx:unknown)=>Promise<void>)=>work(db),
    withTransactionAsync: (work:()=>Promise<void>) => work(),
  };
  const owner=randomUUID();
  let viewer:string=owner;
  const deps = {
    openDatabaseAsync:()=>db, randomUUID, collectionViewer:()=>viewer,
    readLocalDataOwner:async()=>null, writeLocalDataOwner:async()=>{},
    setPickedCategoryIcons:()=>{}, normalizePayeeKey:(s:string)=>s,
  };
  function load<T>(module:string,imports:object){
    const api={} as T;
    const code=ts.transpileModule(readFileSync('src/'+module+'.ts','utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText;
    new Function('exports','require',code)(api,()=>imports);
    return api;
  }
  const api=load<typeof import('./db')>('db',deps);
  const income=load<typeof import('./incomeStore')>('incomeStore',{...api,...deps,dayRange,istDateKey});
  return {sqlite,api,income,owner,load,deps,switchViewer:(id:string)=>{viewer=id;}};
}
