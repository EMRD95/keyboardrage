import type { CustomThreeThemeDefinition, ThreeThemeContext, ThreeThemeRuntime } from './types.js';
import type { MachineCounters, MachineFeedback } from '../public/pusher-machine.js';

type Machine = {
  wordEvent?(tier: number, clean: boolean, chars: number): boolean;
  ready?(): Promise<void>;
  triggerClaw?(): boolean;
  triggerSpin?(): boolean;
  triggerTilt?(): boolean;
  triggerSkillStop?(): boolean;
  resize(): void;
  update(seconds: number): void;
  dropCoin(free?: boolean): boolean;
  feedback(event: MachineFeedback): void;
  setCounters(state: MachineCounters): void;
  resetEffects(): void;
  dispose(): void;
};
export type CoinPusherLoader = () => Promise<{
  PusherMachine: new (host: HTMLElement, onCollect: (count: number) => void) => Machine;
}>;
type Context = ThreeThemeContext & { onCoinsCollected?: (count: number) => void };
export type CoinPusherRuntime = ThreeThemeRuntime & {
  wordEvent(tier: number, clean: boolean, chars: number): boolean;
  ready(): Promise<void>;
  triggerClaw(): boolean;
  triggerSpin(): boolean;
  triggerTilt(): boolean;
  triggerSkillStop(): boolean;
  dropCoin(free?: boolean): boolean;
  feedback(event: MachineFeedback): void;
  setCounters(state: MachineCounters): void;
  resetEffects(): void;
};

/** The game's existing renderer/RAF/input remain owned by the game. */
export function createCoinPusherBackground(
  context: Context,
  loadMachine: CoinPusherLoader = () => import('/pusher-native-machine.js' as string)
): CoinPusherRuntime {
  const canvas = context.renderer.domElement;
  const host = canvas.ownerDocument.createElement('div');
  host.className = 'coin-pusher-background';
  host.hidden = true;
  if (!canvas.parentNode) throw new Error('Coin pusher requires the game canvas to be mounted');
  canvas.parentNode.insertBefore(host, canvas);
  let machine: Machine | undefined;
  let readiness: Promise<void> | undefined;
  let latestCounters: MachineCounters | undefined;
  let visible = false;
  let disposed = false;
  const released = new WeakSet<Machine>();
  const releaseMachine = (value?: Machine) => {
    if (!value || released.has(value)) return;
    released.add(value); value.dispose();
  };
  return {
    ready() {
      if (disposed) return readiness ?? Promise.resolve();
      return readiness ??= loadMachine().then(async ({ PusherMachine }) => {
        if (disposed) return;
        const created = new PusherMachine(host, count => {
          if (visible && !disposed) context.onCoinsCollected?.(count);
        });
        // Track the loading instance so switching themes disposes it promptly.
        if (disposed) { releaseMachine(created); return; }
        machine = created;
        if (latestCounters) created.setCounters(latestCounters);
        try { await created.ready?.(); }
        catch (error) { if (disposed) { releaseMachine(created); if (machine === created) machine = undefined; } throw error; }
        if (disposed) { releaseMachine(created); if (machine === created) machine = undefined; }
      });
    },
    setVisible(value) {
      if (disposed) return;
      visible = value; host.hidden = !value;
      if (!value) machine?.resetEffects();
    },
    resize() { if (!disposed) machine?.resize(); },
    update({ deltaTime }) {
      if (disposed || !visible || host.ownerDocument.hidden) return;
      const seconds = Number.isFinite(deltaTime) ? Math.max(0, Math.min(50, deltaTime)) / 1000 : 0;
      machine?.update(seconds);
    },
    wordEvent(tier, clean, chars) { return !disposed && visible && !!machine?.wordEvent?.(tier, clean, chars); },
    dropCoin(free = false) { return !disposed && visible && !!machine?.dropCoin(free); },
    triggerClaw() { return !disposed && visible && !!machine?.triggerClaw?.(); },
    triggerSpin() { return !disposed && visible && !!machine?.triggerSpin?.(); },
    triggerTilt() { return !disposed && visible && !!machine?.triggerTilt?.(); },
    triggerSkillStop() { return !disposed && visible && !!machine?.triggerSkillStop?.(); },
    feedback(event) { if (!disposed && visible) machine?.feedback(event); },
    setCounters(state) { if (!disposed) { latestCounters = { ...state }; machine?.setCounters(latestCounters); } },
    resetEffects() { if (!disposed) machine?.resetEffects(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      visible = false;
      host.hidden = true;
      try { releaseMachine(machine); }
      finally { machine = undefined; host.remove(); }
    }
  };
}

export const coinPusherTheme: CustomThreeThemeDefinition = {
  id: 'coin-pusher',
  label: 'Coin Pusher · PhysX (C/WASM)',
  kind: 'three',
  backgroundType: 'custom',
  renderOrder: -95,
  createBackground: createCoinPusherBackground
};
