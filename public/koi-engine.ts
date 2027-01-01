import type { Tier } from './pusher-engine.js';

export const STREAK = 5;
export const DURATION = 8000;
const WORTH = { common: 1, silver: 2, gold: 4 };

export const TARGETS = [40,70,100,130,160,200] as const;
// Feed, spins, balls, ready-made courses. These are physical credits, not cash.
export const PRIZES = [[4,1,1,0],[8,1,2,0],[12,1,3,0],[18,2,4,0],[26,2,5,1],[36,3,6,1]] as const;
const SPLIT = 2500;
export const TRIAL = 15000;
const BREAK = 1800;
export const CLEAR_HOLD=900, RECEIPT_MS=5200;
const PRIZE_NAMES=['drop','spin','ball','tower'];
function sprintReceipt(level:number) {
  const tier=TARGETS[level-1]??0;
  const prizes=PRIZES[level-1]??[0,0,0,0] as const;
  const labels=prizes.map((n,i)=>n?`+${n} ${PRIZE_NAMES[i]}${n>1?'s':''}`:'').filter(Boolean);
  const text=tier?`15s clear at ${tier} WPM: ${labels.join(', ')}.`:'15s clean. Hold 40 WPM for a prize.';
  return {tier,prizes,text};
}

function level(speed:number) {
  let n=0;
  while (n<TARGETS.length && speed>=TARGETS[n]) n++;
  return n;
}

// Active play time only. The falling speed follows recent typing, not the
// sprint target. A slow start never forces the player to chase a fast preset.
export class Pace {
  wpm = 0;
  fall = 24;
  average = 0;
  elapsed = 0;
  turbo = false;
  progressMs = 0;
  boost = 1;
  maxBoost = 3.5;
  maxBoostSeen = 1;
  accel = 0;
  private baseWpm = 0;
  private momentum = 0;
  private time = 0;
  private start = 0;
  private intervals = 0;
  private splitStart = 0;
  private splitKeys = 0;
  private slowest = Infinity;
  private samples:number[] = [];
  private last = -Infinity;

  get tier() { return level(Math.min(this.average,this.slowest/.85)); }
  get cleanWpm() {
    if (!this.average) return 0;
    return Number.isFinite(this.slowest) ? Math.min(this.average, Math.floor(this.slowest / .85 + 1e-6)) : this.average;
  }
  get volley() { return level(this.wpm); }
  get idle() { return Math.max(0,this.time-this.last); }
  get fuse() { return Math.max(0,Math.min(1,(BREAK-this.idle)/1200)); }

