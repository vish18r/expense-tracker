import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parsePaise,progress,statusLabel,type Balance} from './baki';
import {visibleMenuItems,canOpenRoute} from './menuItems';

test('Baki forms use integer paise and reject invalid precision',()=>{
 assert.equal(parsePaise('23000')-parsePaise('12000'),1100000);
 assert.equal(parsePaise('0.01'),1);
 assert.equal(parsePaise('10.1'),1010);
 for(const invalid of ['','-1','0.001','2e4','1.','Infinity','-0.01'])assert.equal(parsePaise(invalid),0);
 assert.equal(progress({total:2300000,paid:1200000} as Balance),12/23);
 assert.equal(progress({total:0,paid:0} as Balance),0);
 assert.equal(statusLabel('PARTIALLY_PAID'),'Partially paid');
});
test('tracker is manager-only and General User has no payment controls',()=>{
 for(const role of ['ADMIN','SUPER_ADMIN','GENERAL_USER','STAFF','USER']){
  const allowed=['ADMIN','SUPER_ADMIN'].includes(role);
  assert.equal(visibleMenuItems(role).some(i=>i.key==='baki-tracker'),allowed);
  assert.equal(canOpenRoute(role,'/baki-tracker'),allowed);
 }
 const panel=readFileSync('src/components/Baki.tsx','utf8');
 assert.match(panel,/useRole\(\)==='SUPER_ADMIN'&&!!target/);
 assert.match(panel,/root&&mode&&<RecordSheet/);
 assert.match(panel,/root&&p.type!=='REVERSAL'&&!p.reversed_reason/);
 assert.match(panel,/clientId:id.current/);
 assert.match(panel,/line-through/);
 const member=readFileSync('src/components/MemberBook.tsx','utf8');
 assert.match(member,/<BakiPanel revision=\{now\}\/\>/);
 assert.match(member,/BakiNotices close/);
 assert.doesNotMatch(member,/khata\/payments|khata\/reminders/);
});
