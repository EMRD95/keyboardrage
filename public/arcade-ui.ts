import type { ArcadeSnapshot, ArcadeWord, ArcadeResult } from './arcade-engine.js';

type Callbacks = { onReplay: () => void; onExit: () => void; onPause: () => void; onResume: () => void };
const symbols = { bolt: 'ϟ', star: '★', gem: '◆' };
const format = (value: number): string => Math.max(0, Math.floor(value)).toLocaleString('en-US');

/** Body-mounted, local-only arcade chrome. No ranked state or network access. */
export class ArcadeUI {
  private root = this.element('div', 'arcade-root');
  private hud = this.element('section', 'arcade-hud');
  private sound = this.element('button', 'arcade-sound', 'Sound off');
  private active = false;
  private paused = false;
  private score = this.element('strong', 'arcade-score', '0');
  private combo = this.element('strong', 'arcade-combo', '0');
  private multiplier = this.element('strong', 'arcade-multiplier', '×1');
  private heat = this.element('div', 'arcade-heat');
  private heatFill = this.element('div');
  private fever = this.element('span', 'arcade-fever', 'Heat · 0 / 100');
  private slots = this.element('div', 'arcade-slots');
  private slotNodes = [0, 1, 2].map(() => this.element('span', '', '·'));
  private event = this.element('div', 'arcade-event');
  private rareHint = this.element('span', 'arcade-rare');
  private pause = this.element('button', 'arcade-pause', 'Pause');
  private previousHeat = -1;
  private previousFever = false;
  private text(node: HTMLElement, value: string): void { if (node.textContent !== value) node.textContent = value; }
  update(snapshot: ArcadeSnapshot, paused: boolean, activeWord?: ArcadeWord): void {
    if (!this.active) return;
    if (paused && !this.paused) { this.silence(); this.clearRewards(); }
    this.paused = paused;
    this.text(this.score, format(snapshot.score));
    this.text(this.combo, format(snapshot.combo));
    this.text(this.multiplier, `×${snapshot.multiplier}`);
    this.text(this.pause, paused ? 'Resume' : 'Pause');
    this.text(this.rareHint, activeWord?.rare ? '◆ Rare word' : '');
    const heat = Math.min(100, Math.max(0, Math.floor(snapshot.heat)));
    if (this.previousHeat !== heat) {
      this.heat.setAttribute('aria-valuenow', String(heat));
      this.heatFill.style.setProperty('--arcade-heat', `${heat}%`);
      this.previousHeat = heat;
    }
    if (snapshot.fever !== this.previousFever) {
      this.hud.dataset.fever = String(snapshot.fever);
      this.previousFever = snapshot.fever;
    }
    const tenths = Math.ceil(Math.max(0, snapshot.feverRemainingMs) / 100);
    this.text(this.fever, snapshot.fever ? `Fever · ${(tenths / 10).toFixed(1)}s${paused ? ' · paused' : ''}` : `Heat · ${heat} / 100${paused ? ' · paused' : ''}`);
    this.slotNodes.forEach((node, i) => {
      const symbol = snapshot.slots[i];
      this.text(node, symbol ? symbols[symbol] : '·');
      const label = symbol || 'Empty';
      if (node.getAttribute('aria-label') !== label) node.setAttribute('aria-label', label);
    });
  }
  private rules = this.element('button', 'arcade-rules', 'Rules');
  private rulesDialog = this.element('section', 'arcade-rules-dialog');
  private rulesClose = this.element('button', 'arcade-rules-close', 'Back to play');
  private summary = this.element('section', 'arcade-summary');
  private replay = this.element('button', 'arcade-replay', 'Play again');
  private exit = this.element('button', 'arcade-exit', 'Exit arcade');
  private summaryFields = new Map<string, HTMLElement>();
  private rewards = this.element('div', 'arcade-rewards');
  private floating = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
  private resumeAfterRules = false;
  private returnFocus: HTMLElement | null = null;
  private finished = false;
  private soundEnabled = false;
  private audio: AudioContext | null = null;
  private voices = new Set<OscillatorNode>();
  private lastTone = -Infinity;

