import * as THREE from 'three';
import type { MachineCounters, MachineFeedback } from '../public/pusher-machine.js';

export type ThemeKind = 'css' | 'video' | 'three';

export type BaseThemeDefinition = {
  id: string;
  label: string;
  kind: ThemeKind;
};

export type CssThemeDefinition = BaseThemeDefinition & {
  kind: 'css';
};

export type VideoThemeDefinition = BaseThemeDefinition & {
  kind: 'video';
  youtubeId: string;
  maxStart: number;
};

export type ShaderUniformValue = {
  value: number | THREE.Vector2 | THREE.Color | THREE.Texture | null;
};

export type ThemeUniforms = {
  uTime: { value: number };
  uResolution: { value: THREE.Vector2 };
  uAccentA: { value: THREE.Color };
  uAccentB: { value: THREE.Color };
  uOpacity: { value: number };
} & Record<string, ShaderUniformValue>;

export type ThreeThemeResizeInfo = {
  width: number;
  height: number;
  visibleWidth: number;
  visibleHeight: number;
  centerX: number;
  centerY: number;
  pixelRatio: number;
};

export type ThreeThemeUpdateInfo = {
  timestamp: number;
  deltaTime: number;
  activeWord?: string;
  activeWordSourceIndex?: number;
  language?: string;
  frequencyLimit?: number;
};

export type ThreeThemeReadyInfo = Pick<ThreeThemeUpdateInfo, 'language' | 'frequencyLimit'>;

export type ThreeThemeColorInfo = {
  accent: string;
  accent2: string;
};

export type ThreeThemeRuntime = {
  wordEvent?: (tier: number, clean: boolean, chars: number) => boolean;
  dropCoin?: (free?: boolean) => boolean;
  triggerClaw?: () => boolean;
  triggerSpin?: () => boolean;
  triggerTilt?: () => boolean;
  triggerSkillStop?: () => boolean;
  feedback?: (event: MachineFeedback) => void;
  setCounters?: (state: MachineCounters) => void;
  resetEffects?: () => void;
  setVisible: (visible: boolean) => void;
  resize: (info: ThreeThemeResizeInfo) => void;
  update: (info: ThreeThemeUpdateInfo) => void;
  renderUnderlay?: (renderer: THREE.WebGLRenderer) => void;
  updateColors?: (info: ThreeThemeColorInfo) => void;
  dispose?: () => void;
  ready?: (info?: ThreeThemeReadyInfo) => Promise<void>;
};

export type ThreeThemeContext = {
  koi?: import('../public/koi-engine.js').KoiRun;
  onCoinsCollected?: (count: number) => void;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  logicalWidth: number;
  logicalHeight: number;
};

export type ShaderThreeThemeDefinition = BaseThemeDefinition & {
  kind: 'three';
  backgroundType?: 'shader';
  renderOrder: number;
  fragmentShader: string;
  opacity?: number;
  createUniforms?: () => Record<string, ShaderUniformValue>;
};

export type CustomThreeThemeDefinition = BaseThemeDefinition & {
  kind: 'three';
  backgroundType: 'custom';
  renderOrder: number;
  createBackground: (context: ThreeThemeContext) => ThreeThemeRuntime;
};

export type ThreeThemeDefinition = ShaderThreeThemeDefinition | CustomThreeThemeDefinition;

export type ThemeDefinition = CssThemeDefinition | VideoThemeDefinition | ThreeThemeDefinition;

export type VideoThemeEmbed = {
  id: string;
  maxStart: number;
};
