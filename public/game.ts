import * as THREE from 'three';
import { KoiRun, KoiWords, crossingMs, wordPose, paintWord, streamStep } from './koi-engine.js';
import { JACKPOT_WORD_WEIGHTS } from './jackpot.js';
import { ArcadeEngine } from './arcade-engine.js';
import { PusherEngine, DELUXE_PUSHER_POLICY, type Tier } from './pusher-engine.js';
import { PusherWordEffects } from './pusher-word-effects.js';
import type { ArcadeWord } from './arcade-engine.js';
import { ArcadeUI } from './arcade-ui.js';
import { arcadeWordX } from './arcade-layout.js';
import { FRACTAL_VERTEX_SHADER } from './themes/shader-core.js';
import { THEME_OPTIONS, THREE_BACKGROUND_THEMES, VIDEO_THEMES, isThreeBackgroundTheme, THREE_THEME_BY_ID } from './themes/registry.js';
import { shouldIgnoreDeadAccentKey, typedKeyPrefixLength } from './typing-input.js';
import { effectiveAverageWordLength, textDirectionForLanguage, needsShapedRendering } from './language-support.js';
import type { ShaderThreeThemeDefinition, ThemeUniforms, ThreeThemeRuntime } from './themes/types.js';

interface Word {
  text: string;
  originalText: string;
  baseText: string;
  sourceIndex?: number;
  x: number;
  y: number;
  speed: number;
  originalSpeed: number;
  color: string;
  currentIndex: number;
  isTypoMade?: boolean;
  sprite?: THREE.Sprite;
  texture?: THREE.CanvasTexture;
  material?: THREE.SpriteMaterial;
  width?: number;
  height?: number;
  _canvas?: HTMLCanvasElement;
  _ctx?: CanvasRenderingContext2D;
  arcade?: ArcadeWord;
  pusherTier?: Tier;
}

type GameMode = 'rage' | 'precision' | 'fast' | 'arcade';

type WordListEntry = {
  text: string;
  baseText: string;
  sourceIndex: number;
};

type ActiveGameSession = {
  sessionId: string;
  finishToken: string;
  expiresAt?: string;
};

type TypingTelemetry = {
  gameStartedAt: number;
  gameEndedAt?: number;
  keyEvents: Array<{
    t: number;
    key: string;
    code: string;
    correct: boolean;
    isTrusted: boolean;
    repeat: boolean;
    wordIndex?: number;
    charIndex?: number;
  }>;
  completedWords: Array<{
    word: string;
    sourceIndex?: number;
    length: number;
    startedAt: number;
    completedAt: number;
    keystrokes: number;
    typos: number;
  }>;
  focusEvents: Array<{ t: number; type: 'focus' | 'blur' }>;
  clientMeta: Record<string, string>;
};

const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;

// ── WPM → fall speed derivation ──────────────────────────────────
// Standard international definition: 1 WPM = 5 correct keystrokes
// per minute (the space between words counts as one of the 5).  In
// KeyboardRage the word completes on its last character — no trailing
// space required — so each game-word of L characters costs exactly
// L keystrokes.
//
// Words are stacked 80 px apart.  After typing word N in msPerWord ms,
// word N+1 has fallen S × msPerWord px.  For the game to require
// exactly WPM typing speed, word N+1 must occupy the same position
// word N had when it was active — no harder, no easier:
//
//   S × msPerWord = 80          ⇔    S = 80 / msPerWord
//
// keystrokesPerWord = averageCharLength + 1: the +1 accounts for the
// trailing space that applyGrammar() always appends (line 618), even
// when grammar mode is off.  The player must type that space to
// complete the word — it's a real keystroke, not a difficulty margin.
//
// If the player types at WPM:    words stay at y=0 indefinitely.
// If the player types slower:    words creep downward → game over.
// If the player types faster:    words creep upward → margin earned.
//
// Framerate-independent: animate() uses performance.now() deltaTime
// (ms), so word.y += speed × deltaTime is correct at any fps.
const CHARS_PER_STANDARD_WORD = 5;   // international WPM definition
const MS_PER_MINUTE = 60000;
const WORD_SPACING = 80;             // px between consecutive words

const WORD_FONT_SIZE = 48;
const WORD_FONT = `700 ${WORD_FONT_SIZE}px 'Roboto', 'Inter', system-ui, -apple-system, sans-serif`;
const WORD_FILL = '#f8f8f2';
const WORD_MUTED = '#777777';
const WORD_DANGER = '#FF0000';
const DEFAULT_THEME = 'milky-way';
const DEFAULT_LANGUAGE = 'english';
const DEFAULT_FREQUENCY_LIMIT = 200;
const CUSTOM_YOUTUBE_THEME_ID = 'custom-youtube';

/** Extract a YouTube video ID from any common URL format.
 *  Supported: watch?v=, youtu.be/, embed/, shorts/, or bare ID.
 *  Returns null if the input doesn't look like a valid YouTube ID. */
