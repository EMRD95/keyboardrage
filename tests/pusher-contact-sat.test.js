const{test}=require('node:test');const assert=require('node:assert/strict');const{coinPenetratesBox}=require('./helpers/pusher-contact-sat');
test('contact SAT distinguishes touching, deeply embedded and clear coin prisms',()=>{
 const center=[0,.57,0],half=[2.85,.08,2.355],coin=y=>[1,0,0,y,0,0,0,0,1];
 assert.equal(coinPenetratesBox(coin(.6775),center,half,.015),false);
 assert.equal(coinPenetratesBox(coin(.60),center,half,.015),true);
 assert.equal(coinPenetratesBox(coin(.90),center,half,.015),false);
 const a=Math.PI/6,y=.65+.15*Math.sin(a)+.0275*Math.cos(a);assert.equal(coinPenetratesBox([1,0,0,y,0,0,0,Math.sin(a/2),Math.cos(a/2)],center,half,.015),false);
});
