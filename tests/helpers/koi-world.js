// Exercise the installed browser-only SDK and actual TS, never an imitation of contacts.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'../..');
const cache={};
function load(name,external) {
  if(cache[name])return cache[name];
  const code=fs.readFileSync(path.join(root,'public',name+'.ts'),'utf8');
  const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
  const out=cache[name]={};
  new Function('exports','require',js)(out,id=>id.includes('physx-js-webidl') ? external : load(path.basename(id,'.js')));
  return out;
}
async function open(t) {
  const pkg=path.join(root,'node_modules/physx-js-webidl');
  const esm=path.join(pkg,'physx-js-webidl.mjs');
  const context=vm.createContext({window:{},console,WebAssembly,TextDecoder,TextEncoder,URL,performance,setTimeout,clearTimeout,fetch});
  const mod=new vm.SourceTextModule(fs.readFileSync(esm,'utf8'),{context,initializeImportMeta(m){m.url='file://'+esm;}});
  await mod.link(()=>{throw Error('unexpected import');});await mod.evaluate();
  const factory=()=>mod.namespace.default({wasmBinary:fs.readFileSync(path.join(pkg,'physx-js-webidl.wasm'))});
  const {PhysXPusherWorld}=load('pusher-physx',factory);
  const world=await PhysXPusherWorld.create({dynamicCCD:'speculative'});
  t?.after(()=>world.dispose());
  const table=load('koi-table'),{KoiRun}=load('koi-engine'),r=new KoiRun();
  const paid=[],board=new table.KoiTable(world,(x,v)=>{r.collect(v);paid.push(v);});
  const advance=frames=>{for(let i=0;i<frames;i++)board.update(1/60,r);};
  return {board,world,r,paid,advance,...table};
}
module.exports={open,load};