  private clearRewards(): void {
    for (const [node, timer] of this.floating) { clearTimeout(timer); node.remove(); }
    this.floating.clear();
  }
  reward(result: ArcadeResult, xPercent: number, yPercent: number): void {
    if (!this.active || this.paused || this.finished || !this.rulesDialog.hidden) return;
    this.text(this.event, result.label);
    if (this.floating.size >= 8) this.removeReward(this.floating.keys().next().value!);
    const node = this.element('span', '', `+${format(result.points)}`);
    node.className = 'arcade-reward';
    const bound = (n: number) => Math.min(92, Math.max(8, Number.isFinite(n) ? n : 50));
    node.style.left = `${bound(xPercent)}%`; node.style.top = `${bound(yPercent)}%`;
    this.rewards.append(node);
    this.floating.set(node, setTimeout(() => this.removeReward(node), 950));
    node.addEventListener('animationend', () => this.removeReward(node), { once: true });
    this.playTone(result);
  }
  private removeReward(node: HTMLElement): void {
    const timer = this.floating.get(node);
    if (timer !== undefined) clearTimeout(timer);
    this.floating.delete(node); node.remove();
  }
  private silence(): void {
    for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } voice.disconnect(); }
    this.voices.clear();
  }
  private playTone(result: ArcadeResult): void {
    const audio = this.audio;
    if (!this.soundEnabled || !audio || audio.state !== 'running' || this.voices.size >= 2 || audio.currentTime - this.lastTone < 0.085) return;
    this.lastTone = audio.currentTime;
    const voice = audio.createOscillator(); const gain = audio.createGain();
    voice.type = 'sine'; voice.frequency.setValueAtTime(result.feverStarted ? 880 : result.matched ? 660 : result.rare ? 554.37 : 440, audio.currentTime);
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime(0.035, audio.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.13);
    voice.connect(gain); gain.connect(audio.destination); this.voices.add(voice);
    voice.onended = () => { this.voices.delete(voice); voice.disconnect(); gain.disconnect(); };
    voice.start(); voice.stop(audio.currentTime + 0.15);
  }
  private setModal(open: boolean): void {
    if (open) this.root.dataset.modal = 'true';
    else delete this.root.dataset.modal;
    this.hud.inert = open;
    for (const button of [this.pause, this.sound, this.rules]) button.disabled = open;
  }
  private toggleSound(event: MouseEvent): void {
    // Programmatic clicks cannot opt a player into audio.
    if (!event.isTrusted || !this.rulesDialog.hidden || !this.summary.hidden) return;
    this.soundEnabled = !this.soundEnabled;
    if (this.soundEnabled) {
      try {
        this.audio ??= new AudioContext();
        void this.audio.resume().catch(() => this.disableSound());
      } catch { this.disableSound(); }
    } else this.silence();
    this.sound.setAttribute('aria-pressed', String(this.soundEnabled));
    this.text(this.sound, this.soundEnabled ? 'Sound on' : 'Sound off');
  }
  private disableSound(): void {
    this.soundEnabled = false; this.silence();
    this.sound.setAttribute('aria-pressed', 'false'); this.text(this.sound, 'Sound off');
  }
  private showRules(): void {
    if (!this.active || this.finished || !this.rulesDialog.hidden) return;
    this.returnFocus = document.activeElement as HTMLElement;
    this.resumeAfterRules = !this.paused;
    this.rulesDialog.hidden = false; this.setModal(true); this.rules.setAttribute('aria-expanded', 'true');
    this.silence(); this.clearRewards();
    if (this.resumeAfterRules) this.callbacks.onPause();
    this.rulesClose.focus();
  }
  private closeRules(resume = true): void {
    if (this.rulesDialog.hidden) return;
    this.rulesDialog.hidden = true;
    this.setModal(!this.summary.hidden);
    this.rules.setAttribute('aria-expanded', 'false');
    if (resume) {
      this.returnFocus?.focus();
      if (this.resumeAfterRules && this.active && !this.finished) this.callbacks.onResume();
    }
    this.resumeAfterRules = false;
  }
  private dialog(section: HTMLElement, title: string, titleId: string): void {
    section.className = 'arcade-dialog'; section.hidden = true;
    section.setAttribute('role', 'dialog'); section.setAttribute('aria-modal', 'true');
    section.setAttribute('aria-labelledby', titleId); section.append(this.element('h2', titleId, title));
  }
  private isolateKeyboard(event: KeyboardEvent): void {
    event.stopPropagation();
    const modal = !this.summary.hidden ? this.summary : !this.rulesDialog.hidden ? this.rulesDialog : null;
    if (!modal) return;
    if (event.key === 'Escape' && modal === this.rulesDialog) { event.preventDefault(); this.closeRules(); }
    if (event.key !== 'Tab') return;
    const first = modal === this.summary ? this.replay : this.rulesClose;
    const last = modal === this.summary ? this.exit : this.rulesClose;
    if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last) || !modal.contains(document.activeElement)) {
      event.preventDefault(); (event.shiftKey ? last : first).focus();
    }
  }
  finish(snapshot: ArcadeSnapshot, best: number, isNewBest: boolean): void {
    if (!this.active) return;
    this.update(snapshot, true); this.finished = true;
    this.closeRules(false); this.silence(); this.clearRewards();
    const values = { score: snapshot.score, combo: snapshot.bestCombo, words: snapshot.words, rares: snapshot.rareWords, best };
    for (const [key, value] of Object.entries(values)) this.text(this.summaryFields.get(key)!, format(value));
    this.text(this.summaryFields.get('message')!, isNewBest ? 'New local best' : 'Session complete');
    if (this.summary.hidden) {
      this.returnFocus = document.activeElement as HTMLElement;
      this.summary.hidden = false; this.setModal(true); this.replay.focus();
    }
  }
  reset(): void {
    this.closeRules(false); this.finished = false; this.paused = false;
    const hadSummary = !this.summary.hidden;
    this.summary.hidden = true; this.setModal(false); this.silence(); this.clearRewards(); this.text(this.event, '');
    if (hadSummary && this.root.contains(document.activeElement)) this.returnFocus?.focus();
    this.update({ score: 0, combo: 0, bestCombo: 0, heat: 0, feverRemainingMs: 0, fever: false, multiplier: 1, slots: [], words: 0, rareWords: 0, lastReward: '' }, false);
  }
  dispose(): void {
    this.setActive(false); this.root.remove();
    if (this.audio) void this.audio.close().catch(() => {});
    this.audio = null;
  }
  constructor(private readonly callbacks: Callbacks) {
    this.root.className = 'arcade-ui';
    this.root.hidden = true;
    this.hud.hidden = true;
    this.sound.type = 'button';
    this.sound.setAttribute('aria-pressed', 'false');
    this.hud.setAttribute('aria-label', 'Experimental arcade · local only');
    const heading = this.element('div', '', 'ARCADE / LOCAL'); heading.className = 'arcade-eyebrow';
    const metrics = this.element('div'); metrics.className = 'arcade-metrics';
    for (const [label, value] of [['Score', this.score], ['Combo', this.combo], ['Multiplier', this.multiplier]] as const) {
      const metric = this.element('div'); metric.append(this.element('span', '', label), value); metrics.append(metric);
    }
    this.heat.setAttribute('role', 'progressbar');
    this.heat.setAttribute('aria-label', 'Heat; clean words add 10');
    this.heat.setAttribute('aria-valuemin', '0'); this.heat.setAttribute('aria-valuemax', '100');
    this.heatFill.className = 'arcade-heat-fill'; this.heat.append(this.heatFill);
    this.slots.setAttribute('aria-label', 'Last clean word symbols'); this.slots.append(...this.slotNodes);
    this.event.setAttribute('aria-live', 'polite'); this.event.setAttribute('aria-atomic', 'true');
    const status = this.element('div'); status.className = 'arcade-status'; status.append(this.fever, this.rareHint);
    const toolbar = this.element('div'); toolbar.className = 'arcade-toolbar'; toolbar.append(this.pause, this.sound);
    this.hud.append(heading, metrics, status, this.heat, this.slots, toolbar, this.event);
    toolbar.append(this.rules);
    this.rules.setAttribute('aria-expanded', 'false'); this.rules.setAttribute('aria-controls', 'arcade-rules-dialog');
    this.dialog(this.rulesDialog, 'How arcade works', 'arcade-rules-title');
    const rules = this.element('ul');
    for (const rule of [
      'Complete a word for 10 base points. Each clean word adds +10 heat; fill 100 heat to start Fever.',
      'Rare words have a fixed 15% chance: clean completion adds 50 points and 20 extra heat. Each symbol, bolt, star or gem, has equal odds (1 in 3).',
      'Three actual clean-word symbols form a row: triple +100 points / +25 heat; pair +20 / +10; mixed +5 points. No simulated spins.',
      'Fever lasts 8 active seconds and multiplies word points by ×3, not flat bonuses. It cannot extend itself; pausing freezes it.',
      'Combo: 5 clean words gives ×2; 10 gives ×3. Errors break the combo and remove 15 heat, never earned points.',
      'Experimental, local-only score and best. No ranked leaderboard. Bonuses are points, not money.',
    ]) rules.append(this.element('li', '', rule));
    this.rulesDialog.append(rules, this.rulesClose);
    this.dialog(this.summary, 'Arcade complete', 'arcade-summary-title');
    const message = this.element('p', 'arcade-summary-message'); this.summaryFields.set('message', message); this.summary.append(message);
    const stats = this.element('dl'); stats.className = 'arcade-summary-stats';
    for (const [key, label] of [['score', 'Score'], ['combo', 'Best combo'], ['words', 'Words'], ['rares', 'Rare words'], ['best', 'Local best']]) {
      const value = this.element('dd', `arcade-summary-${key}`); this.summaryFields.set(key, value);
      stats.append(this.element('dt', '', label), value);
    }
    const actions = this.element('div'); actions.className = 'arcade-actions'; actions.append(this.replay, this.exit);
    this.summary.append(stats, this.element('p', '', 'Saved on this device only · no ranked submission'), actions);
    for (const button of [this.pause, this.rules, this.rulesClose, this.replay, this.exit]) button.type = 'button';
    this.root.addEventListener('pointerdown', event => {
      const modal = !this.summary.hidden ? this.summary : !this.rulesDialog.hidden ? this.rulesDialog : null;
      if (modal && !modal.contains(event.target as Node)) {
        event.preventDefault(); (modal === this.summary ? this.replay : this.rulesClose).focus();
      }
    }, true);
    this.root.addEventListener('keydown', event => this.isolateKeyboard(event));
    this.root.addEventListener('keyup', event => event.stopPropagation());
    this.root.addEventListener('keypress', event => event.stopPropagation());
    for (const name of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) this.root.addEventListener(name, event => event.stopPropagation());
    this.sound.addEventListener('click', event => this.toggleSound(event));
    this.pause.addEventListener('click', () => { if (!this.finished && this.rulesDialog.hidden && this.summary.hidden) { this.silence(); this.clearRewards(); this.paused ? this.callbacks.onResume() : this.callbacks.onPause(); } });
    this.rules.addEventListener('click', () => this.showRules());
    this.rulesClose.addEventListener('click', () => this.closeRules());
    this.replay.addEventListener('click', () => this.callbacks.onReplay());
    this.exit.addEventListener('click', () => this.callbacks.onExit());
    this.root.append(this.hud, this.rewards, this.rulesDialog, this.summary);
    document.body.append(this.root);
  }
  private element<K extends keyof HTMLElementTagNameMap>(tag: K, id = '', text = ''): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    if (id) element.id = id;
    if (text) element.textContent = text;
    return element;
  }
  setActive(active: boolean): void {
    this.active = active;
    this.root.hidden = !active;
    this.hud.hidden = !active;
    if (active) document.body.dataset.arcade = 'true';
    else {
      delete document.body.dataset.arcade;
      this.closeRules(false); this.summary.hidden = true; this.setModal(false);
      this.silence(); this.clearRewards();
    }
  }
}
