const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const vm=require('node:vm');
function harness(){
 const source=fs.readFileSync(path.join(__dirname,'../public/game.ts'),'utf8');
 const ast=ts.createSourceFile('game.ts',source,ts.ScriptTarget.Latest,true);
 const cls=ast.statements.find(n=>ts.isClassDeclaration(n)&&n.name.text==='Game');
 const methods=['startGameSession','gameOver'];
 const body=cls.members.filter(n=>methods.includes(n.name?.getText(ast))).map(n=>n.getText(ast)).join('\n');
 const code=ts.transpileModule(`class Harness {${body}}; globalThis.Harness=Harness`,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 const storage=new Map([['mode','rage'],['precision','98'],['kr_pending_score','keep-classic']]);
 let requests=[];
 const sandbox={console,Date,performance:{now:()=>0},cancelAnimationFrame(){},window:{location:{href:'unchanged'}},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},
  fetch:async(url,opts)=>{requests.push(url);return{ok:true,status:200,json:async()=>({sessionId:'classic-id',finishToken:'classic-token'})}}};
 vm.runInNewContext(code,sandbox);
 const game=new sandbox.Harness();
 Object.assign(game,{mode:'arcade',activeGameSession:{sessionId:'old-ranked',finishToken:'old'},hasStoredAuthSession:()=>true,authHeaders:()=>({}),currentScoreMode:()=>game.mode,telemetry:{clientMeta:{}},WPM:50,language:'english',frequencyLimit:200,semanticActive:false,isGameOver:false,animationFrame:null,score:450,keystrokes:50,typos:1,startTime:Date.now(),timeElapsed:1000,arcade:{snapshot:()=>({score:450,bestCombo:8,words:12,rareWords:2})},arcadeUI:{finish(...args){game.finishArgs=args;}}});
 return{game,sandbox,storage,requests};
}
test('arcade cannot start ranked sessions even for signed-in users',async()=>{
 const {game,requests}=harness();await game.startGameSession();assert.deepEqual(requests,[]);assert.equal(game.activeGameSession,null);
});
test('arcade game-over stays local and leaves classic result storage intact',async()=>{
 const {game,requests,sandbox,storage}=harness();await game.gameOver();assert.deepEqual(requests,[]);assert.equal(sandbox.window.location.href,'unchanged');assert.equal(storage.get('mode'),'rage');assert.equal(storage.get('precision'),'98');assert.equal(storage.get('kr_pending_score'),'keep-classic');assert.ok(game.finishArgs);assert.equal(game.finishArgs[0].score,450);assert.equal(game.finishArgs[1],450);assert.equal(game.finishArgs[2],true);
});
test('late classic finish cannot redirect or overwrite a newly started arcade run',async()=>{
 const {game,requests,sandbox,storage}=harness();
 let resolve;let payload;
 sandbox.fetch=(url,options)=>{requests.push(url);payload=JSON.parse(options.body);return new Promise(r=>{resolve=r;});};
 game.mode='rage';game.score=5;game.startSequence=1;
 const pending=game.gameOver();
 assert.deepEqual(requests,['/game/finish']);assert.equal(payload.clientScore,5);
 game.mode='arcade';game.score=450;game.language='french';game.startSequence=2;game.isGameOver=false;
 resolve({status:200,ok:true,json:async()=>({verificationStatus:'published'})});
 await pending;
 assert.equal(sandbox.window.location.href,'unchanged');
 assert.equal(storage.get('kr_last_score_status'),undefined);
 assert.equal(storage.get('kr_pending_score'),'keep-classic');
});

test('classic session creation still works',async()=>{
 const {game,requests}=harness();game.mode='rage';await game.startGameSession();assert.deepEqual(requests,['/game/start']);assert.equal(game.activeGameSession.sessionId,'classic-id');
});

test('late classic start is ignored after switching into arcade',async()=>{
 const {game,sandbox}=harness();game.mode='rage';game.startSequence=1;
 sandbox.fetch=async()=>{game.mode='arcade';game.startSequence=2;return{status:200,ok:true,json:async()=>({sessionId:'stale',finishToken:'stale'})};};
 await game.startGameSession();assert.equal(game.activeGameSession,null);
});

test('classic finish guards changes that happen during response JSON parsing',async()=>{
 const {game,sandbox,storage}=harness();game.mode='rage';game.startSequence=1;
 sandbox.fetch=async()=>({status:200,ok:true,json:async()=>{game.mode='arcade';game.startSequence=2;return{verificationStatus:'published'};}});
 await game.gameOver();assert.equal(sandbox.window.location.href,'unchanged');assert.equal(storage.get('kr_last_score_status'),undefined);assert.equal(storage.get('kr_pending_score'),'keep-classic');
});

test('unchanged classic finish still redirects with its original score',async()=>{
 const {game,sandbox,requests}=harness();game.mode='rage';game.score=5;
 await game.gameOver();assert.deepEqual(requests,['/game/finish']);assert.equal(sandbox.window.location.href,'/game-over.html?score=5&language=english&WPM=50');
});
