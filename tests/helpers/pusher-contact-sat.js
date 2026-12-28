// Exact SAT for the pinned native 20-sided coin prism and an axis-aligned box.
// Early exit asks only whether every separating-axis depth exceeds tolerance.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function rotate(v,q){const t=cross(q.slice(0,3),v).map(x=>2*x),c=cross(q.slice(0,3),t);return v.map((x,j)=>x+q[3]*t[j]+c[j]);}
function coinPenetratesBox(coin,center,half,tolerance){
 const pos=coin.slice(2,5),q=coin.slice(5,9),vertices=[];
 for(const s of [-1,1])for(let i=0;i<20;i++){const a=i*Math.PI/10,v=rotate([.15*Math.cos(a),s*.0275,.15*Math.sin(a)],q);vertices.push(v.map((x,j)=>x+pos[j]-center[j]));}
 const axes=[[1,0,0],[0,1,0],[0,0,1],rotate([0,1,0],q)];
 const deep=a=>{const n=Math.hypot(...a);if(n<1e-9)return true;const u=a.map(x=>x/n);let min=Infinity,max=-Infinity;for(const v of vertices){const t=dot(u,v);min=Math.min(min,t);max=Math.max(max,t);}const r=half.reduce((s,h,j)=>s+Math.abs(u[j])*h,0);return Math.min(max+r,r-min)>tolerance;};
 for(const a of axes)if(!deep(a))return false;
 const edges=[rotate([0,1,0],q)];for(let i=0;i<20;i++){const a=(i+.5)*Math.PI/10;if(!deep(rotate([Math.cos(a),0,Math.sin(a)],q)))return false;edges.push(rotate([-Math.sin(a),0,Math.cos(a)],q));}
 for(const a of axes.slice(0,3))for(const b of edges)if(!deep(cross(a,b)))return false;
 return true;
}
module.exports={coinPenetratesBox};