  clear() {
    this.samples.length = 0;
    this.wpm = this.average = this.elapsed = 0;
    this.progressMs = this.accel = this.baseWpm = this.momentum = 0;
    this.boost = this.maxBoostSeen = 1;
    this.last = -Infinity;
    this.fall = Math.min(42,this.fall);
  }
  private begin(now:number,keepMomentum=false) {
    this.start = this.splitStart = now;
    this.intervals = this.splitKeys = this.elapsed = this.progressMs = 0;
    this.slowest = Infinity;
    this.average = this.wpm;
    if (!keepMomentum) { this.boost = this.maxBoostSeen = 1; this.momentum = 0; this.accel = 0; this.baseWpm = 0; }
    else { this.boost = 1 + (this.boost - 1) * 0.65; this.momentum *= 0.65; this.maxBoostSeen = this.boost; }
  }
  tick(ms:number) {
    this.time += ms;
    const idle = this.idle;
    const lost = this.samples.length>0 && idle>=BREAK;
    if (lost) this.clear();
    if (this.samples.length) {
      this.elapsed=Math.max(0,Math.min(TRIAL,this.time-this.start));
      if (this.turbo) {
        if (this.wpm >= 20) {
          if (this.baseWpm <= 0) this.baseWpm = this.wpm;
          // Track how far above recent rolling pace the player is accelerating!
          this.accel = Math.max(0, this.wpm - this.baseWpm);
          const sec = ms / 1000;
          if (this.accel >= 1.5 && idle < 900) {
            this.momentum = Math.min(0.85, this.momentum + sec * 0.16);
          } else {
            this.momentum = Math.max(0, this.momentum - sec * 0.24);
          }
          const targetBoost = Math.min(this.maxBoost, 1 + Math.min(this.maxBoost - 1.75, this.accel / 14) + this.momentum);
          const tau = targetBoost > this.boost ? 240 : 900;
          this.boost += (targetBoost - this.boost) * (1 - Math.exp(-ms / tau));
          if (this.boost > this.maxBoostSeen) this.maxBoostSeen = this.boost;
          // Slow baseline EMA catches up over ~5s so sustained acceleration keeps rewarding climbs.
          this.baseWpm += (this.wpm - this.baseWpm) * (1 - Math.exp(-ms / 5200));
        } else {
          this.accel = 0;
          this.momentum = Math.max(0, this.momentum - (ms / 1000) * 0.35);
          this.boost += (1 - this.boost) * (1 - Math.exp(-ms / 500));
        }
        this.progressMs = Math.min(TRIAL, this.progressMs + ms * this.boost);
      } else {
        this.progressMs = this.elapsed;
      }
    }
    const target=this.wpm ? Math.min(210,Math.max(12,this.wpm*.96+2)) : 24;
    const soften=idle>620 ? Math.min(target,28) : target;
    this.fall+=(soften-this.fall)*(1-Math.exp(-ms/(soften<this.fall?400:1250)));
    return lost;
  }
  hit(offset:number) {
    const now=this.time+offset;
    // Do not turn the several characters in one IME/paste event into a speed record.
    if(now-this.last<10) return 0;
    if(now-this.last>=BREAK)this.clear();
    this.last=now;
    const samples=this.samples;
    samples.push(now);
    while(samples.length>5 && now-samples[0]>4000) samples.shift();
    if(samples.length===1){ this.begin(now);return 0; }
    if(samples.length>=5) this.wpm=Math.min(240,Math.round(12000*(samples.length-1)/(now-samples[0])));
    const ms=now-this.start;
    this.intervals++; this.splitKeys++;
    this.average=this.intervals<4 ? 0 : Math.min(240,Math.floor(12000*this.intervals/ms+1e-6));
    // A very fast burst cannot cover a slow half. Allow a little unevenness
    // between 2.5-second splits; the whole 15 s must still meet the target.
    const split=now-this.splitStart;
    if(split>=SPLIT || (ms>=TRIAL-1e-6 && split>SPLIT*.4)) {
      this.slowest=Math.min(this.slowest,12000*this.splitKeys/split);
      this.splitStart=now;this.splitKeys=0;
    }
    const done = this.turbo ? this.progressMs >= TRIAL - 1e-6 : ms >= TRIAL - 1e-6;
    if(!done) return 0;
    const won=this.tier;
    this.begin(now, this.turbo);
    // A clean finish below the first tier still deserves feedback.
    return won || -1;
  }
}

/** Game-owned. Only the table can consume a credit, only after finding an empty inlet. */
export class KoiRun {
  festival?:import('./lantern.js').Festival;
  jackpot?:import('./jackpot.js').JackpotState;
  streak = 0;
  pending = 0;
  marked = 0;
  rush = 0;
  charge = 0;
  focus = {x:.5, y:.28, width:.11, height:.05};
  readonly mints:{x:number;y:number;width:number;height:number;text:string;tier:Tier;gift?:number}[]=[];
  drive = 0;
  readonly pace = new Pace();
  balls = 0;
  spins = 0;
  towers = 0;
  lastSprint = 0;
  sprintFeed = 0;
  sprintKoi = 0;
  receipt?: { tier: number; prizes: readonly [number, number, number, number]; text: string };
  private receiptTime=0;
  sprintTime = 0;
  sprintId = 0;
  dirty = false;
  started = false;
  words = 0;
  treasure = 20;
  lastCost = 0;
  warning = 0;
  armed = false;
  tier: Tier = 'common';
  keyId = 0;
  lastReward = 0;
  successId = 0;
  missId = 0;

