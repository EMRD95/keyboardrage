// Local A/B fixture. Pass a checkout path as argv[2] to measure that build instead.
// node --experimental-vm-modules scripts/measure-koi-motion.cjs [checkout] [offset in ticks]
const {resolve}=require('node:path');
const {open}=require(resolve(process.argv[2]||process.cwd(),'tests/helpers/koi-world'));
const delay=Number(process.argv[3]||120);
const feed=Number(process.argv[4]||256),awards=Number(process.argv[5]??2),duration=Number(process.argv[6]||1320);
const mean=(cs,k)=>cs.reduce((s,c)=>s+c[k],0)/cs.length;
function track(board,id,edge){
  const coins=board.disks.filter(c=>c.tower===id),x=mean(coins,'x'),z=mean(coins,'z');
  const support=board.disks.filter(c=>!c.tower && c.y<.32 && Math.hypot(c.x-x,c.z-z)<1.55);
  const z0=mean(support,'z'),history=[];
  let previous=z,maxSpeed=0,maxLead=0,firstDrop=null;
  return tick=>{
    const cx=mean(coins,'x'),cz=mean(coins,'z'),dz=cz-z,bed=mean(support,'z')-z0;
    if(firstDrop===null && coins.some(c=>c.y<-.32 && c.z>edge))firstDrop=tick;
    if(firstDrop===null){
      maxSpeed=Math.max(maxSpeed,(cz-previous)*120);
      if(support.length)maxLead=Math.max(maxLead,dz-bed);
    }
    previous=cz;
    if(tick%120===0)history.push({seconds:tick/120,dz,bed,intact:coins.filter(c=>c.y>=0 && Math.hypot(c.x-cx,c.z-cz)<1.2 && Math.hypot(c.qx,c.qz)<.1).length});
    return {id,count:coins.length,maxSpeed,maxLead,firstDrop,history};
  };
}
function bursts(samples){
  let peak=0,start=0,repeated=0;
  for(let i=0;i<samples.length;i++){
    while(samples[i]-samples[start]>=6)start++;
    if(samples[i]===samples[i-1])repeated++;
    peak=Math.max(peak,i+1-start);
  }
  return {count:samples.length,peak50ms:peak,sameTick:repeated};
}
(async()=>{
  const {board:b,r,EDGE}=await open();
  try {
    const tracks=[1,2,3].map(id=>track(b,id,EDGE));
    let travel;
    const first=b.disks.filter(c=>c.tower===1);
    const fallen=new Set(),front=[],all=[];
    const crown=()=>Math.max(...first.map(c=>c.y));
    const center=()=>first.reduce((y,c)=>y+c.y,0)/first.length;
    let y0=0,top=0,rise=0,topRise=0,tilted=0;
    for(let i=0;i<delay+duration;i++){
      if(i===delay){r.towers=awards;r.pending=feed;y0=center();top=crown();}
      const previous=b.won+b.lost;
      b.update(1/120,r);
      travel=tracks.map(f=>f(i+1));
      if(i>=delay && i<delay+120){
        rise=Math.max(rise,center()-y0);topRise=Math.max(topRise,crown()-top);
      }
      for(const c of b.disks){
        if(c.z<EDGE || c.y>=-.32 || fallen.has(c.id))continue;
        fallen.add(c.id);front.push(i);
        if(Math.hypot(c.qx,c.qz)>.15)tilted++;
      }
      for(let j=previous;j<b.lost+b.won;j++)all.push(i);
    }
    console.log(JSON.stringify({delay,feed,awards,duration,travel,rise,topRise,front:bursts(front),first100:bursts(front.slice(0,100)),tilted,all:bursts(all),
      won:b.won,lost:b.lost,pool:b.disks.length,waiting:r.pending,built:b.built}));
  } finally {b.dispose();}
})().catch(err=>{console.error(err);process.exitCode=1;});