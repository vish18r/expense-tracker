import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import ts from 'typescript';
import {face,scale,lineHeight,typeStyle,embeddedFaces,FONT_SOURCE} from './typography';

test('only the typography layer selects faces or imports native text',()=>{
 const violations:string[]=[];
 for(const file of readdirSync('src',{recursive:true}) as string[]){
  const path=file.replaceAll('\\','/');
  if(!/\.[jt]sx?$/.test(path)||/\.test\.[jt]sx?$/.test(path)||['ui/AppText.tsx','typography.ts'].includes(path))continue;
  const tree=ts.createSourceFile(path,readFileSync('src/'+file,'utf8'),ts.ScriptTarget.Latest,true);
  function visit(n:ts.Node){
   const flag=()=>violations.push(path+' line '+(1+tree.getLineAndCharacterOfPosition(n.getStart(tree)).line));
   if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)&&
     ['react-native','react-native-svg'].includes(n.moduleSpecifier.text)){
    const names=n.importClause?.namedBindings;
    if(names&&ts.isNamedImports(names)&&names.elements.some(e=>['Text','TextInput'].includes((e.propertyName??e.name).text)))flag();
   }
   if((ts.isPropertyAssignment(n)||ts.isJsxAttribute(n)||ts.isShorthandPropertyAssignment(n))&&
      n.name.getText(tree).replace(/['"]/g,'')==='fontFamily')flag();
   if((ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n))&&/\.(Text|TextInput)$/.test(n.tagName.getText(tree)))flag();
   ts.forEachChild(n,visit);
  }
  visit(tree);
 }
 assert.deepEqual(violations,[]);
});
test('weights, italics, navigation fallback and comfortable leading',()=>{
 assert.equal(face(400),'regular');
 assert.equal(face('400',true),'italic');
 for(const w of [500,600,700,800]){
  assert.equal(face(w),'bold');
  assert.equal(face(String(w),true),'boldItalic');
 }
 assert.equal(typeStyle('android',false,600).fontFamily,'serif');
 assert.equal(typeStyle('android',true,600).fontFamily,embeddedFaces('android').bold);
 assert.deepEqual(Object.values(scale),[36,26,20,17,14,12]);
 for(const size of Object.values(scale))assert.ok(lineHeight(size)>=size*1.35);
});

// Read the Unicode BMP format-4 cmap directly from each bundled TrueType face.
function glyph(font:Buffer,point:number){
 const u=(i:number)=>font.readUInt16BE(i);
 for(let i=12;i<12+16*u(4);i+=16){
  if(font.toString('ascii',i,i+4)!=='cmap')continue;
  const table=font.readUInt32BE(i+8);
  for(let t=table+4;t<table+4+8*u(table+2);t+=8){
   const start=table+font.readUInt32BE(t+4);
   if(u(start)!==4)continue;
   const length=u(start+6);
   for(let k=start+14;k<start+14+length;k+=2){
    const first=u(k+length+2);
    if(point<first||point>u(k))continue;
    const r=k+3*length+2;
    const id=u(r)?u(r+u(r)+2*(point-first)):point;
    if(id&&((id+u(r-length))&65535))return true;
   }
  }
 }
 return false;
}
test('all four bundled Tinos faces support rupees and preserve the Hindi fallback sample',()=>{
 if(FONT_SOURCE!=='tinos')return;
 const plugins=JSON.parse(readFileSync('app.json','utf8')).expo.plugins;
 const files:string[]=plugins.find((item:string[])=>item[0]==='expo-font')[1].fonts;
 assert.equal(new Set(files).size,4);
 for(const file of files){
  assert.ok(existsSync(file));
  const font=readFileSync(file);
  for(const c of '₹1,25,000.50')assert.ok(glyph(font,c.charCodeAt(0)));
  const missing=[...new Set([...'नमस्ते भारत'].filter(c=>!glyph(font,c.charCodeAt(0))))];
  assert.deepEqual(missing,[...'नमस्तेभार']);
 }
});