  key(correct: boolean, typed: number, length: number, offset = 0) {
    this.started = this.armed = true;
    if (!correct) {
      this.penalty(3);
      this.dirty = true;
    } else if (!this.dirty) {
      // A key can cross the expiry boundary before the next animation frame.
      if (Number.isFinite(this.pace.idle) && this.pace.idle+offset>=BREAK) this.streak = this.rush = 0;
      const won = this.pace.hit(offset);
      if (won) {
        if (this.jackpot) {
          const achieved = this.pace.cleanWpm || this.pace.average || this.pace.wpm;
          const stake = this.jackpot.queueStreak(achieved);
          this.lastSprint = achieved;
          this.sprintTime = CLEAR_HOLD;
          this.sprintId++;
          this.spins++;
          const tag = this.pace.boost > 1.15 ? `⚡ ${this.pace.boost.toFixed(1)}× · ` : '';
          this.receipt = {
            tier: achieved,
            prizes: [0, 1, 0, 0] as const,
            text: `${tag}${achieved} WPM · ${stake.label} spin`,
          };
          this.receiptTime = RECEIPT_MS;
        } else {
          this.receipt=sprintReceipt(won);
          this.receiptTime=RECEIPT_MS;
          this.lastSprint=this.receipt.tier;
          if(won>0) {
            this.sprintTime=CLEAR_HOLD;
            this.sprintId++;
            const [drops,spins,balls,towers]=this.receipt.prizes;
            this.pending+=drops;
            this.sprintFeed+=drops;
            if(this.lastSprint>=100){this.marked++;this.sprintKoi++;}
            this.spins+=spins;
            this.balls+=balls;
            this.towers+=towers;
          }
        }
      }
      this.charge = typed / length;
      this.drive = Math.min(1, this.drive + .44);
      this.keyId++;
    }
  }

  private penalty(cost:number) {
    this.lastCost = Math.min(cost,this.treasure);
    this.treasure -= this.lastCost;
    this.streak = this.charge = this.drive = this.rush = this.sprintTime = 0;
    this.pace.clear();
    this.warning = 880;
    this.missId++;
  }

  miss() {
    if (this.armed) this.penalty(5);
    this.armed = this.dirty = false;
  }

  collect(value: number) { this.treasure += value; }

  get litGems() {
    const n = this.streak % STREAK;
    return this.rush > 0 && this.streak > 0 && n === 0 ? STREAK : n;
  }

  value(tier:Tier) {
    if (this.jackpot) return tier === 'gold' ? 3 : tier === 'silver' ? 2 : 1;
    const volley=(this.streak+1)%STREAK===0 ? this.pace.volley : 0;
    return WORTH[tier]*(this.rush>0?2:1)+volley;
  }

  finish(tier: Tier, clean: boolean, text = '') {
    this.words++;
    this.dirty = false;
    this.charge = 0;
    this.warning = 0;
    if (!clean) { this.streak = 0; return; }
    if (this.jackpot) {
      // Word-only play drops 1 silver coin (normal), 2 (blue/silver word), or 3 (gold word) at cost 2
      // (avg 1.28 < 2.00 -> still < 1.0 RTP without 15s slot streaks!).
      const count = tier === 'gold' ? 3 : tier === 'silver' ? 2 : 1;
      this.treasure = Math.max(0, this.treasure - this.jackpot.wordCost);
      this.streak++;
      this.pending += count;
      this.lastReward = count;
      const base = { ...this.focus, text: text.trim(), tier };
      for (let i = 0; i < count; i++) {
        this.mints.push(count === 1 ? base : { ...base, x: Math.max(0.08, Math.min(0.92, base.x + (i - (count - 1) * 0.5) * 0.032)) });
      }
      this.successId++;
      this.drive = 1;
      return;
    }
    // Pay once per play, never per bonus drop. Keep practice open at zero.
    this.treasure=Math.max(0,this.treasure-2);
    const feed = this.value(tier);
    this.streak++;
    if(this.streak % 3 === 0) this.balls++;
    if(this.streak % 10 === 0) this.spins++;
    if(this.streak % 15 === 0) this.towers++;
    if (this.streak % STREAK === 0 && this.pace.wpm >= TARGETS[0]) {
      this.rush = DURATION;
    }
    this.pending += feed;
    this.lastReward = feed;
    const mint={...this.focus,text:text.trim(),tier};
    this.mints.push(this.festival?{...mint,gift:this.festival.mint(tier)}:mint);
    this.festival?.signal(this,0);
    this.successId++;
    this.drive = 1;
  }