function extractYouTubeId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  // Bare 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    // youtu.be/VIDEO_ID
    if (url.hostname.endsWith('youtu.be')) {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    // youtube.com/watch?v=VIDEO_ID
    if (url.hostname.includes('youtube.com')) {
      const id = url.searchParams.get('v');
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
      // youtube.com/embed/VIDEO_ID or youtube.com/shorts/VIDEO_ID
      const parts = url.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts') && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch { /* not a valid URL, try bare ID below */ }
  return null;
}

class Game {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private ambientParticles: THREE.Points | null = null;
  private ambientParticleMaterial: THREE.PointsMaterial | null = null;
  private threeThemeInstances = new Map<string, ThreeThemeRuntime>();
  private measureCanvas: HTMLCanvasElement;
  private measureContext: CanvasRenderingContext2D;
  private words: Word[];
  private wordList: WordListEntry[];
  private score: number;
  private WPM: number;
  private language: string;
  private originalWPM: number;
  private playerName: string;
  private pause: boolean;
  private isGameOver = false;
  private timeElapsed: number;
  private keystrokes: number;
  private startTime: number;
  private allWords: WordListEntry[];
  private readonly batchSize = 10;
  private wordIndex = 0;
  private averageCharLength: number;
  private lastTimestamp: number;
  private animationFrame: number | null = null;
  private initialized = false;
  private _boundAnimate: (ts: number) => void; // pre-bound rAF callback — avoids per-frame .bind() allocation
  private mode: GameMode = new URLSearchParams(window.location.search).get('arcade') === '1'
    ? 'arcade' : (['rage', 'precision', 'fast'].includes(localStorage.getItem('mode') || '')
      ? localStorage.getItem('mode') as GameMode : 'rage');
  private readonly arcade = new ArcadeEngine();
  private readonly koi = new KoiRun();
  private modeBeforeKoi?: GameMode;
  private koiWords!: KoiWords;
  private readonly pusher = new PusherEngine(Math.random, (() => { try { return JSON.parse(localStorage.getItem('kr_pusher_v1') || 'null'); } catch { return null; } })());
  private readonly pusherDeluxe = new PusherEngine(Math.random, (() => { try { return JSON.parse(localStorage.getItem('kr_pusher_deluxe_v1') || 'null'); } catch { return null; } })(), Date.now(), DELUXE_PUSHER_POLICY);
  private pusherWordEvents: { tier: number; clean: boolean; chars: number }[] = [];
  private pusherProfiles = new Map<string, { paid: number; free: number; claw: number; spin: number; tilt: boolean; clutch: boolean; events: { tier: number; clean: boolean; chars: number }[] }>();
  private pusherWords: string[] = [];
  private pusherFree = 0;
  private pusherPaid = 0;
  private pusherTiltPending = false;
  private pusherSkillStopPending = false;
  // Session-local credits, like the physical board. Never persist accepted
  // native work: replaying it on reload could duplicate physical payouts.
  private pusherClaw = 0;
  private pusherSpin = 0;
  private pusherDropClock = 0;
  private pusherBurstClock = 0;
  private pusherWordPulse = 0;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private pusherEffects: PusherWordEffects;
  private pusherDailyCheck = 0;
  private pusherHud = '';

  private arcadeUI: ArcadeUI;
  private settingsButton: HTMLElement;
  private settingsMenu: HTMLElement;
  private typos: number;
  private applyGrammarSetting: boolean = localStorage.getItem('applyGrammar') === 'true';
  private grammarCheckbox: HTMLInputElement;
  private addNumbersSetting: boolean = localStorage.getItem('addNumbers') === 'true';
  private addNumbersCheckbox: HTMLInputElement;
  private requireDiacriticsSetting: boolean = localStorage.getItem('requireDiacritics') !== 'false';
  private requireDiacriticsCheckbox: HTMLInputElement;
  private pendingDeadAccentKey: string | null = null;
  private semanticActive = false;
  private semanticAllWords: WordListEntry[] = [];
  private semanticRawWords: string[] = [];
  // HUD dirty-check: skip DOM writes when value unchanged
  private _hudScore = -1;
  private _hudWpm = -1;
  private _hudTheme = '';
  private _hudMode = '';
  private semanticSearchInput!: HTMLInputElement;
  private semanticDropdown!: HTMLElement;
  private semanticActiveDiv!: HTMLElement;
  private semanticDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private isLegacyPusher(): boolean {
    const pq = new URLSearchParams(window.location.search).get('pusher');
    return pq === '3' || pq === '4';
  }
  private theme: string = (() => {
    const pusherQuery = new URLSearchParams(window.location.search).get('pusher');
    if (pusherQuery === '5' || pusherQuery === '4' || pusherQuery === '3') return 'koi-rush';
    if (pusherQuery === '2') return 'coin-pusher-deluxe';
    if (pusherQuery === '1') return 'coin-pusher';
    const savedTheme = localStorage.getItem('theme');
    return savedTheme && (THEME_OPTIONS.some(t => t.id === savedTheme) || savedTheme === 'custom-youtube') ? savedTheme : 'koi-rush';
  })();
  private frequencyLimit: number = (() => {
    const savedLimit = localStorage.getItem('frequencyLimit');
    if (!savedLimit || savedLimit === '1000') return DEFAULT_FREQUENCY_LIMIT;
    return Number(savedLimit) || DEFAULT_FREQUENCY_LIMIT;
  })();
  private themeSelector: HTMLSelectElement;
  private themeLoader: HTMLElement | null = null;
  private themeLoaderText: HTMLElement | null = null;
  private themeLoadSequence = 0;
  private failedThemeInstance: ThreeThemeRuntime | null = null;
  private startSequence = 0;
  private telemetry: TypingTelemetry = this.createTelemetry();
  private activeWordStartedAt = 0;
  private activeWordKeystrokes = 0;
  private activeWordTypos = 0;
  private activeGameSession: ActiveGameSession | null = null;

  private constructor(container: HTMLElement, playerName: string, WPM: number = 60, language: string = DEFAULT_LANGUAGE) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.pusherEffects = new PusherWordEffects(this.scene);
    this.camera = new THREE.OrthographicCamera(0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0, -1000, 1000);
    this.camera.position.z = 10;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.className = 'three-canvas';
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.container.appendChild(this.renderer.domElement);

    this.measureCanvas = document.createElement('canvas');
    const measureContext = this.measureCanvas.getContext('2d');
    if (!measureContext) {
      throw new Error('Could not initialize text measurement context.');
    }
    this.measureContext = measureContext;
    this.measureContext.font = WORD_FONT;

    this.WPM = localStorage.getItem('WPM') ? parseInt(localStorage.getItem('WPM')!, 10) : WPM;
    this.words = [];
    this.wordList = [];
    this.score = 0;
    this.language = this.theme === 'coin-pusher' ? 'english' : this.theme === 'coin-pusher-deluxe' ? (localStorage.getItem('kr_pusher_deluxe_language') === 'french' ? 'french' : 'english') : this.theme === 'koi-rush' ? (localStorage.getItem('kr_koi_language') || 'english') : (localStorage.getItem('language') || language);
    this.originalWPM = this.WPM;
    this.playerName = localStorage.getItem('playerName') || playerName;
    this.pause = false;
    this.timeElapsed = 0;
    this.keystrokes = 0;
    this.startTime = Date.now();
    this.allWords = [];
    this.averageCharLength = 5;
    this.lastTimestamp = performance.now();
    this.settingsButton = document.getElementById('settings-button')!;
    this.settingsMenu = document.getElementById('settings-menu')!;
    this.arcadeUI = new ArcadeUI({
      onReplay: () => {
        this.settingsMenu.style.display = 'none';
        this.restart(this.WPM);
        this.resumeGame();
        this.container.focus({ preventScroll: true });
      },
      onExit: () => {
        const url = new URL(window.location.href);
        url.searchParams.delete('arcade');
        window.location.assign(url.pathname + url.search + url.hash);
      },
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeIfSettingsClosed(),
    });
    this.arcadeUI.setActive(this.mode === 'arcade' && this.theme !== 'koi-rush' && (this.theme !== 'coin-pusher' && this.theme !== 'coin-pusher-deluxe'));
    document.addEventListener('visibilitychange', () => {
      if ((this.mode === 'arcade' || this.theme === 'koi-rush' || (this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')) && document.hidden) this.pauseGame();
    });
    this.settingsButton.addEventListener('click', this.toggleSettingsMenu.bind(this));
    document.addEventListener('click', this.closeSettingsMenuIfClickedOutside.bind(this));
    this.typos = 0;
    this.grammarCheckbox = document.getElementById('grammar') as HTMLInputElement;
    this.grammarCheckbox.checked = this.applyGrammarSetting;
    this.grammarCheckbox.addEventListener('change', this.toggleApplyGrammar.bind(this));
    this.addNumbersCheckbox = document.getElementById('addNumbers') as HTMLInputElement;
    this.addNumbersCheckbox.checked = this.addNumbersSetting;
    this.addNumbersCheckbox.addEventListener('change', this.toggleAddNumbers.bind(this));
    this.requireDiacriticsCheckbox = document.getElementById('diacritics') as HTMLInputElement;
    this.requireDiacriticsCheckbox.checked = this.requireDiacriticsSetting;
    this.requireDiacriticsCheckbox.addEventListener('change', this.toggleRequireDiacritics.bind(this));
    this.themeSelector = document.getElementById('theme') as HTMLSelectElement;
    this.themeLoader = document.getElementById('theme-loader');
    this.themeLoaderText = document.getElementById('theme-loader-text');
    document.getElementById('theme-retry')?.addEventListener('click', () => this.retryTheme());
    this.setupPusherControls();
    this.populateThemeSelector();
    this.themeSelector.value = this.theme;
    if (!this.themeSelector.value) {
      this.themeSelector.value = DEFAULT_THEME;
      this.theme = DEFAULT_THEME;
    }
    this.themeSelector.addEventListener('change', this.changeTheme.bind(this));

    this.createThemeBackgrounds();
    this.resizeRenderer();
    // Warm up WebGL so the first animation frame isn't a stutter
    this.renderer.render(this.scene, this.camera);
    window.addEventListener('resize', this.resizeRenderer.bind(this));
    this.createAmbientParticles();
    this.changeTheme();
    this.updateHud();
    this.initSemanticSearch();
    this._boundAnimate = this.animate.bind(this);
    this.initialized=true;
  }

  static async create(container: HTMLElement, playerName: string = 'Player', WPM: number = 60, language: string = DEFAULT_LANGUAGE) {
    await document.fonts.load('700 48px Roboto');
    const game = new Game(container, playerName, WPM, language);
    await game.fetchWords();
    return game;
  }

  getLanguage() {
    return this.language;
  }

  getWPM() {
    return this.WPM;
  }

  getMode() {
    return this.mode;
  }

  getFrequencyLimit() {
    return this.frequencyLimit;
  }

  getTheme() {
    return this.theme;
  }

  private resizeRenderer() {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || LOGICAL_WIDTH));
    const height = Math.max(240, Math.floor(rect.height || LOGICAL_HEIGHT));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);

    // Keep the original 800x600 gameplay plane and WPM fall calibration, but
    // adapt the orthographic camera to the browser viewport so the Three.js
    // sprites are not visually stretched when the stage becomes full-screen.
    const baseAspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;
    const viewportAspect = width / height;
    if (viewportAspect >= baseAspect) {
      const visibleWidth = LOGICAL_HEIGHT * viewportAspect;
      const horizontalBleed = (visibleWidth - LOGICAL_WIDTH) / 2;
      this.camera.left = -horizontalBleed;
      this.camera.right = LOGICAL_WIDTH + horizontalBleed;
      this.camera.top = LOGICAL_HEIGHT;
      this.camera.bottom = 0;
    } else {
      const visibleHeight = LOGICAL_WIDTH / viewportAspect;
      const verticalBleed = (visibleHeight - LOGICAL_HEIGHT) / 2;
      this.camera.left = 0;
      this.camera.right = LOGICAL_WIDTH;
      this.camera.top = LOGICAL_HEIGHT + verticalBleed;
      this.camera.bottom = -verticalBleed;
    }
    this.camera.updateProjectionMatrix();
    this.updateFractalBackgroundBounds(width, height);
  }

  private populateThemeSelector() {
    const options = THEME_OPTIONS.map((theme) => {
      const option = document.createElement('option');
      option.value = theme.id;
      option.textContent = theme.id === 'koi-rush'
        ? (new URLSearchParams(location.search).get('pusher') === '4' ? 'Lantern Festival · Coin Pusher' : this.isLegacyPusher() ? theme.label : 'KeyboardRage Jackpot')
        : theme.label;
      return option;
    });
    // Add Custom YouTube option to the native select so setSelected works
    const ytOption = document.createElement('option');
    ytOption.value = 'custom-youtube';
    ytOption.textContent = 'Custom YouTube';
    options.push(ytOption);
    this.themeSelector.replaceChildren(...options);
  }

  private createThemeBackgrounds() {
    // Only create the active theme's background — others are built lazily
    // when first selected, so unused 3D themes don't pay any startup cost.
    this.ensureThemeInstance(this.theme);
  }

  private ensureThemeInstance(themeId: string) {
    if (this.threeThemeInstances.has(themeId)) return;
    const definition = THREE_THEME_BY_ID[themeId];
    if (!definition) return;
    const instance = definition.backgroundType === 'custom'
      ? definition.createBackground({
          scene: this.scene,
          renderer: this.renderer,
          logicalWidth: LOGICAL_WIDTH,
          koi: this.koi,
          logicalHeight: LOGICAL_HEIGHT,
          onCoinsCollected: count => { if(this.theme === themeId && (themeId === 'coin-pusher' || themeId === 'coin-pusher-deluxe')){(themeId === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).collectCoins(count);this.persistPusher();this.updateHud();} }
        })
      : this.createShaderThemeBackground(definition);
    this.threeThemeInstances.set(themeId, instance);
    // Size the new instance immediately so it renders on first frame
    this.resizeThemeInstance(instance);
  }

  private resizeThemeInstance(instance: ThreeThemeRuntime) {
    const width = Math.floor(this.renderer.domElement.clientWidth || LOGICAL_WIDTH);
    const height = Math.floor(this.renderer.domElement.clientHeight || LOGICAL_HEIGHT);
    const visibleWidth = this.camera.right - this.camera.left;
    const visibleHeight = this.camera.top - this.camera.bottom;
    const centerX = this.camera.left + visibleWidth / 2;
    const centerY = this.camera.bottom + visibleHeight / 2;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    instance.resize({ width, height, visibleWidth, visibleHeight, centerX, centerY, pixelRatio });
  }

  private createShaderThemeBackground(theme: ShaderThreeThemeDefinition): ThreeThemeRuntime {
    const uniforms: ThemeUniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(LOGICAL_WIDTH, LOGICAL_HEIGHT) },
      uAccentA: { value: new THREE.Color('#00f5ff') },
      uAccentB: { value: new THREE.Color('#ff4fd8') },
      uOpacity: { value: theme.opacity ?? 0.95 },
      ...(theme.createUniforms ? theme.createUniforms() : {})
    };

    const geometry = new THREE.PlaneGeometry(1, 1, 1, 1);
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: FRACTAL_VERTEX_SHADER,
      fragmentShader: theme.fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.renderOrder = theme.renderOrder;
    mesh.position.z = -500;
    this.scene.add(mesh);

    return {
      setVisible: (visible: boolean) => {
        mesh.visible = visible;
      },
      resize: ({ width, height, visibleWidth, visibleHeight, centerX, centerY }) => {
        mesh.position.set(centerX, centerY, -500);
        mesh.scale.set(visibleWidth, visibleHeight, 1);
        uniforms.uResolution.value.set(width, height);
      },
      update: ({ timestamp }) => {
        uniforms.uTime.value = timestamp * 0.001;
      },
      updateColors: ({ accent, accent2 }) => {
        uniforms.uAccentA.value.set(accent);
        uniforms.uAccentB.value.set(accent2);
      },
      dispose: () => {
        this.scene.remove(mesh);
        geometry.dispose();
        material.dispose();
      }
    };
  }

  private updateFractalBackgroundBounds(width: number, height: number) {
    const visibleWidth = this.camera.right - this.camera.left;
    const visibleHeight = this.camera.top - this.camera.bottom;
    const centerX = this.camera.left + visibleWidth / 2;
    const centerY = this.camera.bottom + visibleHeight / 2;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    for (const instance of this.threeThemeInstances.values()) {
      instance.resize({ width, height, visibleWidth, visibleHeight, centerX, centerY, pixelRatio });
    }
  }

  private isThreeFractalTheme() {
    return isThreeBackgroundTheme(this.theme);
  }

  /** Returns a promise that resolves when the active theme's data is loaded.
   *  Non-async themes resolve immediately. */
  private themeReady(): Promise<void> {
    const instance = this.threeThemeInstances.get(this.theme);
    if (instance?.ready) {
      return instance.ready({
        language: this.language,
        frequencyLimit: this.frequencyLimit,
      });
    }
    return Promise.resolve();
  }

  private showThemeLoader(message?: string) {
    if (!this.themeLoader) return;
    if (this.themeLoaderText) {
      this.themeLoaderText.textContent = message || 'Loading theme…';
    }
    this.themeLoader.classList.add('is-visible');
    this.themeLoader.setAttribute('aria-hidden', 'false');
  }

  private hideThemeLoader() {
    if (!this.themeLoader) return;
    this.themeLoader.classList.remove('is-visible');
    this.themeLoader.setAttribute('aria-hidden', 'true');
  }

  private async waitForThemeBeforeWords(sequence: number, message?: string) {
    const theme = this.theme;
    const loadSequence = this.themeLoadSequence;
    const instance = this.threeThemeInstances.get(this.theme);
    if (!instance?.ready) {
      this.hideThemeLoader();
      return;
    }
    this.showThemeLoader(message);
    try {
      await this.themeReady();
    } catch {
      if (sequence === this.startSequence && loadSequence === this.themeLoadSequence && this.theme === theme && this.threeThemeInstances.get(theme) === instance) {
        this.reportThemeLoadError(instance);
      }
    } finally {
      if (sequence === this.startSequence && loadSequence === this.themeLoadSequence && this.theme === theme && this.threeThemeInstances.get(theme) === instance) {
        this.hideThemeLoader();
      }
    }
  }

  private createTelemetry(): TypingTelemetry {
    return {
      gameStartedAt: Date.now(),
      keyEvents: [],
      completedWords: [],
      focusEvents: [],
      clientMeta: {
        userAgent: navigator.userAgent,
        platform: navigator.platform || '',
        language: navigator.language || '',
        screen: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      },
    };
  }

  private currentScoreMode() {
    return this.mode
      + (this.addNumbersSetting ? '+N' : '')
      + (this.applyGrammarSetting ? '+P' : '');
  }

  private getStoredAuthSession(): { user?: unknown; token?: string } | null {
    let sessionStr = localStorage.getItem('kr_session');
    if (!sessionStr) {
      sessionStr = sessionStorage.getItem('kr_session');
      if (sessionStr) {
        localStorage.setItem('kr_session', sessionStr);
        sessionStorage.removeItem('kr_session');
      }
    }
    if (!sessionStr) return null;
    try {
      return JSON.parse(sessionStr) as { user?: unknown; token?: string };
    } catch {
      return null;
    }
  }

  private hasStoredAuthSession(): boolean {
    const session = this.getStoredAuthSession();
    return Boolean(session?.user || (typeof session?.token === 'string' && session.token.length > 0));
  }

  private getLegacyAuthToken(): string | null {
    const session = this.getStoredAuthSession();
    return typeof session?.token === 'string' && session.token.length > 0 ? session.token : null;
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const legacyToken = this.getLegacyAuthToken();
    if (legacyToken) headers.Authorization = `Bearer ${legacyToken}`;
    return headers;
  }

  private async startGameSession() {
    this.activeGameSession = null;
    if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') || this.theme === 'koi-rush' || this.mode === 'arcade' || !this.hasStoredAuthSession()) return;
    const requestedMode = this.mode;
    const sequence = this.startSequence;

    try {
      const response = await fetch('/game/start', {
        method: 'POST',
        headers: this.authHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify({
          language: this.language,
          WPM: this.WPM,
          mode: this.currentScoreMode(),
          frequencyLimit: this.frequencyLimit,
          semanticActive: this.semanticActive,
          clientMeta: this.telemetry.clientMeta,
        }),
      });
      if (this.mode !== requestedMode || this.startSequence !== sequence) return;
      if (response.status === 401) {
        localStorage.removeItem('kr_session');
      }
      if (!response.ok) {
        console.warn('Leaderboard session unavailable:', response.status);
        return;
      }
      const data = await response.json() as ActiveGameSession;
      if (this.mode !== requestedMode || this.startSequence !== sequence) return;
      if (data.sessionId && data.finishToken) {
        this.activeGameSession = data;
      }
    } catch (error) {
      console.warn('Leaderboard session unavailable:', error);
    }
  }

  private async markGameplayStart() {
    this.startTime = Date.now();
    this.timeElapsed = 0;
    this.telemetry = this.createTelemetry();
    this.activeWordStartedAt = 0;
    this.activeWordKeystrokes = 0;
    this.activeWordTypos = 0;
    this.arcade.reset();
    this.arcadeUI.reset();
    this.arcadeUI.setActive(this.mode === 'arcade' && this.theme !== 'koi-rush' && (this.theme !== 'coin-pusher' && this.theme !== 'coin-pusher-deluxe'));
    this.score = 0;
    this.updateHud();
    await this.startGameSession();
  }

  private updateFractalThemeColors() {
    const styles = getComputedStyle(document.body);
    const accent = styles.getPropertyValue('--accent').trim() || '#00f5ff';
    const accent2 = styles.getPropertyValue('--accent-2').trim() || '#ff4fd8';

    for (const instance of this.threeThemeInstances.values()) {
      instance.updateColors?.({ accent, accent2 });
    }
  }

  private createAmbientParticles() {
    const particleCount = 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = Math.random() * LOGICAL_WIDTH;
      positions[i * 3 + 1] = Math.random() * LOGICAL_HEIGHT;
      positions[i * 3 + 2] = -120 - Math.random() * 160;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.ambientParticleMaterial = new THREE.PointsMaterial({
      color: this.currentAccentColor(),
      size: 2.4,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    this.ambientParticles = new THREE.Points(geometry, this.ambientParticleMaterial);
    this.scene.add(this.ambientParticles);
  }

  private currentAccentColor() {
    const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
    return accent || '#7df9ff';
  }

  private updateThemeVisuals() {
    if (this.ambientParticles) {
      // These ambient particles are the Default theme's star layer. Keep them
      // out of video/CSS/Three.js themes so they don't leak over custom visuals.
      this.ambientParticles.visible = this.theme === 'default';
    }
    if (this.ambientParticleMaterial) {
      this.ambientParticleMaterial.color.set(this.currentAccentColor());
    }
    this.updateFractalThemeColors();
  }

  private updateHud() {
    if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')) {
      const s = (this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).snapshot();
      const counters = { wallet: s.wallet, cleanProgress: s.cleanProgress, silverProgress: s.silverProgress, goldProgress: s.goldProgress, queuedDrops: this.pusherFree + this.pusherPaid, totalCollected: s.totalCollected };
      const key = JSON.stringify(counters);
      if (key !== this.pusherHud) { this.threeThemeInstances.get(this.theme)?.setCounters?.(counters); this.pusherHud = key; }
    } else this.pusherHud = '';

    const currentScoreElement = document.getElementById('current-score');
    if (currentScoreElement && this._hudScore !== this.score) {
      currentScoreElement.textContent = `${this.score}`;
      this._hudScore = this.score;
    }

    const hudWpm = document.getElementById('hud-wpm');
    if (hudWpm && this._hudWpm !== this.WPM) {
      hudWpm.textContent = this.formatWPM(this.WPM);
      this._hudWpm = this.WPM;
    }

    const themeLabel = document.getElementById('theme-label');
    if (themeLabel) {
      const themeText = this.selectedOptionText(this.themeSelector);
      if (this._hudTheme !== themeText) {
        themeLabel.textContent = themeText;
        this._hudTheme = themeText;
      }
    }

    const modeLabel = document.getElementById('mode-label');
    if (modeLabel) {
      const modeText = this.formatMode(this.mode);
      if (this._hudMode !== modeText) {
        modeLabel.textContent = modeText;
        this._hudMode = modeText;
      }
    }
  }

  private selectedOptionText(select: HTMLSelectElement) {
    return select.selectedOptions[0]?.textContent?.replace(' (YT)', '').trim() || select.value || 'Default';
  }

  private formatWPM(wpm: number) {
    if (wpm === 30) return '30⇢∞';
    if (wpm === 101) return '100⇢∞';
    if (wpm === 201) return '200⇢∞';
    return `${wpm}`;
  }

  private formatMode(mode: GameMode) {
    if (mode === 'arcade') return 'Arcade · Test (local)';
    return mode.charAt(0).toUpperCase() + mode.slice(1);
  }

  private resumeIfSettingsClosed() {
    if (this.settingsMenu.style.display === 'none') {
      this.resumeGame();
    }
  }

  closeSettingsMenuIfClickedOutside(event: MouseEvent) {
    const path = event.composedPath();
    const clickedDropdownMenu = path.some((element: EventTarget) => {
      return element instanceof HTMLElement && (
        element.classList.contains('kr-menu') ||
        element.classList.contains('kr-option') ||
        element.closest('.kr-menu') !== null
      );
    });

    if (clickedDropdownMenu) return;

    const inputFields = ['player-name', 'wpm', 'mode', 'language', 'frequency-limit', 'theme', 'grammar', 'addNumbers', 'diacritics'];
    if (this.settingsMenu.style.display !== 'none' && !path.includes(this.settingsMenu) && !path.includes(this.settingsButton)) {
      const clickedOnInputField = path.some((element: any) => element.id && inputFields.includes(element.id));
      if (!clickedOnInputField) {
        this.settingsMenu.style.display = 'none';
        this.resumeGame();
      }
    }
  }

  toggleSettingsMenu() {
    if (this.settingsMenu.style.display === 'none') {
      this.settingsMenu.style.display = 'flex';
      this.pauseGame();
    } else {
      this.settingsMenu.style.display = 'none';
      this.resumeGame();
    }
  }

  private clearThemeLoadError() {
    this.failedThemeInstance = null;
    const error = document.getElementById('theme-load-error');
    if (error) error.hidden = true;
    const text = document.getElementById('theme-load-error-text');
    if (text) text.textContent = '';
  }

  private reportThemeLoadError(instance: ThreeThemeRuntime) {
    this.failedThemeInstance = instance;
    const text = document.getElementById('theme-load-error-text');
    if (text) text.textContent = 'Unable to load this theme. Retry to load the machine; unaccepted rewards are retained for this open game.';
    const error = document.getElementById('theme-load-error');
    if (error) error.hidden = false;
  }

  private retryTheme() {
    const instance = this.failedThemeInstance;
    if (!instance || this.threeThemeInstances.get(this.theme) !== instance || this.themeSelector.value !== this.theme) return;
    this.themeLoadSequence++;
    instance.dispose?.();
    this.threeThemeInstances.delete(this.theme);
    this.pusherHud = '';
    this.changeTheme();
  }

  changeTheme() {
    const loadSequence = ++this.themeLoadSequence;
    this.clearThemeLoadError();
    const previousTheme=this.theme;
    this.theme = this.themeSelector.value || 'koi-rush';
    const switchingPusher = previousTheme !== this.theme && (previousTheme === 'koi-rush' || this.theme === 'koi-rush' || previousTheme === 'coin-pusher' || previousTheme === 'coin-pusher-deluxe' || this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe');
    if (previousTheme === 'koi-rush' && this.theme !== 'koi-rush') {
      this.mode = this.modeBeforeKoi ?? 'rage';
      this.modeBeforeKoi = undefined;
    }
    this.switchPusherProfile(previousTheme, this.theme);
    if((this.theme==='coin-pusher' || this.theme==='coin-pusher-deluxe')){this.language=this.theme === 'coin-pusher' ? 'english' : (localStorage.getItem('kr_pusher_deluxe_language') === 'french' ? 'french' : 'english');this.frequencyLimit=200;this.semanticActive=false;this.arcadeUI.setActive(false);}
    else if (this.theme === 'koi-rush') {
      this.modeBeforeKoi ??= this.mode;
      this.mode = 'precision';
      this.language = localStorage.getItem('kr_koi_language') || 'english';
      this.frequencyLimit = Number(localStorage.getItem('kr_koi_limit')) || 10000;
      this.semanticActive = false;
      this.arcadeUI.setActive(false);
    } else this.arcadeUI.setActive(this.mode==='arcade');
    if(switchingPusher && this.initialized){
      this.startSequence++;this.activeGameSession=null;
      if(this.theme!=='koi-rush' && this.theme!=='coin-pusher' && this.theme!=='coin-pusher-deluxe'){this.language=localStorage.getItem('language')||DEFAULT_LANGUAGE;this.frequencyLimit=Number(localStorage.getItem('frequencyLimit'))||DEFAULT_FREQUENCY_LIMIT;}
      this.restart(this.WPM);
    }

    localStorage.setItem('theme', this.theme);
    document.body.setAttribute('data-theme', this.theme);
    const machineControls = document.getElementById('pusher-machine-controls');
    if (machineControls) machineControls.hidden = (this.theme !== 'coin-pusher' && this.theme !== 'coin-pusher-deluxe');

    // Show YouTube URL input only when Custom YouTube is selected
    const ytContainer = document.getElementById('custom-yt-container');
    if (ytContainer) {
      ytContainer.style.display = this.theme === CUSTOM_YOUTUBE_THEME_ID ? '' : 'none';
    }

    const iframe = document.getElementById('myVideo') as HTMLIFrameElement;
    let videoTheme = VIDEO_THEMES[this.theme];
    const isFractalTheme = this.isThreeFractalTheme();

    // Custom YouTube: read user-provided video ID from localStorage,
    // fall back to highway video as default
    if (this.theme === CUSTOM_YOUTUBE_THEME_ID) {
      const customId = localStorage.getItem('customYoutubeId');
      if (customId) {
        videoTheme = { id: customId, maxStart: 3600 };
      } else {
        // Default: highway video (same as the Highway theme)
        videoTheme = { id: 'tTBJeT5F4r8', maxStart: 2536 };
      }
    }

    // Lazily build the theme if this is its first selection
    this.ensureThemeInstance(this.theme);

    for (const [themeId, instance] of this.threeThemeInstances) {
      instance.setVisible(this.theme === themeId);
    }
    const activeInstance = this.threeThemeInstances.get(this.theme);
    if (activeInstance && activeInstance.ready) {
      this.showThemeLoader();
      // Start loading theme data for the current game language immediately,
      // even while paused in settings. When the data arrives, hide the loader
      // if this theme is still active.
      Promise.resolve().then(() => activeInstance.ready!({
        language: this.language,
        frequencyLimit: this.frequencyLimit,
      })).then(() => {
        if (loadSequence === this.themeLoadSequence && this.threeThemeInstances.get(this.theme) === activeInstance) {
          this.hideThemeLoader();
        }
      }).catch(() => {
        if (loadSequence === this.themeLoadSequence && this.threeThemeInstances.get(this.theme) === activeInstance) {
          this.hideThemeLoader();
          this.reportThemeLoadError(activeInstance);
        }
      });
    } else {
      this.hideThemeLoader();
    }
    const activeThreeTheme = isFractalTheme ? this.theme : 'false';
    document.body.setAttribute('data-three-theme', activeThreeTheme);

    if (videoTheme && !isFractalTheme) {
      const randomTime = Math.floor(Math.random() * videoTheme.maxStart);
      iframe.src = `https://youtube.com/embed/${videoTheme.id}?start=${randomTime}&autoplay=1&mute=1&modestbranding=1&loop=1&controls=0&playlist=${videoTheme.id}`;
      document.body.setAttribute('data-video-theme', 'true');
    } else {
      iframe.removeAttribute('src');
      document.body.setAttribute('data-video-theme', 'false');
    }

    // Let CSS variables settle before sampling --accent for Three.js particles/shader.
    requestAnimationFrame(() => this.updateThemeVisuals());
    this.updateHud();
  }

  toggleAddNumbers() {
    this.addNumbersSetting = this.addNumbersCheckbox.checked;
    localStorage.setItem('addNumbers', this.addNumbersSetting.toString());
    this.restart(this.WPM);
  }

  toggleRequireDiacritics() {
    this.requireDiacriticsSetting = this.requireDiacriticsCheckbox.checked;
    localStorage.setItem('requireDiacritics', this.requireDiacriticsSetting.toString());
  }

  toggleApplyGrammar() {
    this.applyGrammarSetting = this.grammarCheckbox.checked;
    localStorage.setItem('applyGrammar', this.applyGrammarSetting.toString());
    this.restart(this.WPM);
  }

  addRandomNumbers(word: string): string {
    if (this.addNumbersSetting) {
      const shouldAddNumber = Math.random() < 0.2;
      if (shouldAddNumber) {
        const numbersToAdd = Math.floor(Math.random() * 4) + 1;
        let numberString = '';
        for (let i = 0; i < numbersToAdd; i++) {
          const randomNumber = Math.floor(Math.random() * 10);
          numberString += randomNumber.toString();
        }

        const shouldAddCurrencySymbol = Math.random() < 0.1;
        if (shouldAddCurrencySymbol) {
          if (this.language.startsWith('french')) {
            numberString += '€';
          } else {
            numberString = '$' + numberString;
          }
        }

        word += numberString + ' ';
      }
    }
    return word;
  }

  applyGrammar(word: string): string {
    if (this.applyGrammarSetting) {
      const shouldCapitalize = Math.random() < 0.2;
      const shouldAddPunctuation = Math.random() < 0.2;
      const shouldAddParentheses = Math.random() < 0.02;
      const shouldAddHyphen = Math.random() < 0.02;
      const shouldAddSquareBrackets = Math.random() < 0.015;
      const shouldAddEllipsis = Math.random() < 0.05;
      const shouldAddQuotes = Math.random() < 0.02;

      if (shouldCapitalize && !this.language.startsWith('code')) {
        if (this.language.startsWith('french')) {
          switch (word.charAt(0).toLowerCase()) {
            case 'é': word = 'E' + word.slice(1); break;
            case 'è': word = 'E' + word.slice(1); break;
            case 'ê': word = 'E' + word.slice(1); break;
            case 'ë': word = 'E' + word.slice(1); break;
            case 'à': word = 'A' + word.slice(1); break;
            case 'â': word = 'A' + word.slice(1); break;
            case 'ä': word = 'A' + word.slice(1); break;
            case 'î': word = 'I' + word.slice(1); break;
            case 'ï': word = 'I' + word.slice(1); break;
            case 'ô': word = 'O' + word.slice(1); break;
            case 'ö': word = 'O' + word.slice(1); break;
            case 'ù': word = 'U' + word.slice(1); break;
            case 'û': word = 'U' + word.slice(1); break;
            case 'ü': word = 'U' + word.slice(1); break;
            case 'ç': word = 'C' + word.slice(1); break;
            case 'œ': word = 'OE' + word.slice(1); break;
            case 'æ': word = 'AE' + word.slice(1); break;
            default: word = word.charAt(0).toUpperCase() + word.slice(1);
          }
        } else {
          word = word.charAt(0).toUpperCase() + word.slice(1);
        }
      } else if (shouldAddPunctuation) {
        let punctuation = ['.', '?', '!', ',', ';'];
        if (this.language.startsWith('french')) {
          punctuation = ['.', ' ?', ' !', ';', ' :'];
        } else if (this.language.startsWith('code_bash')) {
          punctuation = [';', ' &&', ' ||', ' >', ' <', ' |', ' >>', ' <<', '*', '$', './', '='];
        } else if (this.language.startsWith('code')) {
          punctuation = ['.', '?', '!', ',', ';', '(', ')', '[', ']', '"', '-', '...', ':', '=', '+', '-', '*', '/', '//', '%', '**', '+=', '-=', '*=', '/=', '//=', '%=', '**='];
        }
        word += punctuation[Math.floor(Math.random() * punctuation.length)];
      } else if (shouldAddEllipsis && !this.language.startsWith('code')) {
        word += '...';
      } else if (shouldAddParentheses) {
        word = '(' + word + ')';
      } else if (shouldAddSquareBrackets) {
        word = '[' + word + ']';
      } else if (shouldAddQuotes) {
        word = '"' + word + '"';
      } else if (shouldAddHyphen) {
        word = '-' + word;
      }
    }

    word += ' ';
    return word;
  }

  async fetchWords() {
    if(this.theme === 'coin-pusher')this.language='english';
    const requestedLanguage=this.language, requestedTheme=this.theme;
    const response = await fetch(`/words/${this.language}/words.json`);
    const data = (await response.json()) as {
      words: string[];
      charLength: number;
      charLengthByFrequency?: Record<string, number>;
      frequencyOptions?: number[];
    };
    if(this.language!==requestedLanguage || this.theme!==requestedTheme)return;
    if (this.theme === 'koi-rush') {
      this.koiWords = new KoiWords(data.words, this.frequencyLimit, !this.isLegacyPusher() ? JACKPOT_WORD_WEIGHTS : undefined);
      return;
    }
    if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe'))this.pusherWords=data.words.slice(0,10000);
    const limit = (this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') ? Math.min(200,data.words.length) : Math.max(1, Math.min(data.words.length, this.frequencyLimit || data.words.length));
    const selectedWords = data.words.slice(0, limit).map(word => word.trimEnd());
    this.allWords = this.shuffleArray(selectedWords.map((word, sourceIndex) => ({
      text: this.addRandomNumbers(this.applyGrammar(word)),
      baseText: word,
      sourceIndex
    })));

    const freqKey = String(this.frequencyLimit || data.words.length);
    this.averageCharLength = effectiveAverageWordLength(
      this.language,
      selectedWords,
      data.charLengthByFrequency?.[freqKey] ?? data.charLength,
    );
    if (this.applyGrammarSetting) {
      this.averageCharLength += 1;
    }
    if (this.addNumbersSetting) {
      this.averageCharLength += 2;
    }

    this.nextBatch();
  }

  nextBatch() {
    if (this.theme === 'koi-rush' && !this.semanticActive) {
      this.wordList = Array.from({length: this.batchSize}, () => {
        const { text, rank } = this.koiWords.pick();
        return {text:this.addRandomNumbers(this.applyGrammar(text)), baseText:text, sourceIndex:rank-1};
      });
      return;
    }
    if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')){
      this.wordList=Array.from({length:this.batchSize},()=>{const w=(this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).pickWord(this.pusherWords);return{text:this.addRandomNumbers(this.applyGrammar(w.text)),baseText:w.text,sourceIndex:w.rank-1};});
      return;
    }
    if (this.wordIndex + this.batchSize > this.allWords.length) {
      this.wordIndex = 0;
    }
    this.wordList = this.allWords.slice(this.wordIndex, this.wordIndex + this.batchSize);
    this.wordIndex += this.batchSize;
  }

  setMode(newMode: GameMode) {
    if (this.theme === 'koi-rush') return;
    if (newMode !== this.mode) {
      if (newMode !== 'arcade') localStorage.setItem('mode', newMode);
      this.mode = newMode;
      this.activeGameSession = null;
      this.arcadeUI.setActive(newMode === 'arcade' && this.theme !== 'koi-rush' && (this.theme !== 'coin-pusher' && this.theme !== 'coin-pusher-deluxe'));
      this.updateHud();
      this.restart(this.WPM);
    }
  }

  setLanguage(newLanguage: string) {
    if(this.theme === 'coin-pusher')return;
    if (this.theme === 'coin-pusher-deluxe' && !['english','french'].includes(newLanguage)) return;
    if (newLanguage !== this.language) {
      const storageKey = this.theme === 'coin-pusher-deluxe' ? 'kr_pusher_deluxe_language' : this.theme === 'koi-rush' ? 'kr_koi_language' : 'language';
      localStorage.setItem(storageKey, newLanguage);
      this.clearWords();
      this.language = newLanguage;
      this.allWords = [];
      this.wordList = [];
      this.wordIndex = 0;
      this.restart(this.WPM);
    }
  }

  setWPM(newWPM: number) {
    if (this.theme === 'koi-rush') return;
    if (newWPM !== this.WPM) {
      localStorage.setItem('WPM', newWPM.toString());
      this.WPM = newWPM;
      this.originalWPM = newWPM;
      this.updateHud();
      this.restart(this.WPM);
    }
  }

  setFrequencyLimit(newLimit: number) {
    if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe'))return;
    const cleanLimit = Math.max(1, Math.floor(newLimit));
    if (cleanLimit !== this.frequencyLimit) {
      localStorage.setItem(this.theme === 'koi-rush' ? 'kr_koi_limit' : 'frequencyLimit', cleanLimit.toString());
      this.frequencyLimit = cleanLimit;
      this.clearWords();
      this.allWords = [];
      this.wordList = [];
      this.wordIndex = 0;
      this.restart(this.WPM);
    }
  }

  private initSemanticSearch() {
    this.semanticSearchInput = document.getElementById('semantic-search') as HTMLInputElement;
    this.semanticDropdown = document.getElementById('semantic-dropdown')!;
    this.semanticActiveDiv = document.getElementById('semantic-active')!;

    this.semanticSearchInput.addEventListener('input', () => {
      const q = this.semanticSearchInput.value.trim();
      if (q.length < 1) {
        this.semanticDropdown.style.display = 'none';
        return;
      }
      if (this.semanticDebounceTimer) clearTimeout(this.semanticDebounceTimer);
      this.semanticDebounceTimer = setTimeout(() => this.semanticAutocomplete(q), 200);
    });

    this.semanticSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.semanticDropdown.style.display = 'none';
        this.semanticSearchInput.blur();
      }
    });

    this.semanticSearchInput.addEventListener('focus', () => this.pauseGame());
    this.semanticSearchInput.addEventListener('blur', () => this.resumeIfSettingsClosed());

    document.addEventListener('click', (e) => {
      if (!this.semanticSearchInput.contains(e.target as Node) &&
          !this.semanticDropdown.contains(e.target as Node)) {
        this.semanticDropdown.style.display = 'none';
      }
    });
  }

  private showSemanticServiceError(message = 'Semantic search requires the semantic API on port 8703.') {
    this.semanticDropdown.innerHTML = '';
    const div = document.createElement('div');
    div.textContent = message;
    div.style.color = WORD_DANGER;
    this.semanticDropdown.appendChild(div);
    this.semanticDropdown.style.display = 'block';
  }

  private renderSemanticResults(results: { id: number; word: string; language: string }[]) {
    if (!results.length) {
      this.semanticDropdown.style.display = 'none';
      return;
    }
    this.semanticDropdown.innerHTML = '';
    results.forEach((r) => {
      const div = document.createElement('div');
      div.textContent = `${r.word} (${r.language})`;
      div.addEventListener('click', () => {
        this.semanticDropdown.style.display = 'none';
        this.semanticSearchInput.value = r.word;
        this.setSemanticSeed(r.id, r.word, r.language);
      });
      this.semanticDropdown.appendChild(div);
    });
    this.semanticDropdown.style.display = 'block';
  }

  private async semanticAutocomplete(q: string) {
    try {
      const resp = await fetch(`/semantic/search?q=${encodeURIComponent(q)}&limit=8&language=${encodeURIComponent(this.language)}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json() as { results: { id: number; word: string; language: string }[] };
      this.renderSemanticResults(data.results || []);
    } catch (error) {
      console.warn('Semantic API unavailable', error);
      this.showSemanticServiceError('Semantic API unavailable. The /semantic reverse proxy or backend is down.');
    }
  }

  private activateSemanticWords(seedWord: string, rawWords: string[], label: string) {
    if (this.theme === 'koi-rush') return;
    this.semanticActive = true;
    this.semanticRawWords = rawWords.map(word => word.trimEnd()).filter(Boolean);
    this.semanticAllWords = this.semanticRawWords.map((word, i) => ({
      text: this.addRandomNumbers(this.applyGrammar(word)),
      baseText: word,
      sourceIndex: i,
    }));
    const totalChars = this.semanticRawWords.reduce((sum, word) => sum + word.length, 0);
    this.averageCharLength = effectiveAverageWordLength(
      this.language,
      this.semanticRawWords,
      this.semanticRawWords.length > 0 ? totalChars / this.semanticRawWords.length : 5,
    );
    if (this.applyGrammarSetting) this.averageCharLength += 1;
    if (this.addNumbersSetting) this.averageCharLength += 2;

    this.semanticActiveDiv.innerHTML = '';
    this.semanticActiveDiv.style.display = 'block';
    this.semanticActiveDiv.textContent = `"${seedWord}" → ${this.semanticRawWords.length} neighbors (${label}) `;
    const clearBtn = document.createElement('button');
    clearBtn.textContent = '✕';
    clearBtn.style.cssText = 'background:none;border:1px solid var(--accent);color:var(--accent);cursor:pointer;padding:0 5px;margin-left:6px;border-radius:3px;font-size:0.75rem;';
    clearBtn.addEventListener('click', () => this.clearSemanticMode());
    this.semanticActiveDiv.appendChild(clearBtn);

    this.clearWords();
    this.allWords = this.shuffleArray([...this.semanticAllWords]);
    this.wordList = [];
    this.wordIndex = 0;
    this.nextBatch();
    this.score = 0;
    this.timeElapsed = 0;
    this.keystrokes = 0;
    this.typos = 0;
    this.pendingDeadAccentKey = null;
    this.startTime = Date.now();
    this.isGameOver = false;
    this.updateHud();
    const sequence = ++this.startSequence;
    requestAnimationFrame(async () => {
      await this.waitForThemeBeforeWords(sequence);
      if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
      await this.markGameplayStart();
      if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
      this.generateWords();
      if (!this.pause && this.animationFrame === null) {
        this.lastTimestamp = performance.now();
        this.animate(this.lastTimestamp);
      }
    });
  }

  async setSemanticSeed(pointId: number, word: string, lang: string) {
    if (this.theme === 'koi-rush') return;
    if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe'))return;
    this.semanticActiveDiv.style.display = 'block';
    this.semanticActiveDiv.textContent = `Loading 200 neighbors of "${word}"...`;

    try {
      const resp = await fetch(`/semantic/neighbors/${pointId}?k=200&language=${encodeURIComponent(lang)}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json() as {
        neighbors: { word: string; language: string; cosine_similarity: number }[];
      };
      const neighbors = data.neighbors || [];
      if (neighbors.length === 0) throw new Error('No semantic neighbors returned');

      this.activateSemanticWords(word, neighbors.map((n) => n.word), 'semantic similarity');

      localStorage.setItem('semanticSeedId', String(pointId));
      localStorage.setItem('semanticSeedWord', word);
      localStorage.setItem('semanticSeedLang', lang);
    } catch (err) {
      console.warn('Semantic API unavailable', err);
      this.semanticActiveDiv.textContent = 'Semantic API unavailable.';
      this.semanticActive = false;
    }
  }

  clearSemanticMode() {
    this.semanticActive = false;
    this.semanticAllWords = [];
    this.semanticRawWords = [];
    this.semanticActiveDiv.style.display = 'none';
    localStorage.removeItem('semanticSeedId');
    localStorage.removeItem('semanticSeedWord');
    localStorage.removeItem('semanticSeedLang');
    this.clearWords();
    this.restart(this.WPM);
  }

  restart(currentWPM: number) {
    if (this.theme === 'koi-rush') this.koi.reset();
    const sequence = ++this.startSequence;
    this.pusherEffects.reset(); this.threeThemeInstances.get(this.theme)?.resetEffects?.();
    if (this.theme === 'coin-pusher-deluxe') this.pusherWordEvents.push({ tier: -2, clean: false, chars: 0 });
    if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')) { (this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).resetProgress(); this.persistPusher(); }
    // Reset the typing run, not earned unaccepted machine credits. Accepted
    // work remains exclusively in the cached native cabinet across restarts.
    this.pusherDropClock = 0; this.pusherBurstClock = 0;
    this.arcade.reset();
    this.arcadeUI.reset();
    this.activeGameSession = null;
    this.score = 0;
    this.clearWords();
    this.originalWPM = currentWPM;
    this.timeElapsed = 0;
    this.keystrokes = 0;
    this.typos = 0;
    this.pendingDeadAccentKey = null;
    this.startTime = Date.now();
    this.isGameOver = false;
    this.wordIndex = 0;
    this.updateHud();

    if (this.semanticActive) {
      // Rebuild word list with current grammar/numbers settings
      this.semanticAllWords = this.semanticRawWords.map((w, i) => ({
        text: this.addRandomNumbers(this.applyGrammar(w)),
        baseText: w,
        sourceIndex: i,
      }));
      const totalChars = this.semanticRawWords.reduce((sum, w) => sum + w.length, 0);
      this.averageCharLength = effectiveAverageWordLength(
        this.language,
        this.semanticRawWords,
        this.semanticRawWords.length > 0 ? totalChars / this.semanticRawWords.length : 5,
      );
      if (this.applyGrammarSetting) this.averageCharLength += 1;
      if (this.addNumbersSetting) this.averageCharLength += 2;
      this.allWords = this.shuffleArray([...this.semanticAllWords]);
      this.wordList = [];
      this.nextBatch();
      requestAnimationFrame(async () => {
        await this.waitForThemeBeforeWords(sequence);
        if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
        await this.markGameplayStart();
        if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
        this.generateWords();
        if (!this.pause && this.animationFrame === null) {
          this.lastTimestamp = performance.now();
          this.animate(this.lastTimestamp);
        }
      });
      return;
    }

    Promise.all([this.fetchWords(), this.waitForThemeBeforeWords(sequence)]).then(() => {
      requestAnimationFrame(async () => {
        if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
        await this.markGameplayStart();
        if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
        this.generateWords();
        if (!this.pause && this.animationFrame === null) {
          this.lastTimestamp = performance.now();
          this.animate(this.lastTimestamp);
        }
      });
    });
  }

  initialize() {
    const sequence = ++this.startSequence;
    this.container.focus({ preventScroll: true });
    // Wait for DOM layout + WebGL to settle, then await theme data before
    // dropping the first word.
    requestAnimationFrame(async () => {
      await this.waitForThemeBeforeWords(sequence);
      if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
      await this.markGameplayStart();
      if (sequence !== this.startSequence || this.isGameOver || this.words.length > 0) return;
      this.generateWords();
      this.lastTimestamp = performance.now();
      this.animate(this.lastTimestamp);
    });

    window.addEventListener('keydown', (event) => this.handleKeydown(event));
  }

  private beginActiveWord(word: Word) {
    if (this.activeWordStartedAt === 0) {
      this.activeWordStartedAt = performance.now() + performance.timeOrigin;
      this.activeWordKeystrokes = 0;
      this.activeWordTypos = 0;
    }
  }

  private recordCompletedWord(word: Word) {
    const completedAt = performance.now() + performance.timeOrigin;
    this.telemetry.completedWords.push({
      word: word.baseText,
      sourceIndex: word.sourceIndex,
      length: word.baseText.length,
      startedAt: this.activeWordStartedAt || completedAt,
      completedAt,
      keystrokes: this.activeWordKeystrokes,
      typos: this.activeWordTypos,
    });
    if (this.telemetry.completedWords.length > 1200) this.telemetry.completedWords.shift();
    this.activeWordStartedAt = 0;
    this.activeWordKeystrokes = 0;
    this.activeWordTypos = 0;
  }

  private recordKeyTelemetry(event: KeyboardEvent, word: Word, correct: boolean) {
    this.telemetry.keyEvents.push({
      t: performance.now() + performance.timeOrigin,
      key: event.key,
      code: event.code,
      correct,
      isTrusted: event.isTrusted,
      repeat: event.repeat,
      wordIndex: word.sourceIndex,
      charIndex: word.currentIndex,
    });
    if (this.telemetry.keyEvents.length > 2500) this.telemetry.keyEvents.shift();
  }

  private handleKeydown(event: KeyboardEvent) {
    if (event.target instanceof Element && event.target.closest('#arcade-hud, #arcade-summary, #arcade-rules-dialog')) return;
    if (event.target === document.getElementById('hidden-input')) {
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      if (this.pause) {
        this.resumeGame();
      } else {
        this.pauseGame();
      }
      return;
    }

    if (this.pause || this.isGameOver) {
      return;
    }

    if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') && (event.key === 'PageUp' || event.key === 'PageDown')) {
      event.preventDefault();
      this.queuePusherControl(event.key === 'PageUp' ? 'tilt' : 'clutch');
      return;
    }

    const capsLockIndicator = document.getElementById('capsLockIndicator');
    if (capsLockIndicator) {
      capsLockIndicator.style.display = event.getModifierState('CapsLock') ? 'block' : 'none';
    }

    if (["Shift", "Control", "Alt", "AltGraph", "Meta", "Backspace", "CapsLock", "Escape"].includes(event.key)
      || (event.key >= 'F1' && event.key <= 'F12')) {
      return;
    }

    if (this.theme === 'koi-rush') {
      const shortcut = event.metaKey || (event.ctrlKey && !event.getModifierState('AltGraph'));
      if (shortcut || (event.key.length !== 1 && event.key !== 'Dead')) return;
    }
    event.preventDefault();
    if (this.words.length === 0 || (this.theme === 'koi-rush' && event.repeat)) return;

    const firstWord = this.words[0];
    if (shouldIgnoreDeadAccentKey(event.key, firstWord.text)) {
      this.pendingDeadAccentKey = event.key;
      return;
    }

    this.keystrokes++;
    this.beginActiveWord(firstWord);
    this.activeWordKeystrokes++;
    const typedLength = typedKeyPrefixLength(
      firstWord.text,
      event.key,
      !this.requireDiacriticsSetting,
      this.pendingDeadAccentKey,
    );
    this.pendingDeadAccentKey = null;
    if (typedLength > 0) {
      this.recordKeyTelemetry(event, firstWord, true);
      firstWord.text = firstWord.text.slice(typedLength);
      firstWord.color = (this.theme==='coin-pusher' || this.theme==='coin-pusher-deluxe') ? (firstWord.pusherTier==='gold'?'#ffd875':firstWord.pusherTier==='silver'?'#b9dfff':WORD_FILL) : this.mode === 'arcade' && firstWord.arcade?.rare ? '#ffd875' : WORD_FILL;
      firstWord.currentIndex += typedLength;
      if (this.theme === 'koi-rush') {
        const offset = Math.min(120, Math.max(0, performance.now()-this.lastTimestamp));
        this.koi.key(true,firstWord.currentIndex,firstWord.originalText.length,offset);
      }
      if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') && !this.reducedMotion && this.activeWordTypos === 0) this.pusherWordPulse = .12;

      if (firstWord.text.length === 0 && !(this.mode === 'fast' && firstWord.isTypoMade && event.key !== ' ')) {
        const cleanWord = this.activeWordTypos === 0;
        if (this.theme === 'koi-rush') this.koi.finish(firstWord.pusherTier!, cleanWord, firstWord.originalText);
        if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')) this.completePusherWord(firstWord,cleanWord);
        this.recordCompletedWord(firstWord);
        this.removeWord(firstWord);
        this.words.shift();
        if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')){this.score++;}
        else if (this.mode === 'arcade' && firstWord.arcade) {
          const result = this.arcade.completeWord(firstWord.arcade, cleanWord);
          this.score = this.arcade.snapshot().score;
          this.arcadeUI.reward(result, firstWord.x / LOGICAL_WIDTH * 100, firstWord.y / LOGICAL_HEIGHT * 100);
          this.arcadeUI.update(this.arcade.snapshot(), this.pause, this.words[0]?.arcade);
        } else if (this.mode !== 'fast' || !firstWord.isTypoMade) {
          this.score++;
        }
        if (this.words.length < this.batchSize) {
          this.generateWords();
        }
      } else {
        this.updateWordTexture(firstWord);
      }
    } else {
      this.recordKeyTelemetry(event, firstWord, false);
      this.activeWordTypos++;
      this.typos++;
      if (this.theme === 'koi-rush') {
        this.koi.key(false, firstWord.currentIndex, firstWord.originalText.length);
        firstWord.text = firstWord.originalText;
        firstWord.currentIndex = 0;
        this.updateWordTexture(firstWord);
      } else if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')){this.pusherWordPulse=0;(this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).typo(); if (this.theme === 'coin-pusher-deluxe') this.pusherWordEvents.push({ tier: -1, clean: false, chars: 0 });this.persistPusher();firstWord.color=WORD_DANGER;this.updateWordTexture(firstWord);}
      else if (this.mode === 'arcade') {
        this.arcade.typo();
        firstWord.color = WORD_DANGER;
        this.updateWordTexture(firstWord);
        this.arcadeUI.update(this.arcade.snapshot(), this.pause, firstWord.arcade);
      } else if (this.mode === 'rage') {
        firstWord.speed *= 1.1;
        firstWord.color = WORD_DANGER;
        this.updateWordTexture(firstWord);
      } else if (this.mode === 'precision') {
        firstWord.text = firstWord.originalText;
        firstWord.color = WORD_DANGER;
        firstWord.currentIndex = 0;
        this.updateWordTexture(firstWord);

        setTimeout(() => {
          if (this.words.includes(firstWord)) {
            firstWord.color = WORD_FILL;
            this.updateWordTexture(firstWord);
          }
        }, 500);
      } else if (this.mode === 'fast') {
        if (firstWord.text.length > 1 || event.key === ' ') {
          firstWord.text = firstWord.text.slice(1);
          firstWord.currentIndex++;
        }
        firstWord.isTypoMade = true;
        firstWord.color = WORD_DANGER;

        if (firstWord.text.length === 0) {
          this.recordCompletedWord(firstWord);
          this.removeWord(firstWord);
          this.words.shift();
          if (this.words.length < this.batchSize) {
            this.generateWords();
          }
        } else {
          this.updateWordTexture(firstWord);
        }
      }
      firstWord.currentIndex = firstWord.text[0] === ' ' ? 0 : firstWord.currentIndex;
    }

    this.updateHud();
  }

  // ── WPM → critical fall speed (px/ms) ─────────────────────────
  // At this speed, each successive word occupies exactly the same
  // position on screen when it becomes active — if the player types
  // at exactly the selected WPM.  Slower = words sink, faster = margin.
  // See the full derivation in the constants block above.
  private switchPusherProfile(previous: string, next: string): void {
    if (previous === next) return;
    if (previous === 'coin-pusher' || previous === 'coin-pusher-deluxe') {
      this.pusherProfiles.set(previous, { paid: this.pusherPaid, free: this.pusherFree, claw: this.pusherClaw, spin: this.pusherSpin, tilt: this.pusherTiltPending, clutch: this.pusherSkillStopPending, events: this.pusherWordEvents });
    }
    if (next !== 'coin-pusher' && next !== 'coin-pusher-deluxe') return;
    const saved = this.pusherProfiles.get(next);
    this.pusherPaid = saved?.paid ?? 0; this.pusherFree = saved?.free ?? 0;
    this.pusherClaw = saved?.claw ?? 0; this.pusherSpin = saved?.spin ?? 0;
    this.pusherTiltPending = saved?.tilt ?? false; this.pusherSkillStopPending = saved?.clutch ?? false;
    this.pusherWordEvents = saved?.events ?? [];
    this.pusherDropClock = 0; this.pusherBurstClock = 0; this.pusherHud = '';
  }

  private persistPusher():void {
    try{localStorage.setItem(this.theme === 'coin-pusher-deluxe' ? 'kr_pusher_deluxe_v1' : 'kr_pusher_v1',JSON.stringify((this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).serialize()));}catch{/* Local wallet is optional. */}
  }
  private completePusherWord(word: Word, clean: boolean): void {
    const tier = word.pusherTier || 'common';
    const reward = (this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).completeWord(tier, clean);
    if (this.theme === 'coin-pusher-deluxe') this.pusherWordEvents.push({ tier: tier === 'gold' ? 2 : tier === 'silver' ? 1 : 0, clean, chars: Math.min(200, Array.from(word.baseText.normalize('NFC')).length) });
    this.pusherPaid += reward.earned;
    // Credit remains here during startup or native backpressure. The runtime
    // owns accepted mechanisms and pays only through onCoinsCollected.
    if (reward.mechanism === 'claw') this.pusherClaw++;
    if (reward.mechanism === 'spin') this.pusherSpin++;
    if (clean && !this.reducedMotion && word.sprite) {
      // Restore the full word for its farewell sprite, not only the last space.
      const remaining = word.text;
      word.text = word.originalText; this.updateWordTexture(word);
      this.pusherEffects.complete({ sprite: word.sprite, tier, earned: reward.earned, burstTier: reward.burstTier });
      word.text = remaining;
    }
    const event = reward.burstTier || (clean && tier === 'common' && reward.earned > 0 ? 'mint' : 'word');
    if (clean) this.threeThemeInstances.get(this.theme)?.feedback?.(event);
    this.persistPusher();
  }
  private setupPusherControls() {
    document.getElementById('pusher-tilt')?.addEventListener('click', () => this.queuePusherControl('tilt'));
    document.getElementById('pusher-clutch')?.addEventListener('click', () => this.queuePusherControl('clutch'));
  }

  private queuePusherControl(control: 'tilt' | 'clutch') {
    if ((this.theme !== 'coin-pusher' && this.theme !== 'coin-pusher-deluxe') || this.isGameOver) return;
    if (control === 'tilt') this.pusherTiltPending = true;
    else this.pusherSkillStopPending = true;
    this.updatePusherControls(`${control === 'tilt' ? 'Tilt' : 'Two-second clutch'} queued; waiting for active play and machine availability.`);
  }

  private updatePusherControls(message: string) {
    const status = document.getElementById('pusher-machine-control-status');
    if (status) status.textContent = message;
  }

  private tickPusher(deltaTime: number): void {
    if ((this.theme !== 'coin-pusher' && this.theme !== 'coin-pusher-deluxe') || this.pause || this.isGameOver || !Number.isFinite(deltaTime) || deltaTime <= 0) return;
    if (Date.now() - this.pusherDailyCheck > 60000) { this.pusherDailyCheck = Date.now(); if ((this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).refill(this.pusherDailyCheck)) this.persistPusher(); }
    const dt = Math.min(100, deltaTime);
    this.pusherDropClock += dt;
    const runtime = this.threeThemeInstances.get(this.theme);
    if (this.theme === 'coin-pusher-deluxe') {
      for (let i = 0; i < 8 && this.pusherWordEvents.length; i++) {
        const event = this.pusherWordEvents[0];
        if (!runtime?.wordEvent?.(event.tier, event.clean, event.chars)) break;
        this.pusherWordEvents.shift();
      }
    }
    if (this.pusherTiltPending && runtime?.triggerTilt?.()) {
      this.pusherTiltPending = false;
      this.updatePusherControls('Tilt accepted.');
    }
    if (this.pusherSkillStopPending && runtime?.triggerSkillStop?.()) {
      this.pusherSkillStopPending = false;
      this.updatePusherControls('Two-second clutch accepted.');
    }
    // At most one admission per mechanism per existing active RAF; no retry
    // timer or asynchronous callback can leak work into another theme/run.
    if (this.pusherClaw > 0 && runtime?.triggerClaw?.()) this.pusherClaw--;
    if (this.pusherSpin > 0 && runtime?.triggerSpin?.()) this.pusherSpin--;
    if (this.pusherDropClock >= 480) {
      this.pusherDropClock %= 480;
      if (this.pusherPaid > 0) {
        if ((this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).snapshot().wallet >= 1 && runtime?.dropCoin?.(false)) { (this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).spendCoin(); this.pusherPaid--; this.persistPusher(); }
      }
    }
  }
  private computeFallSpeed(): number {
    const keystrokesPerWord = this.averageCharLength + 1;  // +1 = space from applyGrammar()
    const keystrokesPerMinute = this.WPM * CHARS_PER_STANDARD_WORD;
    const msPerWord = (keystrokesPerWord * MS_PER_MINUTE) / keystrokesPerMinute;
    return WORD_SPACING / msPerWord;
  }

  generateWords() {
    this.nextBatch();

    const shuffledList = this.shuffleArray([...this.wordList]);
    const offset = this.words.length > 0 ? this.words[this.words.length - 1].y - WORD_SPACING
      : this.theme === 'koi-rush' ? 330 : 0;
    const lastWordSpeed = this.words.length > 0
      ? this.words[this.words.length - 1].speed
      : this.computeFallSpeed();

    const arcadeHud = this.mode === 'arcade' ? document.getElementById('arcade-hud')?.getBoundingClientRect() : null;
    const viewport = arcadeHud ? this.renderer.domElement.getBoundingClientRect() : null;
    const spawnScreenY = viewport ? viewport.top + (this.camera.top - LOGICAL_HEIGHT) /
      (this.camera.top - this.camera.bottom) * viewport.height : 0;
    shuffledList.forEach((entry, index) => {
      const wordText = entry.text;
      const textWidth = this.measureWordWidth(wordText);
      const maxWordX = Math.max(24, LOGICAL_WIDTH - textWidth - 24);
      const word: Word = {
        text: wordText,
        originalText: wordText,
        baseText: entry.baseText,
        sourceIndex: entry.sourceIndex,
        x: 24 + Math.random() * Math.max(1, maxWordX - 24),
        y: offset - index * 80,
        speed: lastWordSpeed,
        originalSpeed: lastWordSpeed,
        color: WORD_FILL,
        currentIndex: 0
      };

      if (this.theme === 'koi-rush') {
        const rank = entry.sourceIndex + 1;
        word.pusherTier = rank <= 200 ? 'common' : rank <= 1000 ? 'silver' : 'gold';
        word.originalSpeed = WORD_SPACING / crossingMs(wordText,1,word.pusherTier);
        word.speed = word.originalSpeed * this.koi.pace.fall;
        word.x = Math.random() * 2 - 1;
      } else if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')){
        const rank=(entry.sourceIndex??0)+1;word.pusherTier=rank<=200?'common':rank<=1000?'silver':'gold';
        const factor=word.pusherTier==='gold'?1.75:word.pusherTier==='silver'?1.35:1;
        word.speed=this.computeFallSpeed()/factor*Math.min(1,(this.averageCharLength+1)/Math.max(1,Array.from(wordText).length));word.originalSpeed=word.speed;
        word.color=word.pusherTier==='gold'?'#ffd875':word.pusherTier==='silver'?'#b9dfff':WORD_FILL;
      } else if (this.mode === 'arcade') {
        if (arcadeHud && viewport && viewport.width > 0 && spawnScreenY < arcadeHud.bottom) {
          const unitsPerPixel = (this.camera.right - this.camera.left) / viewport.width;
          const hudLeft = this.camera.left + (arcadeHud.left - viewport.left) * unitsPerPixel;
          const hudRight = this.camera.left + (arcadeHud.right - viewport.left) * unitsPerPixel;
          const maxX = Math.max(24, LOGICAL_WIDTH - textWidth - 52 - 24);
          word.x = arcadeWordX(Math.min(word.x, maxX), textWidth + 52, hudLeft, hudRight, 24, maxX);
        }
        word.arcade = this.arcade.createWord();
        if (word.arcade.rare) word.color = '#ffd875';
      }
      this.createWordSprite(word);
      this.words.push(word);
    });
  }

  private measureWordWidth(text: string) {
    this.measureContext.font = WORD_FONT;
    this.measureContext.direction = textDirectionForLanguage(this.language);
    return this.measureContext.measureText(this.visibleText(text)).width;
  }

  private visibleText(text: string) {
    return text.replace(/ /g, '⎵');
  }

  private createWordSprite(word: Word) {
    this.renderWordTexture(word);               // creates canvas + draws text, sets word.width/height
    const texture = new THREE.CanvasTexture(word._canvas!);
    if (this.theme === 'koi-rush') texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.matrixAutoUpdate = false; // we control position/scale in syncWordSprite
    word.texture = texture;
    word.material = material;
    word.sprite = sprite;
    sprite.renderOrder = 10;
    this.syncWordSprite(word);
    this.scene.add(sprite);
  }

  // Draws word text onto the word's canvas. Reuses an existing canvas when
  // the size matches; recreates it when the text grows OR shrinks enough
  // (avoids squeezing a large canvas into a smaller sprite — the visual bug
  // from the first pass). Returns true when the canvas was recreated and the
  // caller must wrap it in a new CanvasTexture.
  private renderWordTexture(word: Word): boolean {
    if (this.theme === 'koi-rush') return paintWord(word, WORD_FONT, this.measureContext, textDirectionForLanguage(this.language));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.measureContext.font = WORD_FONT;

    const direction = textDirectionForLanguage(this.language);
    const displayText = this.visibleText(word.text);
    const width = Math.max(72, Math.ceil(this.measureContext.measureText(displayText).width + 52));
    const height = 76;

    const neededW = Math.ceil(width * dpr);
    const neededH = Math.ceil(height * dpr);
    let canvas = word._canvas;
    const existingW = canvas?.width ?? 0;
    const existingH = canvas?.height ?? 0;

    // Recreate canvas when size changes in EITHER direction (shrink or grow)
    const mustRecreate = !canvas || existingW < neededW || existingH < neededH
      || existingW > neededW || existingH > neededH;
    if (mustRecreate) {
      canvas = document.createElement('canvas');
      canvas.width = neededW;
      canvas.height = neededH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      word._canvas = canvas;
      word._ctx = canvas.getContext('2d')!;
    }

    const context = word._ctx!;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.font = WORD_FONT;
    context.direction = direction;
    context.textBaseline = 'alphabetic';
    context.shadowColor = word.color === WORD_DANGER ? 'rgba(255, 0, 64, 0.9)'
      : word.arcade?.rare ? 'rgba(255, 201, 71, 0.8)' : 'rgba(125, 249, 255, 0.42)';
    context.shadowBlur = word.color === WORD_DANGER ? 20 : 12;

    const drawText=(text:string,x:number,y:number)=>{
      if(this.theme==='coin-pusher-deluxe'){
        context.strokeStyle='rgba(13,18,25,.96)';context.lineWidth=3;context.lineJoin='round';
        context.shadowColor='rgba(0,0,0,.65)';context.shadowBlur=3;context.strokeText(text,x,y);
      }
      context.fillText(text,x,y);
    };
    const baseline = 54;
    if (direction === 'rtl') {
      context.textAlign = 'right';
      context.fillStyle = word.color;
      drawText(displayText, width - 12, baseline);
    } else if (needsShapedRendering(displayText)) {
      context.textAlign = 'left';
      context.fillStyle = word.color;
      drawText(displayText, 12, baseline);
    } else {
      context.textAlign = 'left';
      let offsetX = 12;
      for (let i = 0; i < word.text.length; i++) {
        const char = word.text[i];
        const printable = char === ' ' ? '⎵' : char;
        if (char === ' ') {
          context.fillStyle = i === word.currentIndex && word.color === WORD_DANGER ? WORD_DANGER : WORD_MUTED;
        } else {
          context.fillStyle = i === word.currentIndex && word.color === WORD_DANGER ? WORD_DANGER : word.color;
        }
        drawText(printable, offsetX, baseline);
        offsetX += this.measureContext.measureText(printable).width;
      }
    }

    word.width = width;
    word.height = height;
    return mustRecreate;
  }

  private updateWordTexture(word: Word) {
    if (!word.sprite || !word.material) return;
    const canvasRecreated = this.renderWordTexture(word);
    if (canvasRecreated) {
      // Canvas dimensions changed — need a new CanvasTexture wrapping the new canvas
      const newTex = new THREE.CanvasTexture(word._canvas!);
      newTex.minFilter = THREE.LinearFilter;
      newTex.magFilter = THREE.LinearFilter;
      newTex.generateMipmaps = false;
      word.texture?.dispose();
      word.texture = newTex;
      word.material.map = newTex;
      word.material.needsUpdate = true;
    } else {
      // Same canvas, same dimensions — just flag for Three.js to re-upload
      word.texture!.needsUpdate = true;
    }
    this.syncWordSprite(word);
  }

  private syncWordSprite(word: Word) {
    if (!word.sprite) return;
    const width = word.width || 120;
    const height = word.height || 76;
    if (this.theme === 'koi-rush') {
      const vw = this.camera.right - this.camera.left, vh = this.camera.top - this.camera.bottom;
      const active = word === this.words[0];
      const pose = wordPose(vw/vh, word.y/LOGICAL_HEIGHT, width, word.x, active, !!this.koi.jackpot);
      word.sprite.visible = pose.fade > 0;
      if (!word.sprite.visible) return;
      const scale = vh * pose.scale;
      word.sprite.material.opacity = pose.fade * (active ? 1 : .86);
      word.sprite.scale.set(width * scale, height * scale, 1);
      word.sprite.position.set(this.camera.left + vw * pose.x, this.camera.top - vh * pose.y, 0);
      if (active) {
        this.koi.tier = word.pusherTier!;
        const f=this.koi.focus;
        f.x=pose.x; f.y=pose.y; f.width=width*scale/vw; f.height=WORD_FONT_SIZE*pose.scale;
      }
      word.sprite.updateMatrix();
      return;
    }
    word.sprite.scale.set(width, height, 1);
    word.sprite.position.set(word.x + width / 2, LOGICAL_HEIGHT - word.y + height / 2 - WORD_FONT_SIZE, 0);
    word.sprite.updateMatrix();
  }

  private removeWord(word: Word) {
    if (word.sprite) {
      this.scene.remove(word.sprite);
    }
    word.texture?.dispose();
    word.material?.dispose();
    word.sprite = undefined;
    word.texture = undefined;
    word.material = undefined;
  }

  private clearWords() {
    this.pusherEffects.reset(); this.pusherWordPulse = 0;
    this.words.forEach(word => this.removeWord(word));
    this.words = [];
  }

  animate(timestamp = performance.now()) {
    this.animationFrame = null;
    const deltaTime = Math.max(0, timestamp - this.lastTimestamp);
    this.lastTimestamp = timestamp;

    if (this.theme === 'koi-rush' && !this.pause && !this.isGameOver && this.words.length) {
      const word = this.words[0];
      this.koi.tick(deltaTime);
      // The first row drifts into view without charging idle misses. After a
      // miss the next word waits for input; a typo grants a short retry grace.
      word.speed = word.originalSpeed * this.koi.pace.fall;
      let distance = streamStep(word.y, word.speed, deltaTime, this.reducedMotion);
      if (!this.koi.armed) distance = Math.min(distance, Math.max(0,410-word.y));
      if (this.koi.dirty && this.koi.warning>350) distance = 0;
      for (const w of this.words) w.y += distance;
      if (word.y > LOGICAL_HEIGHT) {
        this.koi.miss();
        this.removeWord(this.words.shift()!);
        this.typos++;
        this.activeWordStartedAt = this.activeWordKeystrokes = this.activeWordTypos = 0;
        this.pendingDeadAccentKey = null;
        if (this.words.length < this.batchSize) this.generateWords();
      }
      for (const w of this.words) this.syncWordSprite(w);
    }
    const activeWord = this.words[0]?.originalText ?? '';
    const activeWordSourceIndex = this.words[0]?.sourceIndex;
    for (const instance of this.threeThemeInstances.values()) {
      instance.update({
        timestamp,
        deltaTime: this.pause || this.isGameOver ? 0 : deltaTime,
        activeWord,
        activeWordSourceIndex,
        language: this.language,
        frequencyLimit: this.frequencyLimit
      });
    }

    if (this.mode === 'arcade' && this.theme !== 'koi-rush') this.arcadeUI.update(this.arcade.snapshot(), this.pause, this.words[0]?.arcade);
    const activeTheme = this.threeThemeInstances.get(this.theme);
    const renderFrame = () => {
      if (activeTheme?.renderUnderlay) {
        const prevAuto = this.renderer.autoClear;
        this.renderer.autoClear = false;
        this.renderer.clear();
        activeTheme.renderUnderlay(this.renderer);
        this.renderer.clearDepth();
        this.renderer.render(this.scene, this.camera);
        this.renderer.autoClear = prevAuto;
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    };
    if (this.pause || this.isGameOver) {
      renderFrame();
      return;
    }

    this.timeElapsed += deltaTime;
    if (this.theme === 'koi-rush') {
      renderFrame();
      this.animationFrame = requestAnimationFrame(this._boundAnimate);
      return;
    }
    if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')) {
      this.tickPusher(deltaTime);
      this.pusherEffects.update(Math.min(100, deltaTime) / 1000);
      this.pusherWordPulse = Math.max(0, this.pusherWordPulse - deltaTime / 1000);
    }
    if (this.mode === 'arcade') {
      this.arcade.tick(deltaTime);
      this.arcadeUI.update(this.arcade.snapshot(), false, this.words[0]?.arcade);
    }

    if (this.WPM === 30 || this.WPM === 101 || this.WPM === 201) {
      const speedIncrease = 0.00001;
      this.words.forEach(word => {
        word.speed += speedIncrease;
      });
    }

    if (this.ambientParticles) {
      this.ambientParticles.position.y = Math.sin(timestamp * 0.00035) * 8;
      this.ambientParticles.position.x = Math.cos(timestamp * 0.00022) * 5;
    }

    this.words.forEach(word => {
      word.y += ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') ? this.words[0].speed : word.speed) * deltaTime;
      this.syncWordSprite(word);
      if ((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') && !this.reducedMotion && word === this.words[0] && word.sprite) {
        const pulse = 1 + Math.sin(this.pusherWordPulse / .12 * Math.PI) * .045;
        word.sprite.scale.multiplyScalar(pulse); word.sprite.updateMatrix();
      }
    });

    this.updateHud();
    this.renderer.render(this.scene, this.camera);

    if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe') && this.words.length>0 && this.words[0].y>LOGICAL_HEIGHT){
      (this.theme === 'coin-pusher-deluxe' ? this.pusherDeluxe : this.pusher).typo(); if (this.theme === 'coin-pusher-deluxe') this.pusherWordEvents.push({ tier: -1, clean: false, chars: 0 }); this.persistPusher(); this.removeWord(this.words.shift()!); this.typos++;
      // A miss never calls recordCompletedWord, so end this word's input state
      // here rather than carrying its typo into the next perfectly typed word.
      this.activeWordStartedAt = 0; this.activeWordKeystrokes = 0; this.activeWordTypos = 0;
      this.pendingDeadAccentKey = null; this.pusherWordPulse = 0;
      if (this.words.length < this.batchSize) this.generateWords();
    }
    if (this.words.length > 0 && this.words[0].y > LOGICAL_HEIGHT) {
      this.gameOver();
      return;
    }

    this.animationFrame = requestAnimationFrame(this._boundAnimate);
  }

  pauseGame() {
    if (this.isGameOver) return;
    this.pause = true;
    this.telemetry.focusEvents.push({ t: performance.now() + performance.timeOrigin, type: 'blur' });
    const paused = document.getElementById('GamePaused');
    if (paused) paused.style.display = 'block';
  }

  resumeGame() {
    if (this.isGameOver) return;
    this.pause = false;
    this.telemetry.focusEvents.push({ t: performance.now() + performance.timeOrigin, type: 'focus' });
    this.lastTimestamp = performance.now();
    const paused = document.getElementById('GamePaused');
    if (paused) paused.style.display = 'none';
    if (this.animationFrame === null) {
      this.animate(this.lastTimestamp);
    }
  }

  shuffleArray<T>(array: T[]) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  async gameOver() {
    if (this.theme === 'koi-rush') { this.activeGameSession = null; this.pauseGame(); return; }
    if((this.theme === 'coin-pusher' || this.theme === 'coin-pusher-deluxe')){this.activeGameSession=null;this.persistPusher();this.pauseGame();return;}
    if (this.isGameOver) return;
    this.isGameOver = true;
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }

    if (this.mode === 'arcade') {
      this.activeGameSession = null;
      const snapshot = this.arcade.snapshot();
      const bestKey = 'kr_arcade_best:' + JSON.stringify([this.language, this.WPM, this.frequencyLimit,
        !!this.applyGrammarSetting, !!this.addNumbersSetting, !!this.requireDiacriticsSetting, !!this.semanticActive]);
      let previousBest = 0;
      try {
        const stored = Number(localStorage.getItem(bestKey));
        previousBest = Number.isFinite(stored) ? Math.max(0, stored) : 0;
        if (snapshot.score > previousBest) localStorage.setItem(bestKey, String(snapshot.score));
      } catch { /* Local storage may be unavailable, the run still works. */ }
      this.arcadeUI.finish(snapshot, Math.max(previousBest, snapshot.score), snapshot.score > previousBest);
      return;
    }

    const endingSequence = this.startSequence;
    const endingMode = this.mode;
    const endingScore = this.score;
    const endingLanguage = this.language;
    const endingWPM = this.WPM;
    const isCurrentResult = () => this.startSequence === endingSequence && this.mode === endingMode;
    const endTime = Date.now();
    const timeElapsed = endTime - this.startTime;
    const precision = this.keystrokes === 0 ? 100 : ((this.keystrokes - this.typos) / this.keystrokes) * 100;

    localStorage.setItem('precision', precision.toString());
    localStorage.setItem('mode', this.mode);
    localStorage.setItem('playerName', this.playerName);
    localStorage.setItem('timeElapsed', this.timeElapsed.toString());

    try {
      this.telemetry.gameEndedAt = endTime;

      // Public leaderboard scores require a server-owned game session.
      // Anonymous games still work normally, but their scores stay local-only.
      if (this.activeGameSession) {
        const response = await fetch('/game/finish', {
          method: 'POST',
          headers: this.authHeaders(),
          credentials: 'same-origin',
          body: JSON.stringify({
            sessionId: this.activeGameSession.sessionId,
            finishToken: this.activeGameSession.finishToken,
            clientScore: endingScore,
            telemetry: this.telemetry,
          })
        });

        if (!isCurrentResult()) return;
        if (response.status === 401) {
          localStorage.removeItem('kr_session');
        }
        if (!response.ok) {
          console.error('Failed to verify score with server', response.status);
        } else {
          const result = await response.json().catch(() => null) as { verificationStatus?: string } | null;
          if (!isCurrentResult()) return;
          if (result?.verificationStatus) {
            localStorage.setItem('kr_last_score_status', result.verificationStatus);
          }
          localStorage.removeItem('kr_pending_score');
        }
      } else {
        localStorage.removeItem('kr_pending_score');
      }
    } catch (error) {
      if (!isCurrentResult()) return;
      console.error('Failed to send score to server', error);
    }

    if (!isCurrentResult()) return;
    window.location.href = `/game-over.html?score=${endingScore}&language=${endingLanguage}&WPM=${endingWPM}`;
  }

  setPlayerName(newName: string) {
    if (newName.length >= 3 && newName.length <= 30) {
      localStorage.setItem('playerName', newName);
      this.playerName = newName;
    } else {
      throw new Error('Player name must be between 3 and 30 characters.');
    }
  }
}

