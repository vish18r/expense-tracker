import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

function load(file:string,deps:Record<string,any>){
  const exports:any={};
  const code=ts.transpileModule(readFileSync('src/'+file+'.ts','utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText;
  new Function('exports','require','fetch',code)(exports,(id:string)=>deps[id],deps.fetch);
  return exports;
}

test('permission denials, public login errors and outdated responses never invalidate a current login',async()=>{
  let token='first',status=403,replace=false,authorized=false;
  const client=load('api/client',{
    '../sessionExit':{},
    'expo-secure-store':{getItemAsync:async(key:string)=>key==='auth_token'?token:null},
    fetch:async(_:string,init:RequestInit)=>{
      authorized=!!(init.headers as Record<string,string>).Authorization;
      if(replace)token='second';
      return {status,ok:false,text:async()=>'{}'};
    },
  });
  await assert.rejects(client.apiFetch('/api/admin/users'),(e:any)=>
    e.status===403 && e instanceof client.ApiError && !(e instanceof client.AuthError));
  assert.equal(authorized,true);
  status=401;
  await assert.rejects(client.apiFetch('/api/auth/login',{method:'POST'}),(e:any)=>!(e instanceof client.AuthError));
  assert.equal(authorized,false);
  await assert.rejects(client.fetchMe(),client.AuthError);
  replace=true;
  await assert.rejects(client.fetchMe(),(e:any)=>!(e instanceof client.AuthError)&&!e.status);
});

test('startup retains the token across outages and only trusts a matching offline profile',async()=>{
  class AuthError extends Error{}
  let error=new Error('offline'),cached:string|null=null,cleared=0;
  const gate=load('afterLogin',{
    './api/client':{AuthError,getToken:async()=>'session',getMustChangePassword:async()=>false,
      fetchMe:async()=>{throw error},clearToken:async()=>{cleared++},
      belongsToSignedInAccount:async(identity:string)=>identity==='current'},
    './useRole':{takeLaunchProfile:()=>undefined},
    'expo-secure-store':{getItemAsync:async()=>cached},
    './db':{},
  });
  const launch=()=>gate.nextRouteAfterLogin('session');
  await assert.rejects(launch(),/offline/);
  cached=JSON.stringify({role:'GENERAL_USER',email:'other'});
  await assert.rejects(launch(),/offline/);
  cached=JSON.stringify({role:'GENERAL_USER',email:'current'});
  assert.equal(await launch(),'/khata');
  assert.equal(cleared,0);
  error=new AuthError();
  assert.equal(await launch(),'/login');
  assert.equal(cleared,1);
});
