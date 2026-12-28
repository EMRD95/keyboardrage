const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');const path=require('node:path');
test('arcade word lanes avoid the HUD when they fit and preserve classic fallback for wide text',async()=>{
 const file=path.join(__dirname,'../public/arcade-layout.ts');assert.ok(fs.existsSync(file),'arcade word layout helper exists');
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ES2020}}).outputText;
 const {arcadeWordX}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 for(let i=0;i<100;i++){
  const x=arcadeWordX(350,180,300,500,24,596,()=>i/100);
  assert.ok(x>=24&&x<=596);assert.ok(x+180<=284||x>=516);
 }
 assert.equal(arcadeWordX(30,180,300,500,24,596),30);
 assert.equal(arcadeWordX(150,600,300,500,24,176),150);
});
