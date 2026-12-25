// Invoked by the local H2 integration test. A short-lived test session is supplied on stdin.
const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const server='http://127.0.0.1:'+Number(process.argv[2]);
const session=fs.readFileSync(0,'utf8').trim();
function load(file,deps){
 const code=ts.transpileModule(fs.readFileSync('src/'+file+'.ts','utf8'),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const api={};
 new Function('exports','require',code)(api,id=>deps[id]??{});
 return api;
}
const client=load('api/client',{'expo-secure-store':{getItemAsync:async key=>key==='auth_token'?session:server}});
const {personal,refreshPersonal}=load('api/personal',{'./client':client,'../sessionExit':{watchSession:()=>{}}});
const {cashAfterLoans}=load('personal',{});
async function check(){
 const {id:friendId}=await personal('/friends','POST',{name:'Sample'});
 const draft={friendId,clientId:require('node:crypto').randomUUID(),transactionType:'MONEY_GIVEN',amount:'25.55',
  transactionDate:'2026-01-02',expectedRepaymentDate:null,paymentMethod:'BANK_TRANSFER',notes:'',referenceNumber:''};
 const loan=await personal('/transactions','POST',draft);
 const same=await personal('/transactions','POST',draft);
 assert.equal(same.id,loan.id);
 const repayment={...draft,clientId:require('node:crypto').randomUUID(),amount:'5.55',transactionType:'MONEY_RECEIVED'};
 const preview=await personal('/preview','POST',repayment);
 assert.equal(preview.balance,20);
 const paid=await personal('/transactions','POST',repayment);
 const summary=await refreshPersonal();
 const home=await client.apiFetch('/api/home/summary');
 assert.equal(cashAfterLoans(0,summary),home.availableBalance);
 const rows=await personal('/friends/'+friendId+'/transactions');
 assert.equal(rows.items[0].runningBalance,20);
 assert.equal(rows.items[0].transactionDate,draft.transactionDate);
 await personal('/transactions/'+paid.id,'PUT',{...repayment,amount:'25.55'});
 assert.equal((await refreshPersonal()).settledFriends,1);
 await personal('/transactions/'+paid.id,'DELETE');
 assert.equal((await refreshPersonal()).outstandingBalance,25.55);
}
check().catch(()=>{process.exitCode=1});