interface DropdownOption {
  text: string;
  value: string;
  markup?: string; // innerHTML override (e.g. with flags)
  title?: string;  // native tooltip shown on hover (e.g. mode descriptions)
}

// Global registry so opening one dropdown closes any other
const allDropdowns: { menu: HTMLElement; onClose: () => void }[] = [];

function closeAllDropdowns() {
  for (const dd of allDropdowns) {
    if (dd.menu.style.display !== 'none') {
      dd.menu.style.display = 'none';
      dd.onClose();
    }
  }
}

function makeCustomDropdown(
  selectEl: HTMLSelectElement,
  options: DropdownOption[],
  selectedValue: string,
  onChange: (value: string) => void,
  onOpen: () => void,
  onClose: () => void,
): { setOptions: (opts: DropdownOption[], selected?: string) => void; setSelected: (value: string, silent?: boolean) => void; trigger: HTMLElement; menu: HTMLElement; } {
  const wrapper = document.createElement('div');
  wrapper.className = 'kr-select';
  const trigger = document.createElement('div');
  trigger.className = 'kr-trigger';
  const menu = document.createElement('div');
  menu.className = 'kr-menu';
  menu.setAttribute('data-select-id', selectEl.id);
  menu.style.display = 'none';
  allDropdowns.push({ menu, onClose });

  let currentOptions = options;

  const renderMenu = () => {
    menu.innerHTML = '';
    currentOptions.forEach(opt => {
      const row = document.createElement('div');
      row.className = 'kr-option';
      row.setAttribute('data-value', opt.value);
      row.innerHTML = opt.markup || opt.text;
      if (opt.title) row.title = opt.title;
      row.addEventListener('click', (event) => {
        event.stopPropagation();
        setSelected(opt.value);
      });
      menu.appendChild(row);
    });
  };

  const setOptions = (opts: DropdownOption[], selected?: string) => {
    currentOptions = opts;
    renderMenu();
    if (selected !== undefined) setSelected(selected, true);
  };

  const setSelected = (value: string, silent = false) => {
    const opt = currentOptions.find(o => o.value === value);
    if (opt) {
      trigger.innerHTML = opt.markup || opt.text;
      if (opt.title) trigger.title = opt.title; else trigger.removeAttribute('title');
    }
    selectEl.value = value;
    // Only fire onChange for non-silent calls (user interaction).
    // Silent mode is used for the initial value so dropdown creation doesn't
    // trigger side effects like restarts mid-initialization.
    if (!silent) {
      onChange(value);
    }
    menu.style.display = 'none';
    if (!silent) {
      onClose();
    }
  };

  renderMenu();

  menu.addEventListener('click', (event) => {
    event.stopPropagation();
  });

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.style.display !== 'none') {
      menu.style.display = 'none';
      onClose();
    } else {
      closeAllDropdowns();
      const rect = trigger.getBoundingClientRect();
      const menuHeight = Math.min(220, menu.scrollHeight || 220);
      if (rect.bottom + menuHeight + 8 > window.innerHeight && rect.top > menuHeight) {
        // Open upward if near bottom and there's room above
        menu.style.top = '';
        menu.style.bottom = (window.innerHeight - rect.top) + 'px';
      } else {
        menu.style.top = (rect.bottom + 2) + 'px';
        menu.style.bottom = '';
      }
      menu.style.left = rect.left + 'px';
      menu.style.width = rect.width + 'px';
      menu.style.display = 'block';
      onOpen();
    }
  });

  document.addEventListener('click', () => {
    if (menu.style.display !== 'none') {
      menu.style.display = 'none';
      onClose();
    }
  });

  wrapper.appendChild(trigger);
  // Append to body so it escapes parent clipping (backdrop-filter creates containing block)
  document.body.appendChild(menu);
  selectEl.style.display = 'none';
  selectEl.parentNode!.insertBefore(wrapper, selectEl);
  setSelected(selectedValue, true);
  return { setOptions, setSelected, trigger, menu };
}