  tick(ms: number) {
    if (ms <= 0 || !Number.isFinite(ms)) return;
    this.festival?.tick(ms);
    this.jackpot?.tick(ms);
    if(this.pace.tick(ms)) this.streak = this.rush = 0;
    this.sprintTime = Math.max(0,this.sprintTime-ms);
    if(this.receipt && (this.receiptTime-=ms)<=0)this.receipt=undefined;
    this.warning = Math.max(0, this.warning - ms);
    this.rush = Math.max(0, this.rush - ms);
    this.drive = Math.max(0, this.drive - ms / 850);
  }

  reset() {
    this.festival?.reset();
    this.jackpot?.reset();
    this.started = this.armed = this.dirty = false;
    this.warning = this.lastCost = 0;
    this.pace.clear();this.pace.fall = 24;
    this.receipt=undefined;
    this.sprintTime = this.lastSprint = this.receiptTime = 0;
    this.streak = this.rush = this.charge = this.drive = this.words = 0;
  }
}
type Entry = { text: string; rank: number; tier: Tier };
const bands: Tier[] = ['common','silver','gold'];
const defaultWeights: readonly [number, number, number] = [60,28,12];

export class KoiWords {
  private pools: Entry[][] = [[],[],[]];
  private total: number;
  private weights: readonly [number, number, number];
  constructor(words: string[], limit = 10000, weights: readonly [number, number, number] = defaultWeights) {
    this.weights = weights;
    words.slice(0,limit).forEach((value,i) => {
      const text = value?.trim().normalize('NFC');
      if (!text) return;
      const k = i < 200 ? 0 : i < 1000 ? 1 : 2;
      this.pools[k].push({ text, rank: i+1, tier: bands[k] });
    });
    this.total = this.pools.reduce((n, pool, i) => n + (pool.length ? this.weights[i] : 0), 0);
    if (!this.total) throw new RangeError('No playable words');
  }
  setWeights(weights: readonly [number, number, number]) {
    this.weights = weights;
    this.total = this.pools.reduce((n, pool, i) => n + (pool.length ? this.weights[i] : 0), 0);
  }
  pick(random = Math.random) {
    let draw = random() * this.total;
    for (let k=0; k<3; k++) {
      const pool = this.pools[k];
      if (pool.length && (draw -= this.weights[k]) < 0) return pool[Math.floor(random()*pool.length)];
    }
    throw new RangeError('Invalid word draw');
  }
}

// All rows advance at the front word's pace. This coefficient is computed
// once per sprite; changes to adaptive WPM scale the whole stream together.
export function crossingMs(text: string, wpm: number, tier: Tier) {
  const keys = Math.max(2,Array.from(text).length);
  return keys * 12000 / Math.max(1,wpm) * {common:1, silver:1.13, gold:1.25}[tier];
}

// Keep a reading buffer when the player types ahead; close small gaps smoothly.
// A burst may advance multiple rows between animation frames, even on mobile.
export function streamStep(y: number, speed: number, elapsed: number, reduced: boolean) {
  const dt = Math.max(0, Math.min(120,elapsed));
  const travel = speed * dt;
  const margin = Math.max(0, 330 - y - travel);
  return travel + Math.max(0,260-y-travel,margin*(reduced ? 1 : 1-Math.exp(-dt/145)));
}

