import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {canOpenRoute,drawerActions} from './menuItems';

test('Categories, Users and the Add transaction category picker are the only screens with a search field',()=>{
 const locations:string[]=[];
 for(const path of readdirSync('src',{recursive:true,encoding:'utf8'})){
  if(!path.endsWith('.tsx'))continue;
  const source=readFileSync('src/'+path,'utf8');
  if(/<SearchBar\b|<(Field|TextInput)\b[^>]*(placeholder|label)="Search/i.test(source))locations.push(path.replaceAll('\\','/'));
 }
 assert.deepEqual(locations,['app/add.tsx','app/categories.tsx','app/users.tsx']);
 assert.ok(!drawerActions.some(action=>action.href==='/search'));
 for(const role of ['ADMIN','SUPER_ADMIN','GENERAL_USER','STAFF','USER'])assert.equal(canOpenRoute(role,'/search'),false);
});
