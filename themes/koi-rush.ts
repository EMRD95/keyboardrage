import type { CustomThreeThemeDefinition, ThreeThemeRuntime, ThreeThemeResizeInfo } from './types.js';

// Reuse the game's camera, depth buffer, input and single RAF. Avoid fetching
// art, shaders or creating a second WebGL context for inactive cabinets.
export const koiRushTheme: CustomThreeThemeDefinition = {
  id: 'koi-rush', label: 'Koi Rush · Coin Pusher', kind: 'three', backgroundType: 'custom', renderOrder: -95,
  createBackground(context) {
    let visible = false, disposed = false;
    let size: ThreeThemeResizeInfo;
    let view: ThreeThemeRuntime | undefined;
    let loading: Promise<void> | undefined;
    return {
      ready() {
        return loading ??= import('/koi-machine.js' as string).then(async mod => {
          if (disposed) return;
          const assets = await mod.loadArt();
          if (disposed) return;
          const machine=await mod.createKoiMachine(context,assets);
          if(disposed){machine.dispose();return;}
          view=machine;
          view!.setVisible(visible);
          if (size) view!.resize(size);
        });
      },
      setVisible(value) { visible = value; view?.setVisible(value); },
      resize(info) { size=info; view?.resize(info); },
      update(info) { if (visible && !document.hidden && info.deltaTime>0) view?.update(info); },
      renderUnderlay(renderer) { if (visible) view?.renderUnderlay?.(renderer); },
      resetEffects() { view?.resetEffects?.(); },
      dispose() { disposed=true; view?.dispose?.(); view=undefined; }
    };
  }
};