// Vertical band of the falling word stream as fractions of viewport height: spawn line (top)
// and miss line (bottom). Compact = Koi Jackpot, where the words fall all the way to mid-screen
// so they stay big and readable over the 3D cabinet; wide = classic Koi Rush.
export function wordBand(aspect:number, compact=false) {
  const portrait=aspect<.86;
  if(compact) return portrait ? {top:.065,bottom:.50} : {top:.042,bottom:.50};
  return portrait ? {top:.127,bottom:.351} : {top:.051,bottom:.445};
}

export function wordPose(aspect:number, fraction:number, width:number, lane:number, active:boolean, compact=false) {
  const portrait=aspect<.86;
  // Compact (Koi Jackpot): spread words cleanly from the top down to mid-screen with generous
  // vertical spacing so consecutive rows never stack or touch.
  const {top,bottom}=wordBand(aspect,compact);
  const allowed=compact?(portrait?.86:.62):(portrait?.72:.41);
  const size=(bottom-top)/(compact?8.2:7.5) * (active ? (compact?1.0:.93) : (compact?.74:.77));
  const scale=Math.min(size/48,aspect*allowed/width);
  const side=compact
    ? Math.min(.38/aspect,portrait?.12:.21, Math.max(0,(allowed-width*scale/aspect)*.5))
    : Math.min(.30/aspect,portrait?.07:.121, Math.max(0,(allowed-width*scale/aspect)*.5));
  const x=.5+lane*side;
  const y=top+fraction*(bottom-top);
  const fade=Math.min(1,Math.max(0,1+fraction*7.5));
  return {x,y,scale,fade};
}

type Label = { originalText: string; currentIndex: number; width?: number; height?: number;
  _canvas?: HTMLCanvasElement; _ctx?: CanvasRenderingContext2D; pusherTier?: Tier };

// Keep one texture per entry. Erase consumed letters and keep the first
// remaining letter anchored at the guide, including after a precision reset.
export function paintWord(word:Label, font:string, measure:CanvasRenderingContext2D, direction:CanvasDirection='ltr') {
  const text = word.originalText.replace(/ /g,'⎵');
  const rtl = direction === 'rtl';
  const created = !word._canvas;
  if (created) {
    measure.font = font;
    measure.direction = direction;
    word.width = Math.ceil(measure.measureText(text).width)+32;
    word.height = 80;
    const canvas=word._canvas=document.createElement('canvas');
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    canvas.width = Math.ceil(word.width*dpr); canvas.height = Math.ceil(word.height*dpr);
    word._ctx=canvas.getContext('2d')!;
    word._ctx.scale(dpr,dpr);
  }
  const ctx=word._ctx!, width=word.width!;
  ctx.clearRect(0,0,width,80);
  ctx.font=font;
  const rest=text.slice(word.currentIndex);
  const body=rest.slice(0,-1), anchor=16;
  ctx.direction=rtl?'rtl':'ltr';
  ctx.textAlign=rtl?'right':'left';
  ctx.textBaseline='alphabetic';
  ctx.lineWidth=3.5;ctx.lineJoin='round';
  ctx.strokeStyle='#041922'; ctx.shadowColor='#010b12'; ctx.shadowBlur=10;
  ctx.strokeText(rest,rtl?width-anchor:anchor,56);
  ctx.shadowBlur=0;
  ctx.fillStyle=word.pusherTier==='gold'?'#ffda78':word.pusherTier==='silver'?'#8ff5ef':'#fff9e9';
  ctx.fillText(body,rtl?width-anchor:anchor,56);
  const bodyWidth = body ? ctx.measureText(body).width : 0;
  ctx.direction='ltr'; ctx.textAlign='left';
  ctx.fillStyle=body?'#b9cccb':'#ffdb81';
  ctx.fillText('⎵',rtl?width-anchor-bodyWidth-ctx.measureText('⎵').width:anchor+bodyWidth,56);
  return created;
}
