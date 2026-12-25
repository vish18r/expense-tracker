// Local render harness. Run from mobile with node scripts/personal-preview.cjs.
const fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const R=require('react'),w=require('react-native-web'),h=R.createElement;
const render=require('react-dom/server').renderToStaticMarkup;
const icons='node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/';
const glyphs=JSON.parse(fs.readFileSync(icons+'glyphmaps/Ionicons.json'));
let colors,params,friend,rows=[];
const data={totalMoneyGiven:17000,totalMoneyReceived:3000,outstandingBalance:14000,totalFriends:2,
 pendingFriends:2,settledFriends:0,overdueFriends:1,partiallyPaidFriends:2,totalTransactions:5};
const sample={name:'Friend A',id:'demo',active:true,repaymentStatus:'PARTIALLY_PAID',repaymentPercentage:16.67,
 totalMoneyGiven:12000,totalMoneyReceived:2000,outstandingBalance:10000,isOverdue:true,createdAt:'2026-12-19',
 lastTransactionDate:'2026-12-23',nextDueDate:'2026-12-22'};
const transfer={id:'demo-001',active:true,name:'Friend A',amount:2000,transactionType:'MONEY_RECEIVED',
 transactionDate:'2026-12-23',paymentMethod:'UPI',runningBalance:10000,notes:'Partial repayment'};
const modules={
 'react-native':{...w,FlatList:p=>h(w.View,{style:p.contentContainerStyle},p.ListHeaderComponent,
   ...rows.map((item,index)=>p.renderItem({item,index}))),KeyboardAvoidingView:w.View,
   ScrollView:p=>h(w.View,{style:p.contentContainerStyle},p.children)},
 'react-native-reanimated':{__esModule:true,default:{View:w.View,createAnimatedComponent:c=>c}},
 'react-native-safe-area-context':{useSafeAreaInsets:()=>({left:0,right:0,top:0,bottom:0})},
 '@expo/vector-icons':{Ionicons:({name,size,color})=>h('span',{style:{fontFamily:'icons',fontSize:size,color}},String.fromCodePoint(glyphs[name]))},
 'expo-router':{useLocalSearchParams:()=>params,useFocusEffect:()=>{}},
 'expo-crypto':{randomUUID:()=>''},'@react-native-community/datetimepicker':{},
 'themeMode':{useTheme:()=>colors,useStyles:f=>f(colors)},'theme/FontContext':{useFontsLoaded:()=>true},
 'ui/screenMotion':{useEntrance:()=>undefined,ScreenMotion:R.createContext(null)},
 'ui/useMotionOn':{useAnimationsOn:()=>false},'ui/Overlay':({children})=>children,
 'ui/PressableScale':w.Pressable,'ui/motion':{},'ui/Skeleton':w.View,'components/ShopUI':{},
 'components/confirmLogout':{},'sideMenuStore':{},'api/client':{},'collectionStats':{istDateKey:()=>'2026-12-25'},
 'api/personal':{usePersonalSummary:()=>data},'useRole':{useRole:()=>'ADMIN'}};
function load(file){
 if(modules[file])return modules[file];
 const f='src/'+file+(fs.existsSync('src/'+file+'.tsx')?'.tsx':'.ts');
 let s=fs.readFileSync(f,'utf8');
 if(file==='app/personal-transactions'){
  s=s.replace('useState<Friend>()','useState<Friend>(mockFriend)').replace('useState<Monthly[]>([])',
   "useState<Monthly[]>([{month:'2026-12',given:12000,received:2000}])");
 }
 const code=ts.transpileModule(s,{fileName:f,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const api={};
 new Function('exports','require','mockFriend',code)(api,id=>id.startsWith('.')?
  load(path.posix.join(path.posix.dirname(file),id)):modules[id]??require(id),friend);
 if(file!=='app/personal-transactions')modules[file]=api;
 return api;
}
const out=path.resolve('dist/personal-previews');
fs.mkdirSync(out,{recursive:true});
for(const mode of ['dark','light']){
 colors=load('theme')[mode+'Palette'];
 for(const view of ['overview','details','history','give','receive','friend']){
  params=view==='details'?{friendId:'demo'}:view==='history'?{history:'all'}:{};
  friend=params.friendId?sample:undefined;
  rows=view==='overview'?[sample]:[transfer];
  const form=['give','receive','friend'].includes(view);
  const editor=view==='friend'?{}:{friend:sample,kind:view==='give'?'MONEY_GIVEN':'MONEY_RECEIVED'};
  const root=form?h(load('components/PersonalForm').default,{editor}):h(load('app/personal-transactions').default);
  const markup=render(root);
  const font=(family,url)=>"@font-face{font-family:'"+family+"';src:url('../../"+url+"')}";
  const css=w.StyleSheet.getSheet().textContent+font('icons',icons+'Fonts/Ionicons.ttf')+
   ['400Regular','700Bold'].map(f=>font('Tinos_'+f,'node_modules/@expo-google-fonts/tinos/'+f+'/Tinos_'+f+'.ttf')).join('');
  fs.writeFileSync(path.join(out,view+'-'+mode+'.html'),'<!doctype html><meta charset="UTF-8"><style>'+css+
   'body{margin:0;width:'+(['details','receive'].includes(view)?360:412)+'px;background:'+colors.background+'}body>div{min-height:100vh}input{box-sizing:border-box;min-width:0}</style>'+markup);
 }
}
console.log('Rendered six Personal Transactions views in both themes.');
