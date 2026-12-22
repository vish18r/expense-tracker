import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {groupBaki,memberDestination} from './memberBook';
import {canOpenRoute,visibleMenuItems} from './menuItems';
import type {Row} from './shop';

const row=(at:string,value:number,party='Sample'):Row=>({
 id:at,client_id:at,party_name:party,item_name:'Notebook',amount_paise:value,occurred_at:at,added_by:'fixture',note:'',revision:0
});
const now=Date.parse('2026-12-01T01:00:00Z');
const rows=[row('2026-11-30T18:29:00Z',100),row('2026-11-30T18:31:00Z',200),row('2026-11-30T18:32:00Z',350,'Example')];
test('Kolkata midnight separates days and months, latest entry is first',()=>{
 const result=groupBaki(rows,'','',now);
 assert.deepEqual(result.sections.map(s=>[s.title,s.total,s.data.length]),[['Today',550,2],['Yesterday',100,1]]);
 assert.equal(result.count,2);
 assert.equal(result.todayTotal,550);
 assert.equal(result.monthTotal,550);
 assert.equal(result.sections[0].data[0],rows[2]);
});
test('offline search and date filter leave the top summary intact',()=>{
 for(const [needle,count] of [['today',2],['Yesterday',1],['EXAMPLE',1],['notebook',3],['3.50',1]] as const){
  const result=groupBaki(rows,needle,'',now);
  assert.equal(result.sections.flatMap(s=>s.data).length,count);
  assert.equal(result.count,2);
 }
 assert.equal(groupBaki(rows,'','2026-11-30',now).sections[0].total,100);
});
test('every non-Khata Expo screen is protected for members including deep links',()=>{
 const layout=readFileSync('src/app/_layout.tsx','utf8');
 const guarded=layout.split('<Stack.Protected guard={!member}>')[1].split('</Stack.Protected>')[0];
 for(const file of readdirSync('src/app',{recursive:true,encoding:'utf8'})){
  if(!file.endsWith('.tsx')||file.endsWith('_layout.tsx')||file==='khata.tsx')continue;
  const route=file.replaceAll('\\','/').slice(0,-4);
  assert.ok(guarded.includes('name="'+(route.startsWith('(tabs)/')?'(tabs)':route)+'"'),route);
  const path='/'+route.replace('(tabs)/','').replace('[id]','example');
  assert.equal(canOpenRoute('GENERAL_USER',path),false);
  for(const link of [path,'expensetracker://'+path.slice(1)])assert.equal(memberDestination(link,'GENERAL_USER'),'/khata');
  for(const role of ['ADMIN','SUPER_ADMIN'])assert.equal(memberDestination(path,role),null);
 }
 assert.equal(memberDestination('/khata','GENERAL_USER'),null);
 assert.deepEqual(visibleMenuItems('GENERAL_USER'),[]);
 assert.match(layout,/!member&&<SideMenuHost/);
 const book=readFileSync('src/components/MemberBook.tsx','utf8');
 assert.doesNotMatch(book,/HamburgerButton|SideMenu|TabBar|AiFab|scan-receipt|Swipeable|onLongPress|method:'(PUT|DELETE)'/);
 assert.match(book,/stickySectionHeadersEnabled/);
});
