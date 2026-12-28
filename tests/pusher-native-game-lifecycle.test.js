const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject};}
function fixture(){
 const source=fs.readFileSync(require('node:path').join(__dirname,'../public/game.ts'),'utf8');
 const file=ts.createSourceFile('game.ts',source,ts.ScriptTarget.Latest,true);
 const cls=file.statements.find(n=>ts.isClassDeclaration(n)&&n.name.text==='Game');
 const names=['switchPusherProfile','changeTheme','restart','tickPusher','handleKeydown','queuePusherControl','updatePusherControls','setupPusherControls','retryTheme','clearThemeLoadError','reportThemeLoadError','waitForThemeBeforeWords','themeReady'];
 const code=cls.members.filter(m=>names.includes(m.name?.getText(file))).map(m=>m.getText(file)).join('\n');
 const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:'',style:{},setAttribute(){},removeAttribute(){},addEventListener(type,fn){this[type]=fn;}});return nodes.get(id);}
 const typing={exports:{}};new Function('exports',ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../public/typing-input.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(typing.exports);
 const context={WORD_FILL:'#fff',WORD_DANGER:'#f00',...typing.exports,console,Date,performance,Element:class{},DEFAULT_THEME:'classic',DEFAULT_LANGUAGE:'english',DEFAULT_FREQUENCY_LIMIT:200,CUSTOM_YOUTUBE_THEME_ID:'custom',VIDEO_THEMES:{},localStorage:{getItem:()=>null,setItem(){}},document:{body:{setAttribute(){}},getElementById:node},requestAnimationFrame:()=>1};
 vm.runInNewContext(ts.transpileModule('class Harness{'+code+'};globalThis.Harness=Harness;',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,context);
 const g=new context.Harness();let visible=false;
 const native={setVisible(){},dispose(){this.disposed=true;}};
 Object.assign(g,{pusherProfiles:new Map(),pusherWordEvents:[],theme:'coin-pusher',themeSelector:{value:'coin-pusher'},themeLoadSequence:0,failedThemeInstance:null,initialized:true,startSequence:0,pusherPaid:3,pusherClaw:4,pusherSpin:5,pusherFree:0,pusherDropClock:0,pusherBurstClock:0,pusherDailyCheck:Date.now(),pusherTiltPending:false,pusherSkillStopPending:false,pause:false,isGameOver:false,WPM:40,score:123,
 threeThemeInstances:new Map([['coin-pusher',native]]),arcade:{reset(){}},arcadeUI:{reset(){},setActive(){}},pusher:{resetProgress(){},snapshot:()=>({wallet:30})},pusherEffects:{reset(){}},persistPusher(){},clearWords(){},fetchWords:async()=>{},updateHud(){},updateThemeVisuals(){},isThreeFractalTheme:()=>true,ensureThemeInstance(){},showThemeLoader(){visible=true;},hideThemeLoader(){visible=false;},language:'english',frequencyLimit:200});
 return{g,native,node,loader:()=>visible};
}
test('deluxe restart appends a partial reset after earned events, preserving all admission queues',()=>{
 const {g}=fixture();g.theme='coin-pusher-deluxe';g.pusherDeluxe=g.pusher;g.pusherFree=2;g.pusherWordEvents=[{tier:2,clean:true,chars:8}];g.restart(40);
 assert.deepEqual(JSON.parse(JSON.stringify(g.pusherWordEvents)),[{tier:2,clean:true,chars:8},{tier:-2,clean:false,chars:0}]);assert.deepEqual([g.pusherPaid,g.pusherClaw,g.pusherSpin,g.pusherFree],[3,4,5,2]);
});
test('deluxe typo appends a break event and keeps earlier earned word events',()=>{
 const {g}=fixture();g.theme='coin-pusher-deluxe';g.pusherDeluxe={typo(){}};g.words=[{text:'bonjour ',baseText:'bonjour',originalText:'bonjour ',currentIndex:0}];Object.assign(g,{beginActiveWord(){},recordKeyTelemetry(){},updateWordTexture(){},activeWordTypos:0,activeWordKeystrokes:0,keystrokes:0,typos:0,requireDiacriticsSetting:true,pusherWordEvents:[{tier:1,clean:true,chars:5}]});g.handleKeydown({key:'x',target:null,preventDefault(){},getModifierState:()=>false});assert.deepEqual(JSON.parse(JSON.stringify(g.pusherWordEvents)),[{tier:1,clean:true,chars:5},{tier:-1,clean:false,chars:0}]);
});
test('existing selector accepts only French/English for deluxe and isolates the classic language preference',()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../public/game.ts'),'utf8');const file=ts.createSourceFile('game.ts',source,ts.ScriptTarget.Latest,true),cls=file.statements.find(n=>ts.isClassDeclaration(n)&&n.name.text==='Game');const method=cls.members.find(m=>m.name?.getText(file)==='setLanguage').getText(file);const writes=[];const ctx={localStorage:{setItem:(...v)=>writes.push(v)}};vm.runInNewContext(ts.transpileModule('class H{'+method+'};globalThis.H=H;',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,ctx);const g=new ctx.H();Object.assign(g,{theme:'coin-pusher-deluxe',language:'english',clearWords(){},restart(){},WPM:40});g.setLanguage('french');assert.equal(g.language,'french');assert.deepEqual(writes,[['kr_pusher_deluxe_language','french']]);g.setLanguage('german');assert.equal(g.language,'french');g.theme='coin-pusher';g.setLanguage('english');assert.equal(g.language,'french');g.theme='classic';g.setLanguage('german');assert.deepEqual(writes[1],['language','german']);
});
test('both cabinets score one and capture dirty completion before telemetry resets',()=>{
 for(const theme of ['coin-pusher','coin-pusher-deluxe']){const{g}=fixture();const completed=[];Object.assign(g,{theme,score:0,words:[{text:' ',baseText:'été en ville',originalText:'été en ville ',currentIndex:12}],batchSize:0,activeWordTypos:1,activeWordKeystrokes:0,keystrokes:0,typos:1,requireDiacriticsSetting:true,beginActiveWord(){},recordKeyTelemetry(){},completePusherWord:(w,clean)=>completed.push(clean),recordCompletedWord(){this.activeWordTypos=0;},removeWord(){}});g.handleKeydown({key:' ',target:null,preventDefault(){},getModifierState:()=>false});assert.deepEqual(completed,[false]);assert.equal(g.score,1);}
});
test('settings buttons queue manual controls while paused, retry until accepted only on active frames',()=>{
 const {g,native,node}=fixture();g.setupPusherControls();g.pause=true;
 node('pusher-tilt').click();node('pusher-clutch').click();
 assert.equal(g.pusherTiltPending,true);assert.equal(g.pusherSkillStopPending,true);
 let tilt=0,clutch=0,accept=false;native.triggerTilt=()=>{tilt++;return accept;};native.triggerSkillStop=()=>{clutch++;return accept;};
 g.tickPusher(100);assert.deepEqual([tilt,clutch],[0,0]);
 g.pause=false;g.theme='classic';g.tickPusher(100);assert.deepEqual([tilt,clutch],[0,0]);
 g.theme='coin-pusher';g.tickPusher(100);assert.deepEqual([tilt,clutch],[1,1]);assert.equal(g.pusherTiltPending,true);
 accept=true;g.tickPusher(100);g.tickPusher(100);assert.deepEqual([tilt,clutch],[2,2]);
 assert.equal(g.pusherTiltPending,false);assert.equal(g.pusherSkillStopPending,false);
 assert.match(node('pusher-machine-control-status').textContent,/accepted/i);
});
test('PageUp and PageDown queue controls before typing telemetry, only active and unpaused',()=>{
 const {g}=fixture();let prevented=0;g.words=[{text:'hello '}];g.keystrokes=0;g.typos=0;
 for(const key of ['PageUp','PageDown'])g.handleKeydown({key,target:null,preventDefault(){prevented++;},getModifierState:()=>false});
 assert.equal(g.pusherTiltPending,true);assert.equal(g.pusherSkillStopPending,true);assert.equal(prevented,2);assert.equal(g.keystrokes,0);assert.equal(g.typos,0);
 g.pusherTiltPending=false;g.pause=true;g.handleKeydown({key:'PageUp',target:null});assert.equal(g.pusherTiltPending,false);
 g.pause=false;g.theme='classic';g.words=[];g.handleKeydown({key:'PageUp',target:null,preventDefault(){},getModifierState:()=>false});assert.equal(g.pusherTiltPending,false);
});
test('native ready rejection hides loader, reports error and retry replaces only failed instance',async()=>{
 const {g,native,node,loader}=fixture();const d=deferred();native.ready=()=>d.promise;
 g.initialized=false;g.changeTheme();assert.equal(loader(),true);
 d.reject(Error('wasm failed'));await new Promise(setImmediate);
 assert.equal(loader(),false);assert.equal(node('theme-load-error').hidden,false);
 assert.match(node('theme-load-error-text').textContent,/failed|unable|could not/i);
 const replacement={setVisible(){},ready:()=>Promise.resolve()};g.ensureThemeInstance=()=>g.threeThemeInstances.set('coin-pusher',replacement);
 g.retryTheme();await new Promise(setImmediate);
 assert.equal(native.disposed,true);assert.equal(g.threeThemeInstances.get('coin-pusher'),replacement);
 assert.equal(node('theme-load-error').hidden,true);assert.equal(loader(),false);
 assert.deepEqual([g.pusherPaid,g.pusherClaw,g.pusherSpin,g.score],[3,4,5,123]);
});
test('stale ready success or failure cannot hide current loader or report errors',async()=>{
 for(const rejected of [false,true]){
 const {g,native,node,loader}=fixture();const old=deferred(),current=deferred();native.ready=()=>old.promise;
 g.initialized=false;g.changeTheme();g.themeSelector.value='other';g.threeThemeInstances.set('other',{setVisible(){},ready:()=>current.promise});g.changeTheme();
 rejected?old.reject(Error('old failure')):old.resolve();await new Promise(setImmediate);
 assert.equal(loader(),true);assert.equal(node('theme-load-error').hidden,true);
 current.resolve();await new Promise(setImmediate);assert.equal(loader(),false);
 }
});
test('word startup ready rejection is handled without an unhandled rejection',async()=>{
 const {g,native,node,loader}=fixture();native.ready=()=>Promise.reject(Error('failed startup'));
 await g.waitForThemeBeforeWords(g.startSequence);assert.equal(loader(),false);assert.equal(node('theme-load-error').hidden,false);
});
test('theme exit and reentry preserve unaccepted credits and cached admitted machine',()=>{
 const {g,native,node}=fixture();g.themeSelector.value='classic';g.changeTheme();
 assert.deepEqual([g.pusherPaid,g.pusherClaw,g.pusherSpin],[3,4,5]);
 let admissions=0;native.triggerClaw=()=>{admissions++;return true;};g.tickPusher(100);assert.equal(admissions,0);
 assert.equal(node('pusher-machine-controls').hidden,true);
 g.themeSelector.value='coin-pusher';g.changeTheme();assert.equal(node('pusher-machine-controls').hidden,false);
 assert.equal(g.threeThemeInstances.get('coin-pusher'),native);g.tickPusher(100);assert.equal(admissions,1);assert.equal(g.pusherClaw,3);
});
