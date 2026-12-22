import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dashboardRoute,canView,dashboardName,deniedMessage} from './viewRoutes';

test('View pushes the selected id and renders the name from the scoped response',()=>{
 const user={id:'sample-id',first_name:'Sample',last_name:'Member'};
 assert.deepEqual(dashboardRoute(user.id),{pathname:'/users/[id]',params:{id:user.id}});
 assert.equal(dashboardRoute('shop-id',true).pathname,'/admins/[id]');
 assert.equal(dashboardName(user),'Sample Member');
 const list=readFileSync('src/app/users.tsx','utf8');
 assert.match(list,/text="View" press=\{\(\)=>router.push\(dashboardRoute\(u.id/);
 const header=readFileSync('src/components/ViewedDashboard.tsx','utf8');
 assert.match(header,/name=dashboardName\(profile\)/);
});
test('Back pops the dashboard without replacing or resetting the list',()=>{
 const list=readFileSync('src/app/users.tsx','utf8');
 const action=list.split('text="View"')[1].split('/>')[0];
 assert.doesNotMatch(action,/replace|search\(|setPage|scrollTo/);
 assert.match(readFileSync('src/components/ShopUI.tsx','utf8'),/router.canGoBack\(\)\?router.back\(\)/);
});
test('blocked dashboards use one no-access screen',()=>{
 assert.equal(canView('ADMIN',true),false);
 assert.equal(canView('ADMIN',false),true);
 for(const admin of [true,false]){
  assert.equal(canView('SUPER_ADMIN',admin),true);
  for(const role of ['GENERAL_USER','STAFF',undefined])assert.equal(canView(role,admin),false);
 }
 assert.equal(deniedMessage,"User not found or you don't have access");
 assert.match(readFileSync('src/app/khata.tsx','utf8'),/denied\)\)return <Blocked/);
});
