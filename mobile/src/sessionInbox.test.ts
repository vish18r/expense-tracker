import * as typography from './typography';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import * as model from './noticeModel';
import * as session from './sessionExit';
import {leaveSession,signedIn,sessionChanged} from './sessionExit';
import {cases} from './ui/galleryCases';
import {layoutMetrics} from './ui/layout';
import * as theme from './theme';

const req=createRequire(import.meta.url);
function load(file:string,modules:Record<string,any>,extra=''){
 const api:any={};
 const code=ts.transpileModule(readFileSync('src/'+file,'utf8')+extra,{fileName:file,
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 new Function('exports','require',code)(api,(id:string)=>modules[id]??req(id));
 return api;
}
test('notification thread, system response, offline restart and replay',async()=>{
 const disk=new Map(),routes:any[]=[],calls:string[]=[],cancelled:string[]=[];
 let network=false;
 const rows=['1','2','3'].map((id,i)=>({id,type:i===2?'PAYMENT':'AI_INSIGHT',isRead:false,title:'',body:'',createdAt:''}));
 const boot=()=>load('api/notifications.ts',{
  '../sessionExit':{watchSession:()=>{}},'../noticeModel':model,'../appUpdate':{updateNowFromNotice:async()=>{}},react:{useSyncExternalStore:(_:unknown,get:()=>unknown)=>get()},
  'expo-sqlite/kv-store':{getItemSync:(k:string)=>disk.get(k),setItemSync:(k:string,v:string)=>disk.set(k,v)},
  'expo-router':{router:{push:(p:any)=>routes.push(p),navigate:(p:any)=>routes.push(p)}},
  'expo-notifications':{dismissNotificationAsync:async(id:string)=>cancelled.push(id),
   getPresentedNotificationsAsync:async()=>[],getAllScheduledNotificationsAsync:async()=>[]},
  './client':{ApiError:Error,collectionViewer:async()=>'a',getToken:async()=>true,
   apiFetch:async(path:string,options:any)=>{
    if(options){if(!network)throw Error();calls.push(options.method+' '+path)}
    return {items:rows,unreadCount:1};
   }}
 });
 const first=boot();
 await first.fetchNotifications();
 const grouped=model.grouped(first.useInbox().rows);
 assert.equal(grouped.length,2);
 await first.openNotice(grouped[0]);
 await first.openNotice(grouped[0]);
 assert.equal(first.useInbox().count,1);
 assert.equal(routes[0].pathname,'/ai-chat');
 await new Promise(r=>setImmediate(r));
 network=true;
 const next=boot();
 await next.refreshCount();
 assert.equal(next.useInbox().rows[0].isRead,true);
 assert.equal(calls.length,2);
 await next.handleResponse({identifier:'push',content:{data:{notificationId:'3'}}},false,'daily');
 assert.equal(routes.at(-1),'/khata');
 assert.ok(cancelled.includes('push'));
 assert.equal(next.useInbox().count,0);
 await next.fetchNotifications();
 next.changeNotices('all');
 next.changeNotices('dismiss',[grouped[0]]);
 assert.equal(next.useInbox().rows.length,1);
 await new Promise(r=>setImmediate(r));
 assert.ok(calls.includes('POST /api/notifications/read-all'));
 assert.equal(calls.filter(c=>c.startsWith('DELETE')).length,2);
 assert.equal(model.routeFor(model.targetOf({...rows[0],type:'OTHER'})),'/notifications');
 assert.equal(model.routeFor({type:'ADD',id:'1'}),'/add');
});
test('logout awaits each step and closes protected navigation',async()=>{
 const order:string[]=[];
 sessionChanged(true);
 await leaveSession({prepare:async()=>true,stop:async()=>{order.push('stop')},cancel:async()=>{order.push('cancel')},
 revoke:async()=>{order.push('revoke')},clear:async()=>{sessionChanged(false);order.push('clear')},
 close:()=>order.push('close'),reset:()=>{assert.equal(signedIn(),false);order.push('reset')}});
 assert.deepEqual(order,['stop','cancel','revoke','clear','close','reset']);
 const source=(path:string)=>readFileSync('src/'+path,'utf8');
 assert.match(source('app/_layout.tsx'),/Stack.Protected guard=\{authenticated\}/);
 assert.match(source('components/confirmLogout.ts'),/await clearToken\(\)[\s\S]*router.dismissAll\(\)[\s\S]*router.replace\('\/login'\)/);
});
test('route inventory covers every screen and safe layout',()=>{
 for(const name of readdirSync('src/app',{recursive:true}) as string[]){
  const path=name.replaceAll('\\','/');
  if(!path.endsWith('.tsx')||path.endsWith('_layout.tsx'))continue;
  assert.ok(cases.some(([key])=>key===path.slice(0,-4)),path);
  assert.match(readFileSync('src/app/'+path,'utf8'),/withScreen\(|export \{default\} from '.\/khata'/,path);
 }
 assert.equal(layoutMetrics(360,1.5,24).contentWidth,320);
 assert.ok(layoutMetrics(412,1.5,24).rowHeight>=64);
});
test('rendered mock layout snapshots with shared headers and list rows',()=>{
 const React=req('react'),web=req('react-native-web'),render=req('react-dom/server').renderToStaticMarkup;
 let palette=theme.lightPalette;
 const deps:any={'react-native':web,'../theme':theme,'../themeMode':{useTheme:()=>palette,useStyles:(fn:any)=>fn(palette)},
 'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,left:0,right:0,bottom:0})},
 '@expo/vector-icons':{Ionicons:()=>null},'./Overlay':{},'../components/Button':{},'./galleryCases':{cases},'./layout':{layoutMetrics,grid:{step:8,gutter:20}},
 'react-native-reanimated':{__esModule:true,default:{View:web.View},FadeIn:{},ReduceMotion:{},createAnimatedComponent:(c:any)=>c},
 './useMotionOn':{useAnimationsOn:()=>false},'../motion':{MOTION:{fast:180,base:250}},'./screenMotion':{useEntrance:()=>undefined,ScreenMotion:React.createContext(null)},'./sheetDrag':{SheetHandle:()=>null,useSheetDrag:()=>({gesture:undefined,style:{}})}};
 const appText=load('ui/AppText.tsx',{'../themeMode':deps['../themeMode'],'react-native':web,'../typography':typography,
   'react-native-reanimated':{createAnimatedComponent:(c:any)=>c},'../theme/FontContext':{useFontsLoaded:()=>true}});
 for(const prefix of ['../','../../']){
   deps[prefix+'typography']=typography;
   deps[prefix+'ui/AppText']=appText;
 }
 deps['./designTokens']=load('ui/designTokens.ts',deps);
 deps['./glass']=load('ui/glass.ts',deps);
 deps['./AmbientBackground']=load('ui/AmbientBackground.tsx',deps);
 deps['./Screen']=load('ui/Screen.tsx',deps);
 deps['./kit']=load('ui/kit.tsx',deps);
 const shared=new Proxy({...deps,'expo-router':{},'../../themeMode':deps['../themeMode'],'../../theme':theme,
  '../../ui/Screen':deps['./Screen'],'../../ui/kit':deps['./kit'],'../ui/Screen':deps['./Screen'],
  '../../ui/designTokens':deps['./designTokens'],'../ui/designTokens':deps['./designTokens'],
  '../brand':{AI_NAME:'Ayra',APP_NAME:'MoneyLife'},'../../brand':{AI_NAME:'Ayra',APP_NAME:'MoneyLife'},'../../ui/PressableScale':web.Pressable,'../ui/PressableScale':web.Pressable,
  '../ui/Stagger':web.View,'react-native-gesture-handler/ReanimatedSwipeable':web.View,
  'expo-file-system/legacy':{documentDirectory:''}},
  {get:(obj:any,key:string)=>obj[key]??(key.startsWith('react')?req(key):{})});
 deps['../components/home/HomeHeader']=load('components/home/HomeHeader.tsx',shared);
 const {Row}=load('app/(tabs)/profile.tsx',shared,'\nexport {Row};');
 const {Card}=load('app/notifications.tsx',shared,'\nexport {Card};');
 // Stable typography snapshots omit generated React Native Web class names.
 const snapshot=(html:string)=>Array.from(html.matchAll(/style="([^"]*font-family:[^"]*)"/g),
   ([,style])=>['font-family','font-size','line-height'].map(k=>style.match(new RegExp(k+':([^;]+)'))?.[1]).join('/'));
 const {regular,bold}=typography.embeddedFaces('android');
 const {Fixture}=load('ui/Gallery.tsx',deps);
 const palettes=[theme.darkPalette,theme.lightPalette,...theme.COLOR_THEMES.slice(1).map(t=>theme.paletteFor(t.id,false))];
 for(palette of palettes)for(const width of [360,412])for(const scale of [1,1.5,2]){
  const wrap=(component:any)=>render(React.createElement(deps['./Screen'].PreviewSize.Provider,{value:{width,scale}},
    React.createElement(web.View,{style:{width}},component)));
  const profile=wrap(React.createElement(Row,{label:'Account',icon:'person',detail:'Sample shop'}));
  assert.ok(profile.includes('Account')&&profile.includes('Sample shop')&&profile.includes('font-size:'+16*scale+'px'));
  assert.deepEqual(snapshot(profile),[
   bold+'/'+16*scale+'px/'+Math.ceil(16*scale*1.35)+'px',
   regular+'/'+12*scale+'px/'+Math.ceil(12*scale*1.35)+'px',
  ]);
  for(const isRead of [true,false]){
   const html=wrap(React.createElement(Card,{index:0,n:{type:'AI_INSIGHT',ids:['a','b'],isRead,body:'Weekly summary',createdAt:''}}));
   assert.ok(html.includes('Ayra · 2')&&html.includes('Weekly summary'));
   assert.deepEqual(snapshot(html),[(isRead?regular:bold)+'/16px/22px',regular+'/12px/17px',regular+'/12px/18px']);
   assert.equal(html.includes('aria-label="Unread"'),!isRead);
  }
  for(const item of cases){
   const html=render(React.createElement(Fixture,{item,width,scale}));
   if(palette.blackTheme) assert.match(html,/background-color:(?:rgba?\(0, ?0, ?0(?:, ?1(?:\.0+)?)?\)|#000000)/i);
   assert.ok(html.includes(typography.embeddedFaces('android').regular),item[0]);
   assert.ok(html.includes('width:'+width+'px'),item[0]);
   assert.ok(html.includes('font-size:'+20*scale+'px'),item[0]);
   assert.ok(html.includes(item[1]),item[0]);
   assert.ok(html.includes('₹1,25,000.50 · नमस्ते भारत'));
  }
 }
});

test('manual logout origins use the same confirmed exit',()=>{
 for(const file of ['app/(tabs)/profile','components/SideMenu','components/home/AccountMenu',
  'app/shop-profile','components/MemberBook','app/set-password']){
   assert.match(readFileSync('src/'+file+'.tsx','utf8'),/confirmLogout\(/,file);
 }
});
for(const role of ['ADMIN','SUPER_ADMIN','GENERAL_USER']){
 test(role+' logout clears credentials and resets the stack after stopping jobs',async()=>{
  const keys=new Map([['profile_cache_v1',JSON.stringify({role,id:'a'})],['collection_viewer','a'],
    ['auth_token','test'],['must_change_password','1']]);
  const steps:string[]=[];
  const client=load('api/client.ts',{'../sessionExit':session,
    '../shop':{clearMemberRows:async()=>steps.push('member')},
    'expo-secure-store':{getItemAsync:async(k:string)=>keys.get(k),deleteItemAsync:async(k:string)=>keys.delete(k)}});
  const router={canDismiss:()=>true,dismissAll:()=>steps.push('reset'),replace:(path:string)=>steps.push(path)};
  const {exitAccount}=load('components/confirmLogout.ts',{'../sessionExit':session,
   'react-native':{Keyboard:{dismiss:()=>{}}},'expo-router':{router},'../logoutPrompt':{askLogout:()=>{}},
   '../api/client':{clearToken:client.clearToken,getServerAddress:async()=>'https://example.test',getToken:async()=>'test'},
   '../api/notifications':{},'../useRole':{clearWhoAmI:()=>steps.push('role')},
   '../sideMenuStore':{closeSideMenu:()=>steps.push('drawer')},
   '../syncTriggers':{stopSessionTriggers:()=>steps.push('stop')},
   '../sync':{stopSyncForLogout:async()=>steps.push('sync')},
   '../ledgerSync':{stopLedgerForLogout:async()=>steps.push('ledger')},
   'expo-notifications':{cancelAllScheduledNotificationsAsync:async()=>steps.push('cancel'),
    dismissAllNotificationsAsync:async()=>{},setBadgeCountAsync:async()=>{},clearLastNotificationResponse:()=>{}}
  },'\nfunction requestAnimationFrame(cb:()=>void){cb()}');
  const realFetch=globalThis.fetch;
  globalThis.fetch=(async()=>{steps.push('revoke');return new Response(null)}) as typeof fetch;
  sessionChanged(true);
  try{await exitAccount(()=>steps.push('sheet'))}finally{globalThis.fetch=realFetch}
  assert.equal(keys.size,0);
  assert.equal(signedIn(),false);
  assert.deepEqual(steps,['stop','sync','ledger','cancel','revoke',...(role==='GENERAL_USER'?['member']:[]),
   'role','sheet','drawer','reset','/login']);
 });
}

test('concurrent profile requests share only in-flight work within one session',async()=>{
 let sessionKey='one',calls=0;
 const client=load('api/client.ts',{'../sessionExit':session,
  'expo-secure-store':{getItemAsync:async(k:string)=>k==='auth_token'?sessionKey:'server'},
  'test-network':{fetch:async()=>{
   calls++;
   await new Promise(r=>setImmediate(r));
   return {ok:true,text:async()=>'{}'};
  }}},'\nconst fetch=require("test-network").fetch;');
 await Promise.all([client.fetchMe(),client.fetchMe(),client.fetchMe()]);
 assert.equal(calls,1);
 const previous=client.fetchMe();
 sessionKey='two';
 await Promise.all([previous,client.fetchMe()]);
 assert.equal(calls,3);
 await Promise.all([client.apiFetch('/api/test',{method:'POST'}),client.apiFetch('/api/test',{method:'POST'})]);
 assert.equal(calls,5);
});

test('Home shares simultaneous reads only and fences outstanding reads at writes',async()=>{
  let calls=0;
  const client=load('api/client.ts',{
    '../sessionExit':{},'expo-secure-store':{getItemAsync:async()=> 'test'},
    'test-network':{fetch:async()=>{
      calls++;
      await new Promise(r=>setImmediate(r));
      return {ok:true,text:async()=>'{}'};
    }}},'\nconst fetch=require("test-network").fetch;');
  const read=()=>client.apiFetch('/api/home/summary');
  await Promise.all(Array.from({length:5},read));
  assert.equal(calls,1);
  await Promise.all([read(),client.apiFetch('/write',{method:'POST'}),read()]);
  assert.equal(calls,4);
  await read();
  assert.equal(calls,5);
});

test('request deadline covers stalled body and respects caller cancellation', async()=>{
  const client=load('api/client.ts',{
    '../sessionExit':{},'expo-secure-store':{},
    'test-network':{fetch:async()=>({ok:true,text:()=>new Promise(()=>{})})}
  },'\nconst fetch=require("test-network").fetch;');
  await assert.rejects(client.fetchText('/slow',{},20),client.NetworkError);
  const c=new AbortController();
  const pending=client.fetchText('/slow',{signal:c.signal});
  c.abort();
  await assert.rejects(pending,client.NetworkError);
});

test('dashboard reuses range reads within a single load only',async()=>{
  let count=0;
  const {insightReader}=load('api/insights.ts',{
    './client':{},'../format':{},'../utils/chartBuckets':{},
    '../db':{transactionsBetween:async()=>{count++;return []}}
  });
  const read=insightReader();
  for(let i=0;i<3;i++)await read('a','b','income');
  assert.equal(count,1);
  await read('a','b','expense');
  await insightReader()('a','b','income');
  assert.equal(count,3);
});