async function populateLanguages(
  languageInput: HTMLSelectElement,
  selectedLanguage: string,
  onChange: (code: string) => void,
  onOpen: () => void,
  onClose: () => void,
) {
  const flagPath = (code: string) => `/flags/${code}.png`;
  const fmt = (n: number) => n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);

  let languages: { code: string; count: number }[];
  try {
    const response = await fetch('/languages');
    const fetched = await response.json() as { code: string; count: number }[];
    languages = Array.isArray(fetched) ? fetched : [{ code: 'english', count: 0 }, { code: 'french', count: 0 }];
  } catch {
    console.error('Error fetching languages');
    languages = [{ code: 'english', count: 0 }, { code: 'french', count: 0 }];
  }

  const options: DropdownOption[] = languages.map(({ code, count }) => ({
    text: code,
    value: code,
    markup: `<img src="${flagPath(code)}" width="18" height="14" style="vertical-align:middle;margin-right:6px"> ${code} <span style="color:#888;font-size:0.8em;margin-left:4px">(${fmt(count)})</span>`,
  }));

  languageInput.replaceChildren(...options.map(o => new Option(o.text, o.value)));
  const match = languages.some(l => l.code === selectedLanguage) ? selectedLanguage : DEFAULT_LANGUAGE;
  return makeCustomDropdown(languageInput, options, match, onChange, onOpen, onClose);
}

