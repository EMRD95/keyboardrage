import type { CustomThreeThemeDefinition } from './types.js';
import { createCoinPusherBackground } from './coin-pusher.js';

export const coinPusherDeluxeTheme: CustomThreeThemeDefinition = {
  id: 'coin-pusher-deluxe',
  label: 'Coin Pusher II',
  kind: 'three',
  backgroundType: 'custom',
  renderOrder: -95,
  createBackground: context => createCoinPusherBackground(context, () => import('/pusher-deluxe-machine.js' as string))
};