async function populateFrequencyLimits(
  frequencyInput: HTMLSelectElement,
  dd: { setOptions: (opts: DropdownOption[], selected?: string) => void },
  language: string,
  selectedLimit: number,
) {
  try {
    const response = await fetch(`/words/${language}/words.json`);
    const data = (await response.json()) as { words: string[]; frequencyOptions?: number[] };
    const limits = data.frequencyOptions && data.frequencyOptions.length > 0
      ? data.frequencyOptions
      : [200, 1000, 2000, 10000, data.words.length].filter((value, index, arr) => value <= data.words.length && arr.indexOf(value) === index);
    const opts: DropdownOption[] = limits.map((limit) => {
      let text = limit >= 1000 ? `Top ${Math.round(limit / 1000)}k` : `Top ${limit}`;
      if (limit === data.words.length) text = `All ${limit.toLocaleString()}`;
      return { text, value: String(limit) };
    });
    const selected = limits.includes(selectedLimit) ? String(selectedLimit) : String(limits.find(v => v >= selectedLimit) || limits[limits.length - 1]);
    frequencyInput.replaceChildren(...opts.map(o=>new Option(o.text,o.value)));
    dd.setOptions(opts, selected);
  } catch {
    console.error('Frequency options error');
  }
}

const gameStage = document.getElementById('game') as HTMLElement;
const wpmInput = document.getElementById('wpm') as HTMLSelectElement;
const modeInput = document.getElementById('mode') as HTMLSelectElement;
const languageInput = document.getElementById('language') as HTMLSelectElement;
const frequencyInput = document.getElementById('frequency-limit') as HTMLSelectElement;
const themeInput = document.getElementById('theme') as HTMLSelectElement;
const playerNameInput = document.getElementById('player-name') as HTMLInputElement;

Game.create(gameStage, undefined, 30, DEFAULT_LANGUAGE).then(async game => {
  const settingsMenu = document.getElementById('settings-menu')!;
  const safeResume = () => {
    if (settingsMenu.style.display === 'none') game.resumeGame();
  };

  const isLegacy = new URLSearchParams(window.location.search).get('pusher') === '3' || new URLSearchParams(window.location.search).get('pusher') === '4';
  // Frequency dropdown first (empty), so we have the controller for populateFrequencyLimits
  const freqDD = makeCustomDropdown(frequencyInput, [], '', (v) => {
    game.setFrequencyLimit(Number(v));
  }, () => game.pauseGame(), safeResume);

  const languageDD = await populateLanguages(languageInput, game.getLanguage(), (code) => {
    populateFrequencyLimits(frequencyInput, freqDD, code, game.getFrequencyLimit()).then(() => {
      const selectedLimit = Number(frequencyInput.value);
      if (Number.isFinite(selectedLimit)) {
        game.setFrequencyLimit(selectedLimit);
      }
      game.setLanguage(code);
    });
  }, () => game.pauseGame(), safeResume);
  await populateFrequencyLimits(frequencyInput, freqDD, game.getLanguage(), game.getFrequencyLimit());
  game.initialize();

  const modeDD = makeCustomDropdown(modeInput, [
    { text: 'Rage 🛈', value: 'rage', title: 'Typo increases word speed' },
    { text: 'Precision 🛈', value: 'precision', title: 'Word resets on typo' },
    { text: 'Fast 🛈', value: 'fast', title: 'Game continues despite typos' },
    { text: 'Arcade · Test', value: 'arcade', title: 'Combos, rare words, Fever and symbol bonuses. Local scores only.' },
  ], game.getMode(), (v) => {
    game.setMode(v as GameMode);
  }, () => game.pauseGame(), safeResume);

  // Restore semantic seed from previous session
  const savedSeedId = localStorage.getItem('semanticSeedId');
  const savedSeedWord = localStorage.getItem('semanticSeedWord');
  const savedSeedLang = localStorage.getItem('semanticSeedLang');
  if (savedSeedId && savedSeedWord && savedSeedLang) {
    game.setSemanticSeed(Number(savedSeedId), savedSeedWord, savedSeedLang);
  }

  const wpmOptions: DropdownOption[] = Array.from(wpmInput.options).map(opt => ({
    text: opt.text,
    value: opt.value,
    title: opt.title || undefined,
  }));
  const currentWpm = game.getWPM().toString();
  makeCustomDropdown(wpmInput, wpmOptions, currentWpm, (v) => {
    game.setWPM(Number(v));
  }, () => game.pauseGame(), safeResume);

  const themeOpts: DropdownOption[] = [
    ...THEME_OPTIONS.map(t => ({
      text: t.id === 'koi-rush' && !isLegacy ? 'KeyboardRage Jackpot' : t.label,
      value: t.id,
    })),
    { text: 'Custom YouTube', value: 'custom-youtube' },
  ];
  const themeDD = makeCustomDropdown(themeInput, themeOpts, game.getTheme(), () => {
    game.changeTheme();
    languageDD.setSelected(game.getLanguage(), true);
    modeDD.setSelected(game.getMode(), true);
    void populateFrequencyLimits(frequencyInput, freqDD, game.getLanguage(), game.getFrequencyLimit());
  }, () => game.pauseGame(), safeResume);

  // Custom YouTube URL input — extract ID on change, persist to localStorage
  const ytInput = document.getElementById('custom-youtube-url') as HTMLInputElement;
  if (ytInput) {
    // Restore saved URL
    const savedYtId = localStorage.getItem('customYoutubeId');
    if (savedYtId) {
      ytInput.value = `https://youtube.com/watch?v=${savedYtId}`;
    }
    ytInput.addEventListener('input', () => {
      const id = extractYouTubeId(ytInput.value);
      if (id) {
        localStorage.setItem('customYoutubeId', id);
        // Auto-switch to YouTube theme when a valid URL is pasted
        if (game.getTheme() !== 'custom-youtube') {
          themeDD.setSelected('custom-youtube');
        }
        game.changeTheme();
      } else if (ytInput.value.trim() === '') {
        localStorage.removeItem('customYoutubeId');
      }
    });
    ytInput.addEventListener('focus', () => game.pauseGame());
    ytInput.addEventListener('blur', safeResume);

    // Show/hide YT container based on current theme
    const ytContainer = document.getElementById('custom-yt-container');
    if (ytContainer) {
      ytContainer.style.display = game.getTheme() === 'custom-youtube' ? '' : 'none';
    }
  }

  playerNameInput.addEventListener('focus', () => game.pauseGame());
  playerNameInput.addEventListener('blur', safeResume);

  let playerName = localStorage.getItem('playerName');
  if (!playerName) {
    playerName = `Player${Math.floor(Math.random() * 1000000)}`;
    localStorage.setItem('playerName', playerName);
    game.setPlayerName(playerName);
  }
  playerNameInput.value = playerName;

  playerNameInput.addEventListener('change', () => {
    game.setPlayerName(playerNameInput.value);
    localStorage.setItem('playerName', playerNameInput.value);
  });
}).catch(error => {
  console.error('Failed to initialize KeyboardRage:', error);
});
