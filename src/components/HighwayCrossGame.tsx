'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';

/* =========================================================
   1. CONFIG, SKINS & TYPES
   ========================================================= */
type GameMode = 'endless' | 'levels' | 'timerush' | 'nightstorm';
type ScreenState = 'menu' | 'playing' | 'paused' | 'gameover' | 'levelwin';
type CamView = 'far' | 'close';
type OrientMode = 'portrait' | 'landscape';

interface SaveData {
  level: number;
  bestEndless: number;
  bestTimeRush: number;
  bestNightStorm: number;
  coins: number;
  unlockedSkins: string[];
  equippedSkin: string;
  sound: boolean;
  camView: CamView;
  orientation: OrientMode;
  showDpad: boolean;
}

interface SkinDef {
  id: string;
  name: string;
  cost: number;
  jacket: number;
  pants: number;
  cap: number;
  accent: number;
  grad: string;
}

const STORAGE_KEY = 'gamerkie_highway_cross_3d_next_v1';

const GAMERKIE_ADS = {
  enabled: false,
  rewardedAdUnit: '',
  isReady() {
    return Boolean(this.enabled && this.rewardedAdUnit);
  },
  showRewarded(onReward: () => void, onDismiss?: () => void) {
    if (!this.isReady()) {
      onDismiss?.();
      return;
    }
    const win = window as unknown as {
      gamerkieShowRewardedAd?: (unit: string, ok: () => void, fail?: () => void) => void;
    };
    if (typeof win.gamerkieShowRewardedAd === 'function') {
      win.gamerkieShowRewardedAd(this.rewardedAdUnit, onReward, onDismiss);
    } else {
      onReward();
    }
  },
};

const SKINS: SkinDef[] = [
  { id: 'street',  name: 'Street Runner', cost: 0,   jacket: 0x10b981, pants: 0x1e293b, cap: 0xf59e0b, accent: 0xffffff, grad: 'linear-gradient(135deg,#10b981,#f59e0b)' },
  { id: 'emerald', name: 'Emerald Pro',   cost: 120, jacket: 0x059669, pants: 0x064e3b, cap: 0x34d399, accent: 0xfde68a, grad: 'linear-gradient(135deg,#059669,#34d399)' },
  { id: 'gold',    name: 'Golden King',   cost: 280, jacket: 0xf59e0b, pants: 0x292524, cap: 0xfef08a, accent: 0x10b981, grad: 'linear-gradient(135deg,#fbbf24,#b45309)' },
  { id: 'crimson', name: 'Red Racer',     cost: 420, jacket: 0xdc2626, pants: 0x18181b, cap: 0xf87171, accent: 0xfef08a, grad: 'linear-gradient(135deg,#ef4444,#7f1d1d)' },
  { id: 'cyber',   name: 'Cyber Neon',    cost: 650, jacket: 0x0ea5e9, pants: 0x0f172a, cap: 0x22d3ee, accent: 0xf43f5e, grad: 'linear-gradient(135deg,#06b6d4,#6366f1)' },
];

const DEFAULT_SAVE: SaveData = {
  level: 1,
  bestEndless: 0,
  bestTimeRush: 0,
  bestNightStorm: 0,
  coins: 50,
  unlockedSkins: ['street'],
  equippedSkin: 'street',
  sound: true,
  camView: 'far',
  orientation: 'portrait',
  showDpad: false,
};

function readSave(): SaveData {
  if (typeof window === 'undefined') return { ...DEFAULT_SAVE };
  const isTouch = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, showDpad: isTouch, unlockedSkins: ['street'] };
    const p = JSON.parse(raw);
    return {
      ...DEFAULT_SAVE,
      showDpad: isTouch,
      ...p,
      unlockedSkins: Array.isArray(p.unlockedSkins) ? p.unlockedSkins : ['street'],
    };
  } catch {
    return { ...DEFAULT_SAVE, showDpad: isTouch, unlockedSkins: ['street'] };
  }
}

/* =========================================================
   2. WEB AUDIO SYNTH ENGINE
   ========================================================= */
class SoundEngine {
  private ctx: AudioContext | null = null;
  enabled = true;

  init() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq: number, endFreq: number, dur: number, type: OscillatorType = 'sine', vol = 0.13) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  hop() { this.tone(240, 440, 0.08, 'triangle', 0.12); }
  coin() {
    this.tone(880, 1320, 0.085, 'sine', 0.12);
    setTimeout(() => this.tone(1320, 1760, 0.12, 'sine', 0.11), 55);
  }
  timeOrb() {
    this.tone(520, 1040, 0.15, 'triangle', 0.14);
    setTimeout(() => this.tone(780, 1560, 0.16, 'sine', 0.12), 75);
  }
  nearMiss() { this.tone(620, 1180, 0.13, 'sawtooth', 0.075); }
  horn() {
    if (!this.enabled) return;
    this.tone(360, 355, 0.2, 'sawtooth', 0.065);
    this.tone(450, 445, 0.2, 'sawtooth', 0.055);
  }
  railBell() { this.tone(980, 960, 0.11, 'square', 0.05); }
  crash() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    this.tone(160, 38, 0.32, 'sawtooth', 0.2);
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.24);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const noise = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    noise.buffer = buf;
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    noise.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(t);
  }
  win() {
    [523, 659, 784, 1046].forEach((n, idx) =>
      setTimeout(() => this.tone(n, n * 1.01, 0.17, 'triangle', 0.13), idx * 90)
    );
  }
  dispose() {
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
  }
}

/* =========================================================
   3. HIGH-RES BAKED ROAD TEXTURES (LOW DRAW CALLS = 60 FPS)
   ========================================================= */
function makeRoadTexture(
  opts: {
    base: string;
    grainMin: number;
    edgeColor: string;
    dashColor: string;
    studColor: string;
    variant: 'dash' | 'edge' | 'zebra';
  },
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = opts.base;
  ctx.fillRect(0, 0, 512, 256);

  // Asphalt micro-grain
  for (let i = 0; i < 4800; i++) {
    const v = opts.grainMin + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }

  // Dual tire wear tracks
  ctx.fillStyle = 'rgba(8, 12, 18, 0.24)';
  ctx.fillRect(0, 48, 512, 44);
  ctx.fillRect(0, 164, 512, 44);

  // Center sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(0, 108, 512, 40);

  if (opts.variant === 'dash') {
    ctx.fillStyle = opts.dashColor;
    ctx.fillRect(24, 240, 180, 16);
    ctx.fillRect(280, 240, 180, 16);
  } else if (opts.variant === 'edge') {
    ctx.fillStyle = opts.edgeColor;
    ctx.fillRect(0, 238, 512, 14);
    ctx.fillStyle = opts.studColor;
    for (let x = 32; x < 512; x += 128) {
      ctx.fillRect(x, 232, 18, 10);
    }
  } else {
    // Bold city zebra crosswalk baked onto texture
    ctx.fillStyle = '#f8fafc';
    for (let x = 20; x < 512; x += 64) {
      ctx.fillRect(x, 34, 34, 188);
    }
    ctx.fillStyle = opts.edgeColor;
    ctx.fillRect(0, 242, 512, 12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(10, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeGrassTexture(base: string, r: number, g: number, b: number, anisotropy: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3000; i++) {
    const n = Math.floor(Math.random() * 36) - 14;
    ctx.fillStyle = `rgb(${Math.max(10, r + n)},${Math.max(10, g + n)},${Math.max(10, b + n)})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 5);
  }
  ctx.fillStyle = 'rgba(226, 232, 240, 0.6)';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 238, 256, 18);
  ctx.fillStyle = 'rgba(51, 65, 85, 0.35)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 2, 18);
    ctx.fillRect(x, 238, 2, 18);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(10, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeRailTexture(anisotropy: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#57524b';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 4500; i++) {
    const v = 64 + Math.floor(Math.random() * 54);
    ctx.fillStyle = `rgb(${v + 4},${v + 1},${v - 4})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 3, 3);
  }
  // Baked wooden railway sleepers (saves 40 draw calls per rail row!)
  for (let x = 10; x < 512; x += 46) {
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(x, 28, 22, 200);
    ctx.fillStyle = '#3f2614';
    ctx.fillRect(x + 18, 28, 4, 200);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeFinishTexture(anisotropy: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

/* =========================================================
   4. MAIN REACT COMPONENT
   ========================================================= */
export default function HighwayCrossGame() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [save, setSave] = useState<SaveData>(() => readSave());
  const saveRef = useRef<SaveData>(save);

  const [screen, setScreen] = useState<ScreenState>('menu');
  const [mode, setMode] = useState<GameMode>('endless');
  const [showSkins, setShowSkins] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [isLandscapeView, setIsLandscapeView] = useState(false);

  const [hudData, setHudData] = useState({
    score: 0,
    targetRows: 22,
    timeLeft: 25,
    runCoins: 0,
    best: 0,
    endReason: '',
    revivedOnce: false,
  });

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Imperative bridge into Three.js engine
  const engineRef = useRef<{
    startRun: (m: GameMode) => void;
    previewMode: (m: GameMode) => void;
    queueMove: (dx: number, dz: number) => void;
    pauseGame: () => void;
    resumeGame: () => void;
    returnHome: () => void;
    revive: () => void;
    rebuildSkin: (skinId: string) => void;
    syncSound: (on: boolean) => void;
  } | null>(null);

  const persist = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave(prev => {
      const next = updater(prev);
      saveRef.current = next;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastVisible(false), 1400);
  }, []);

  const enterFullscreenAndLock = useCallback(async (orient: OrientMode) => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {}
    try {
      const scr = screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } };
      if (scr.orientation?.lock) {
        await scr.orientation.lock(orient === 'landscape' ? 'landscape-primary' : 'portrait-primary');
      }
    } catch {}
  }, []);

  // Lock body scroll when fullscreen stage is active
  useEffect(() => {
    document.body.classList.toggle('game-fullscreen-active', !minimized);
    return () => {
      document.body.classList.remove('game-fullscreen-active');
    };
  }, [minimized]);

  /* =========================================================
     5. THREE.JS ULTRA-SMOOTH ENGINE LIFECYCLE
     ========================================================= */
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const sfx = new SoundEngine();
    sfx.enabled = saveRef.current.sound;

    // Scene & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7dd3fc);
    scene.fog = new THREE.Fog(0x7dd3fc, 54, 150);

    const camera = new THREE.PerspectiveCamera(
      54,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      190
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Lights
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.92);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
    dirLight.position.set(18, 32, 18);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 4;
    dirLight.shadow.camera.far = 110;
    dirLight.shadow.camera.left = -32;
    dirLight.shadow.camera.right = 32;
    dirLight.shadow.camera.top = 32;
    dirLight.shadow.camera.bottom = -32;
    dirLight.shadow.bias = -0.0008;
    scene.add(dirLight);
    scene.add(dirLight.target);

    /* ---------- SHARED GEOMETRY & MATERIAL REGISTRY (ZERO LEAKS) ---------- */
    const TILE = 2.6;
    const MIN_X = -6;
    const MAX_X = 6;
    const ROW_WIDTH = 62;
    const GRASS_Y = 0.12;

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(obj: T): T => {
      disposables.push(obj);
      return obj;
    };

    const makeThemePack = (
      base: string,
      grainMin: number,
      edgeColor: string,
      dashColor: string,
      studColor: string,
      grassHex: string,
      gR: number,
      gG: number,
      gB: number,
      curbHex: number,
      emissiveRoad = 0x000000,
      emissiveRoadInt = 0,
      emissiveGrass = 0x000000,
      emissiveGrassInt = 0
    ) => ({
      roadDash: track(
        new THREE.MeshLambertMaterial({
          map: track(makeRoadTexture({ base, grainMin, edgeColor, dashColor, studColor, variant: 'dash' }, maxAniso)),
          emissive: emissiveRoad,
          emissiveIntensity: emissiveRoadInt,
        })
      ),
      roadEdge: track(
        new THREE.MeshLambertMaterial({
          map: track(makeRoadTexture({ base, grainMin, edgeColor, dashColor, studColor, variant: 'edge' }, maxAniso)),
          emissive: emissiveRoad,
          emissiveIntensity: emissiveRoadInt,
        })
      ),
      roadZebra: track(
        new THREE.MeshLambertMaterial({
          map: track(makeRoadTexture({ base, grainMin, edgeColor, dashColor, studColor, variant: 'zebra' }, maxAniso)),
          emissive: emissiveRoad,
          emissiveIntensity: emissiveRoadInt,
        })
      ),
      grass: track(
        new THREE.MeshLambertMaterial({
          map: track(makeGrassTexture(grassHex, gR, gG, gB, maxAniso)),
          emissive: emissiveGrass,
          emissiveIntensity: emissiveGrassInt,
        })
      ),
      curb: track(
        new THREE.MeshLambertMaterial({
          color: curbHex,
          emissive: emissiveRoad ? 0x334155 : 0x000000,
          emissiveIntensity: emissiveRoad ? 0.45 : 0,
        })
      ),
    });

    const THEMES = {
      endless:    makeThemePack('#384152', 46, '#facc15', '#f8fafc', '#fbbf24', '#347a46', 48, 128, 66, 0xdbe4ee),
      levels:     makeThemePack('#3b4252', 52, '#f8fafc', '#fef08a', '#34d399', '#2f7d57', 40, 126, 86, 0xe2e8f0),
      timerush:   makeThemePack('#403c4a', 54, '#fb923c', '#ffffff', '#34d399', '#4d7c3f', 78, 124, 58, 0xf97316),
      nightstorm: makeThemePack('#2b3648', 40, '#38bdf8', '#fef08a', '#f59e0b', '#1f4d3a', 26, 78, 56, 0x94a3b8, 0x182438, 0.78, 0x0b221a, 0.62),
    };

    const MAT = {
      railGround: track(new THREE.MeshLambertMaterial({ map: track(makeRailTexture(maxAniso)), emissive: 0x151311, emissiveIntensity: 0.25 })),
      finish:     track(new THREE.MeshLambertMaterial({ map: track(makeFinishTexture(maxAniso)), emissive: 0x161616, emissiveIntensity: 0.22 })),
      railMetal:  track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.3 })),
      wood:       track(new THREE.MeshLambertMaterial({ color: 0x6b4423 })),
      tire:       track(new THREE.MeshLambertMaterial({ color: 0x111827 })),
      rim:        track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 })),
      glass:      track(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.15 })),
      headlight:  track(new THREE.MeshBasicMaterial({ color: 0xfef9c3 })),
      taillight:  track(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
      gold:       track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.65, roughness: 0.25, emissive: 0x78350f, emissiveIntensity: 0.35 })),
      timeOrb:    track(new THREE.MeshStandardMaterial({ color: 0x34d399, metalness: 0.25, roughness: 0.15, emissive: 0x10b981, emissiveIntensity: 0.75 })),
      beam:       track(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide })),
      guardrail:  track(new THREE.MeshLambertMaterial({ color: 0xcbd5e1, emissive: 0x1e293b, emissiveIntensity: 0.2 })),
      policeWhite:track(new THREE.MeshLambertMaterial({ color: 0xf8fafc })),
      sirenRed:   track(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
      sirenBlue:  track(new THREE.MeshBasicMaterial({ color: 0x3b82f6 })),
      warnOff:    track(new THREE.MeshBasicMaterial({ color: 0x450a0a })),
      warnOn:     track(new THREE.MeshBasicMaterial({ color: 0xff1e1e })),
      truckCargo: track(new THREE.MeshLambertMaterial({ color: 0xf1f5f9 })),
      busAmber:   track(new THREE.MeshLambertMaterial({ color: 0xf59e0b })),
      busSky:     track(new THREE.MeshLambertMaterial({ color: 0x0ea5e9 })),
      trainBody:  track(new THREE.MeshLambertMaterial({ color: 0x047857 })),
      trainStripe:track(new THREE.MeshLambertMaterial({ color: 0xf59e0b })),
      trainWin:   track(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
      treeDay1:   track(new THREE.MeshLambertMaterial({ color: 0x15803d })),
      treeDay2:   track(new THREE.MeshLambertMaterial({ color: 0x22c55e })),
      treeNight1: track(new THREE.MeshLambertMaterial({ color: 0x166534 })),
      treeNight2: track(new THREE.MeshLambertMaterial({ color: 0x15803d })),
      rock:       track(new THREE.MeshLambertMaterial({ color: 0x64748b })),
      bollard:    track(new THREE.MeshLambertMaterial({ color: 0x334155 })),
      bollardBand:track(new THREE.MeshBasicMaterial({ color: 0xfacc15 })),
      lampPole:   track(new THREE.MeshLambertMaterial({ color: 0x475569 })),
      lampBulbDay:track(new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })),
      lampGlow:   track(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide })),
      lampPool:   track(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.18, depthWrite: false })),
      archPillar: track(new THREE.MeshLambertMaterial({ color: 0x059669 })),
      archTrim:   track(new THREE.MeshBasicMaterial({ color: 0x34d399 })),
      skinTone:   track(new THREE.MeshLambertMaterial({ color: 0xf1c27d })),
    };

    const CAR_PALETTE = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xf1f5f9, 0x8b5cf6, 0xf97316, 0x06b6d4, 0xe11d48];
    const CAR_MATS_DAY = CAR_PALETTE.map(c => track(new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.38 })));
    const CAR_MATS_NIGHT = CAR_PALETTE.map(c => track(new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.38, emissive: c, emissiveIntensity: 0.18 })));
    const POLICE_BODY_MAT = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.35, roughness: 0.38 }));

    const GEO = {
      roadGround:  track(new THREE.BoxGeometry(ROW_WIDTH, 0.5, TILE)),
      grassGround: track(new THREE.BoxGeometry(ROW_WIDTH, 0.5 + GRASS_Y, TILE)),
      curbStrip:   track(new THREE.BoxGeometry(ROW_WIDTH, 0.14, 0.22)),
      guardBar:    track(new THREE.BoxGeometry(0.16, 0.24, TILE)),
      guardPost:   track(new THREE.BoxGeometry(0.14, 0.65, 0.14)),
      railSteel:   track(new THREE.BoxGeometry(ROW_WIDTH, 0.14, 0.12)),
      warnPole:    track(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8)),
      warnBulb:    track(new THREE.SphereGeometry(0.22, 8, 8)),
      wheel:       track(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10).rotateX(Math.PI / 2)),
      rim:         track(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 8).rotateX(Math.PI / 2)),
      lightBox:    track(new THREE.BoxGeometry(0.08, 0.2, 0.32)),
      beamCone:    track(new THREE.ConeGeometry(1.15, 4.8, 10, 1, true)),
      trainBeam:   track(new THREE.ConeGeometry(1.6, 7.5, 10, 1, true)),
      sedanBase:   track(new THREE.BoxGeometry(3.2, 0.68, 1.56)),
      sedanCab:    track(new THREE.BoxGeometry(1.7, 0.56, 1.38)),
      sedanGlass:  track(new THREE.BoxGeometry(1.76, 0.42, 1.41)),
      sirenBox:    track(new THREE.BoxGeometry(0.28, 0.16, 0.42)),
      sportsBase:  track(new THREE.BoxGeometry(3.3, 0.52, 1.64)),
      sportsCab:   track(new THREE.BoxGeometry(1.5, 0.44, 1.32)),
      sportsWing:  track(new THREE.BoxGeometry(0.26, 0.12, 1.58)),
      suvBase:     track(new THREE.BoxGeometry(3.6, 0.78, 1.72)),
      suvCab:      track(new THREE.BoxGeometry(2.35, 0.68, 1.6)),
      suvGlass:    track(new THREE.BoxGeometry(2.4, 0.48, 1.64)),
      truckCab:    track(new THREE.BoxGeometry(1.55, 1.55, 1.8)),
      truckWind:   track(new THREE.BoxGeometry(0.15, 0.65, 1.62)),
      truckCargo:  track(new THREE.BoxGeometry(3.85, 1.95, 1.9)),
      truckStripe: track(new THREE.BoxGeometry(3.88, 0.28, 1.93)),
      busBody:     track(new THREE.BoxGeometry(6.2, 1.95, 1.92)),
      busWin:      track(new THREE.BoxGeometry(5.6, 0.65, 1.96)),
      trainCar:    track(new THREE.BoxGeometry(7.4, 2.35, 2.1)),
      trainStripe: track(new THREE.BoxGeometry(7.44, 0.26, 2.14)),
      trainWin:    track(new THREE.BoxGeometry(6.3, 0.65, 2.15)),
      trainHl:     track(new THREE.BoxGeometry(0.15, 0.42, 0.9)),
      treeTrunk:   track(new THREE.CylinderGeometry(0.18, 0.28, 1.1, 7)),
      treeCone1:   track(new THREE.ConeGeometry(0.95, 1.5, 7)),
      treeCone2:   track(new THREE.ConeGeometry(0.72, 1.25, 7)),
      rock:        track(new THREE.DodecahedronGeometry(0.62, 0)),
      bollardPost: track(new THREE.CylinderGeometry(0.14, 0.16, 0.85, 8)),
      bollardBand: track(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8)),
      lampPole:    track(new THREE.CylinderGeometry(0.08, 0.11, 4.0, 8)),
      lampArm:     track(new THREE.BoxGeometry(1.0, 0.09, 0.09)),
      lampBulb:    track(new THREE.BoxGeometry(0.42, 0.14, 0.24)),
      lampGlow:    track(new THREE.ConeGeometry(2.1, 3.9, 10, 1, true)),
      lampPool:    track(new THREE.CircleGeometry(1.9, 12)),
      archPillar:  track(new THREE.BoxGeometry(0.6, 4.6, 0.6)),
      archTop:     track(new THREE.BoxGeometry(11.6, 0.9, 0.72)),
      archTrim:    track(new THREE.BoxGeometry(11.7, 0.16, 0.76)),
      coin:        track(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 14).rotateX(Math.PI / 2)),
      orb:         track(new THREE.OctahedronGeometry(0.42, 0)),
      part:        track(new THREE.BoxGeometry(0.18, 0.18, 0.18)),
    };

    /* ---------- PRE-ALLOCATED PARTICLE POOL (ZERO ALLOCATION AT RUNTIME) ---------- */
    interface PoolParticle {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      active: boolean;
      vx: number;
      vy: number;
      vz: number;
      life: number;
    }
    const particlePool: PoolParticle[] = [];
    for (let i = 0; i < 48; i++) {
      const mat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const mesh = new THREE.Mesh(GEO.part, mat);
      mesh.visible = false;
      scene.add(mesh);
      particlePool.push({ mesh, mat, active: false, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    function spawnParticles(x: number, y: number, z: number, colorHex: number, count = 10, speed = 5) {
      let spawned = 0;
      for (let i = 0; i < particlePool.length && spawned < count; i++) {
        const p = particlePool[i];
        if (!p.active) {
          p.active = true;
          p.mat.color.setHex(colorHex);
          p.mesh.position.set(x, y, z);
          p.mesh.scale.setScalar(1);
          p.mesh.visible = true;
          p.vx = (Math.random() - 0.5) * speed;
          p.vy = Math.random() * speed * 0.9 + 1.5;
          p.vz = (Math.random() - 0.5) * speed;
          p.life = 0.42 + Math.random() * 0.32;
          spawned++;
        }
      }
    }

    /* ---------- RAIN SYSTEM ---------- */
    const rainCount = 600;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 46;
      rainPos[i * 3 + 1] = Math.random() * 26;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 46;
    }
    const rainGeo = track(new THREE.BufferGeometry());
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = track(new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.16, transparent: true, opacity: 0.55 }));
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    /* ---------- 3D MODEL FACTORIES (USING CACHED GEOS/MATS) ---------- */
    const skinMatCache = new Map<string, { jacket: THREE.Material; pants: THREE.Material; cap: THREE.Material; shoe: THREE.Material }>();
    SKINS.forEach(sk => {
      skinMatCache.set(sk.id, {
        jacket: track(new THREE.MeshLambertMaterial({ color: sk.jacket })),
        pants:  track(new THREE.MeshLambertMaterial({ color: sk.pants })),
        cap:    track(new THREE.MeshLambertMaterial({ color: sk.cap })),
        shoe:   track(new THREE.MeshLambertMaterial({ color: sk.accent })),
      });
    });

    const pGeos = {
      leg: track(new THREE.BoxGeometry(0.24, 0.62, 0.26)),
      shoe: track(new THREE.BoxGeometry(0.26, 0.15, 0.38)),
      torso: track(new THREE.BoxGeometry(0.7, 0.76, 0.42)),
      pack: track(new THREE.BoxGeometry(0.46, 0.52, 0.22)),
      arm: track(new THREE.BoxGeometry(0.2, 0.58, 0.22)),
      head: track(new THREE.BoxGeometry(0.48, 0.46, 0.48)),
      cap: track(new THREE.BoxGeometry(0.52, 0.18, 0.52)),
      visor: track(new THREE.BoxGeometry(0.46, 0.06, 0.24)),
    };

    function buildPlayerMesh(skinId: string) {
      const m = skinMatCache.get(skinId) || skinMatCache.get('street')!;
      const root = new THREE.Group();

      const legL = new THREE.Group();
      legL.position.set(-0.2, 0.65, 0);
      const legMeshL = new THREE.Mesh(pGeos.leg, m.pants);
      legMeshL.position.y = -0.3;
      legMeshL.castShadow = true;
      const shoeL = new THREE.Mesh(pGeos.shoe, m.shoe);
      shoeL.position.set(0, -0.58, -0.05);
      shoeL.castShadow = true;
      legL.add(legMeshL, shoeL);

      const legR = legL.clone();
      legR.position.x = 0.2;

      const torso = new THREE.Mesh(pGeos.torso, m.jacket);
      torso.position.y = 1.03;
      torso.castShadow = true;

      const pack = new THREE.Mesh(pGeos.pack, m.cap);
      pack.position.set(0, 1.05, 0.28);
      pack.castShadow = true;

      const armL = new THREE.Group();
      armL.position.set(-0.46, 1.32, 0);
      const armMeshL = new THREE.Mesh(pGeos.arm, m.jacket);
      armMeshL.position.y = -0.26;
      armMeshL.castShadow = true;
      armL.add(armMeshL);

      const armR = armL.clone();
      armR.position.x = 0.46;

      const head = new THREE.Mesh(pGeos.head, MAT.skinTone);
      head.position.y = 1.66;
      head.castShadow = true;

      const cap = new THREE.Mesh(pGeos.cap, m.cap);
      cap.position.y = 1.92;
      cap.castShadow = true;

      const visor = new THREE.Mesh(pGeos.visor, m.cap);
      visor.position.set(0, 1.86, -0.32);

      root.add(legL, legR, torso, pack, armL, armR, head, cap, visor);
      root.userData = { legL, legR, armL, armR };
      return root;
    }

    function addWheels(group: THREE.Group, xs: number[], zHalf: number) {
      xs.forEach(x => {
        [-zHalf, zHalf].forEach(z => {
          const w = new THREE.Mesh(GEO.wheel, MAT.tire);
          w.position.set(x, 0.36, z);
          const r = new THREE.Mesh(GEO.rim, MAT.rim);
          r.position.set(x, 0.36, z);
          group.add(w, r);
        });
      });
    }

    function addLights(group: THREE.Group, halfLen: number, width: number, yPos: number, isNight: boolean) {
      const hlL = new THREE.Mesh(GEO.lightBox, MAT.headlight);
      hlL.position.set(halfLen + 0.02, yPos, -width * 0.33);
      const hlR = hlL.clone();
      hlR.position.z = width * 0.33;
      const tlL = new THREE.Mesh(GEO.lightBox, MAT.taillight);
      tlL.position.set(-halfLen - 0.02, yPos, -width * 0.33);
      const tlR = tlL.clone();
      tlR.position.z = width * 0.33;
      group.add(hlL, hlR, tlL, tlR);

      if (isNight) {
        const beam = new THREE.Mesh(GEO.beamCone, MAT.beam);
        beam.rotation.z = Math.PI / 2;
        beam.position.set(halfLen + 2.4, yPos - 0.14, 0);
        group.add(beam);
      }
    }

    function createVehicle(type: string, isNight: boolean) {
      const g = new THREE.Group();
      const palette = isNight ? CAR_MATS_NIGHT : CAR_MATS_DAY;
      const bodyMat = type === 'police' ? POLICE_BODY_MAT : palette[Math.floor(Math.random() * palette.length)];
      let length = 3.2;

      if (type === 'sedan' || type === 'police') {
        length = 3.2;
        const base = new THREE.Mesh(GEO.sedanBase, bodyMat);
        base.position.y = 0.68; base.castShadow = true;
        const cab = new THREE.Mesh(GEO.sedanCab, type === 'police' ? MAT.policeWhite : bodyMat);
        cab.position.set(-0.15, 1.24, 0); cab.castShadow = true;
        const glass = new THREE.Mesh(GEO.sedanGlass, MAT.glass);
        glass.position.set(-0.15, 1.22, 0);
        g.add(base, cab, glass);
        addWheels(g, [-0.95, 0.95], 0.78);
        addLights(g, 1.6, 1.56, 0.68, isNight);
        if (type === 'police') {
          const rBar = new THREE.Mesh(GEO.sirenBox, MAT.sirenRed);
          rBar.position.set(-0.1, 1.6, -0.25);
          const bBar = new THREE.Mesh(GEO.sirenBox, MAT.sirenBlue);
          bBar.position.set(-0.1, 1.6, 0.25);
          g.add(rBar, bBar);
          g.userData.siren = [rBar, bBar];
        }
      } else if (type === 'sports') {
        length = 3.3;
        const base = new THREE.Mesh(GEO.sportsBase, bodyMat);
        base.position.y = 0.56; base.castShadow = true;
        const cab = new THREE.Mesh(GEO.sportsCab, MAT.glass);
        cab.position.set(-0.2, 1.0, 0);
        const wing = new THREE.Mesh(GEO.sportsWing, bodyMat);
        wing.position.set(-1.45, 1.0, 0);
        g.add(base, cab, wing);
        addWheels(g, [-1.0, 1.0], 0.82);
        addLights(g, 1.65, 1.64, 0.58, isNight);
      } else if (type === 'suv') {
        length = 3.6;
        const base = new THREE.Mesh(GEO.suvBase, bodyMat);
        base.position.y = 0.74; base.castShadow = true;
        const cab = new THREE.Mesh(GEO.suvCab, bodyMat);
        cab.position.set(-0.32, 1.42, 0); cab.castShadow = true;
        const glass = new THREE.Mesh(GEO.suvGlass, MAT.glass);
        glass.position.set(-0.32, 1.42, 0);
        g.add(base, cab, glass);
        addWheels(g, [-1.1, 1.1], 0.86);
        addLights(g, 1.8, 1.72, 0.78, isNight);
      } else if (type === 'truck') {
        length = 5.6;
        const cab = new THREE.Mesh(GEO.truckCab, bodyMat);
        cab.position.set(1.9, 1.15, 0); cab.castShadow = true;
        const wind = new THREE.Mesh(GEO.truckWind, MAT.glass);
        wind.position.set(2.65, 1.42, 0);
        const cargo = new THREE.Mesh(GEO.truckCargo, MAT.truckCargo);
        cargo.position.set(-0.9, 1.42, 0); cargo.castShadow = true;
        const stripe = new THREE.Mesh(GEO.truckStripe, bodyMat);
        stripe.position.set(-0.9, 1.35, 0);
        g.add(cab, wind, cargo, stripe);
        addWheels(g, [-2.1, -1.1, 1.9], 0.94);
        addLights(g, 2.7, 1.8, 0.72, isNight);
      } else {
        length = 6.2;
        const body = new THREE.Mesh(GEO.busBody, Math.random() < 0.5 ? MAT.busAmber : MAT.busSky);
        body.position.y = 1.35; body.castShadow = true;
        const wins = new THREE.Mesh(GEO.busWin, MAT.glass);
        wins.position.y = 1.68;
        g.add(body, wins);
        addWheels(g, [-2.0, 2.0], 0.96);
        addLights(g, 3.1, 1.92, 0.72, isNight);
      }
      g.userData.length = length;
      return g;
    }

    function createTrain() {
      const g = new THREE.Group();
      const carCount = 3, carLen = 7.4;
      for (let i = 0; i < carCount; i++) {
        const xOff = (carCount - 1) * 0.5 * (carLen + 0.5) - i * (carLen + 0.5);
        const car = new THREE.Mesh(GEO.trainCar, MAT.trainBody);
        car.position.set(xOff, 1.48, 0); car.castShadow = true;
        const stripe = new THREE.Mesh(GEO.trainStripe, MAT.trainStripe);
        stripe.position.set(xOff, 1.05, 0);
        const wins = new THREE.Mesh(GEO.trainWin, MAT.trainWin);
        wins.position.set(xOff, 1.82, 0);
        g.add(car, stripe, wins);
      }
      const frontX = (carCount - 1) * 0.5 * (carLen + 0.5) + carLen * 0.5 + 0.05;
      const hl = new THREE.Mesh(GEO.trainHl, MAT.headlight);
      hl.position.set(frontX, 1.15, 0);
      const beam = new THREE.Mesh(GEO.trainBeam, MAT.beam);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(frontX + 3.7, 1.0, 0);
      g.add(hl, beam);
      g.userData.length = carCount * (carLen + 0.5);
      return g;
    }

    function createTree(isNight: boolean) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(GEO.treeTrunk, MAT.wood);
      trunk.position.y = 0.55; trunk.castShadow = true;
      const f1 = new THREE.Mesh(GEO.treeCone1, isNight ? MAT.treeNight1 : MAT.treeDay1);
      f1.position.y = 1.65; f1.castShadow = true;
      const f2 = new THREE.Mesh(GEO.treeCone2, isNight ? MAT.treeNight2 : MAT.treeDay2);
      f2.position.y = 2.5;
      g.add(trunk, f1, f2);
      return g;
    }

    function createLamp(isNight: boolean) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(GEO.lampPole, MAT.lampPole);
      pole.position.y = 2.0;
      const arm = new THREE.Mesh(GEO.lampArm, MAT.lampPole);
      arm.position.set(0.45, 3.95, 0);
      const bulb = new THREE.Mesh(GEO.lampBulb, isNight ? MAT.trainWin : MAT.lampBulbDay);
      bulb.position.set(0.85, 3.88, 0);
      g.add(pole, arm, bulb);
      if (isNight) {
        const glow = new THREE.Mesh(GEO.lampGlow, MAT.lampGlow);
        glow.position.set(0.85, 1.95, 0);
        const pool = new THREE.Mesh(GEO.lampPool, MAT.lampPool);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(0.85, 0.04, 0);
        g.add(glow, pool);
      }
      return g;
    }

    function createFinishArch() {
      const g = new THREE.Group();
      const lP = new THREE.Mesh(GEO.archPillar, MAT.archPillar);
      lP.position.set(-5.4, 2.3, 0); lP.castShadow = true;
      const rP = lP.clone(); rP.position.x = 5.4;
      const top = new THREE.Mesh(GEO.archTop, MAT.gold);
      top.position.set(0, 4.5, 0); top.castShadow = true;
      const trim = new THREE.Mesh(GEO.archTrim, MAT.archTrim);
      trim.position.set(0, 4.05, 0);
      g.add(lP, rP, top, trim);
      return g;
    }

    /* ---------- ENGINE MUTABLE STATE ---------- */
    interface RowData {
      index: number;
      type: 'grass' | 'road' | 'rail' | 'finish';
      group: THREE.Group;
      blocked: Set<number>;
      vehicles: Array<{ mesh: THREE.Group; halfLen: number; honked: boolean }>;
      pickups: Array<{ type: 'coin' | 'time'; gx: number; baseY: number; mesh: THREE.Mesh; collected: boolean }>;
      dir: number;
      speed: number;
      train: { mesh: THREE.Group; halfLen: number } | null;
      trainTimer: number;
      trainState: 'idle' | 'warning' | 'passing';
      warnLights: THREE.Mesh[];
      nearMissAwarded: boolean;
    }

    const st = {
      screen: 'menu' as ScreenState,
      mode: 'endless' as GameMode,
      rows: new Map<number, RowData>(),
      maxGeneratedRow: -6,
      targetRows: 0,
      score: 0,
      runCoins: 0,
      timeLeft: 25,
      combo: 0,
      revivedOnce: false,
      shake: 0,
      gridX: 0,
      row: 0,
      moving: false,
      moveTime: 0,
      moveDuration: 0.132,
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      facingY: 0,
      inputQueue: [] as Array<{ dx: number; dz: number }>,
    };

    let pendingOverlayTimeout: ReturnType<typeof setTimeout> | null = null;
    const clearPendingTimeout = () => {
      if (pendingOverlayTimeout) {
        clearTimeout(pendingOverlayTimeout);
        pendingOverlayTimeout = null;
      }
    };

    let playerMesh = buildPlayerMesh(saveRef.current.equippedSkin);
    scene.add(playerMesh);

    const getRowY = (rIdx: number) => {
      const rd = st.rows.get(rIdx);
      return !rd || rd.type === 'grass' || rd.type === 'finish' ? GRASS_Y : 0;
    };

    const getBestForMode = (m: GameMode) => {
      const sv = saveRef.current;
      if (m === 'endless') return sv.bestEndless;
      if (m === 'timerush') return sv.bestTimeRush;
      if (m === 'nightstorm') return sv.bestNightStorm;
      return sv.level;
    };

    const syncHudToReact = (endReason = '') => {
      setHudData({
        score: st.score,
        targetRows: st.targetRows,
        timeLeft: st.timeLeft,
        runCoins: st.runCoins,
        best: Math.max(st.score, getBestForMode(st.mode)),
        endReason,
        revivedOnce: st.revivedOnce,
      });
    };

    function applyAtmosphere(m: GameMode, progress = 0) {
      const isNight = m === 'nightstorm';
      rainPoints.visible = isNight;

      if (isNight) {
        scene.background = new THREE.Color(0x0b172a);
        (scene.fog as THREE.Fog).color.setHex(0x0b172a);
        (scene.fog as THREE.Fog).near = 54;
        (scene.fog as THREE.Fog).far = 152;
        hemiLight.color.setHex(0x60a5fa);
        hemiLight.groundColor.setHex(0x1e293b);
        hemiLight.intensity = 0.74;
        dirLight.color.setHex(0xbfdbfe);
        dirLight.intensity = 0.7;
        return;
      }
      if (m === 'timerush') {
        scene.background = new THREE.Color(0xf97316);
        (scene.fog as THREE.Fog).color.setHex(0xfb923c);
        (scene.fog as THREE.Fog).near = 56;
        (scene.fog as THREE.Fog).far = 155;
        hemiLight.color.setHex(0xffedd5);
        hemiLight.groundColor.setHex(0x431407);
        hemiLight.intensity = 0.88;
        dirLight.color.setHex(0xfef3c7);
        dirLight.intensity = 1.05;
        return;
      }
      if (m === 'levels') {
        scene.background = new THREE.Color(0x60a5fa);
        (scene.fog as THREE.Fog).color.setHex(0x93c5fd);
        (scene.fog as THREE.Fog).near = 58;
        (scene.fog as THREE.Fog).far = 158;
        hemiLight.color.setHex(0xf0f9ff);
        hemiLight.groundColor.setHex(0x1e3a2f);
        hemiLight.intensity = 0.94;
        dirLight.color.setHex(0xfffbeb);
        dirLight.intensity = 1.08;
        return;
      }

      const cycle = (progress % 90) / 90;
      const col = new THREE.Color();
      if (cycle < 0.5) {
        col.lerpColors(new THREE.Color(0x7dd3fc), new THREE.Color(0xfb923c), cycle * 2);
        dirLight.intensity = 1.08 - cycle * 0.16;
        hemiLight.intensity = 0.92 - cycle * 0.1;
      } else {
        col.lerpColors(new THREE.Color(0xfb923c), new THREE.Color(0x3b4883), (cycle - 0.5) * 1.4);
        dirLight.intensity = 0.9;
        hemiLight.intensity = 0.8;
      }
      scene.background = col;
      (scene.fog as THREE.Fog).color.copy(col);
      (scene.fog as THREE.Fog).near = 56;
      (scene.fog as THREE.Fog).far = 155;
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x1e3a2f);
      dirLight.color.setHex(0xfffbeb);
    }

    function clearWorld() {
      st.rows.forEach(r => scene.remove(r.group));
      st.rows.clear();
      particlePool.forEach(p => {
        p.active = false;
        p.mesh.visible = false;
      });
      st.maxGeneratedRow = -6;
    }

    function decideRowType(rowIndex: number): RowData['type'] {
      if (rowIndex <= 1) return 'grass';
      if (st.mode === 'levels') {
        if (st.targetRows > 0 && rowIndex === st.targetRows) return 'finish';
        if (st.targetRows > 0 && rowIndex > st.targetRows) return 'grass';
      }
      let hazardStreak = 0;
      for (let i = 1; i <= 5; i++) {
        const prev = st.rows.get(rowIndex - i);
        if (prev && (prev.type === 'road' || prev.type === 'rail')) hazardStreak++;
        else break;
      }
      if (hazardStreak >= 4) return 'grass';

      const prev = st.rows.get(rowIndex - 1);
      const diff = Math.min(1, (rowIndex + (st.mode === 'levels' ? saveRef.current.level * 5 : 0)) / 85);

      if (prev && prev.type === 'grass') {
        if (Math.random() < 0.14 + diff * 0.08 && rowIndex > 5) return 'rail';
        return 'road';
      }
      if (Math.random() < 0.65 + diff * 0.15) {
        if (prev && prev.type === 'road' && Math.random() < 0.12 && rowIndex > 6) return 'rail';
        return 'road';
      }
      return 'grass';
    }

    function generateRow(rowIndex: number) {
      if (st.rows.has(rowIndex)) return;
      const type = decideRowType(rowIndex);
      const theme = THEMES[st.mode];
      const isNight = st.mode === 'nightstorm';
      const group = new THREE.Group();
      group.position.set(0, 0, -rowIndex * TILE);

      const rd: RowData = {
        index: rowIndex,
        type,
        group,
        blocked: new Set(),
        vehicles: [],
        pickups: [],
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 0,
        train: null,
        trainTimer: 0,
        trainState: 'idle',
        warnLights: [],
        nearMissAwarded: false,
      };

      const prev = st.rows.get(rowIndex - 1);
      const prevIsRoad = Boolean(prev && prev.type === 'road');

      if (type === 'grass' || type === 'finish') {
        const ground = new THREE.Mesh(GEO.grassGround, type === 'finish' ? MAT.finish : theme.grass);
        ground.position.y = (GRASS_Y - 0.5) * 0.5;
        ground.receiveShadow = true;
        group.add(ground);

        const curbF = new THREE.Mesh(GEO.curbStrip, theme.curb);
        curbF.position.set(0, GRASS_Y - 0.05, TILE * 0.5 - 0.11);
        const curbB = curbF.clone();
        curbB.position.z = -TILE * 0.5 + 0.11;
        group.add(curbF, curbB);
      } else if (type === 'road') {
        const showZebra = (st.mode === 'levels' && rowIndex % 3 === 0) || rowIndex % 7 === 0;
        const roadMat = showZebra ? theme.roadZebra : prevIsRoad ? theme.roadDash : theme.roadEdge;
        const ground = new THREE.Mesh(GEO.roadGround, roadMat);
        ground.position.y = -0.25;
        ground.receiveShadow = true;
        group.add(ground);

        // Highway side guardrails (2 meshes per side — low draw call, crisp 3D frame)
        [-1, 1].forEach(side => {
          const gx = side * (MAX_X + 1.45) * TILE;
          const bar = new THREE.Mesh(GEO.guardBar, MAT.guardrail);
          bar.position.set(gx, 0.58, 0);
          const post = new THREE.Mesh(GEO.guardPost, MAT.guardrail);
          post.position.set(gx, 0.32, 0);
          group.add(bar, post);
        });
      } else {
        const ground = new THREE.Mesh(GEO.roadGround, MAT.railGround);
        ground.position.y = -0.25;
        ground.receiveShadow = true;
        group.add(ground);
      }

      if (type === 'finish') {
        group.add(createFinishArch());
      } else if (type === 'grass') {
        for (let gx = -10; gx <= 10; gx++) {
          if (gx < MIN_X || gx > MAX_X) {
            if (Math.random() < 0.65) {
              const t = createTree(isNight);
              t.position.set(gx * TILE, GRASS_Y, 0);
              group.add(t);
            }
            continue;
          }
          if (rowIndex >= -1 && rowIndex <= 1 && Math.abs(gx) <= 2) continue;
          if (rowIndex > 1 && Math.random() < 0.18 && rd.blocked.size < 4) {
            const rVal = Math.random();
            let obj: THREE.Object3D;
            if (rVal < 0.55) {
              obj = createTree(isNight);
            } else if (rVal < 0.8) {
              const rk = new THREE.Mesh(GEO.rock, MAT.rock);
              rk.scale.set(1.15, 0.75, 1.0);
              rk.position.y = 0.42;
              rk.castShadow = true;
              obj = rk;
            } else {
              const bg = new THREE.Group();
              const p = new THREE.Mesh(GEO.bollardPost, MAT.bollard);
              p.position.y = 0.42;
              const b = new THREE.Mesh(GEO.bollardBand, MAT.bollardBand);
              b.position.y = 0.66;
              bg.add(p, b);
              obj = bg;
            }
            obj.position.set(gx * TILE, GRASS_Y, 0);
            group.add(obj);
            rd.blocked.add(gx);
          }
        }
        if (rowIndex > 0 && (isNight || rowIndex % 2 === 0)) {
          const sides = isNight ? [MIN_X - 0.8, MAX_X + 0.8] : [rowIndex % 4 === 0 ? MIN_X - 0.8 : MAX_X + 0.8];
          sides.forEach(side => {
            const lamp = createLamp(isNight);
            lamp.position.set(side * TILE, GRASS_Y, 0);
            if (side > 0) lamp.rotation.y = Math.PI;
            group.add(lamp);
          });
        }
      } else if (type === 'road') {
        const diff = Math.min(
          1.5,
          rowIndex * 0.012 + (st.mode === 'levels' ? (saveRef.current.level - 1) * 0.08 : 0) + (isNight ? 0.22 : 0)
        );
        rd.speed = Math.min(16.2, 4.5 + Math.random() * 4.2 + diff * 3.1);
        const pool = isNight
          ? ['sedan', 'sports', 'suv', 'police', 'truck', 'bus']
          : ['sedan', 'sedan', 'suv', 'sports', 'truck', 'bus', 'police'];
        const vType = pool[Math.floor(Math.random() * pool.length)];
        const count = vType === 'bus' || vType === 'truck' ? 2 : Math.random() < 0.55 ? 3 : 2;
        const span = 50;
        const gap = span / count;

        for (let i = 0; i < count; i++) {
          const mesh = createVehicle(vType, isNight);
          const safeJitter = Math.max(0, (gap - (mesh.userData.length as number) - 4) * 0.28);
          mesh.position.set(-span / 2 + i * gap + (Math.random() - 0.5) * safeJitter, 0, 0);
          if (rd.dir < 0) mesh.rotation.y = Math.PI;
          group.add(mesh);
          rd.vehicles.push({ mesh, halfLen: (mesh.userData.length as number) * 0.45, honked: false });
        }
      } else {
        [-0.65, 0.65].forEach(rz => {
          const rail = new THREE.Mesh(GEO.railSteel, MAT.railMetal);
          rail.position.set(0, 0.09, rz);
          group.add(rail);
        });
        [-5.6, 5.6].forEach(px => {
          const pole = new THREE.Mesh(GEO.warnPole, MAT.railMetal);
          pole.position.set(px * TILE * 0.45, 1.2, 0.95);
          const bulb = new THREE.Mesh(GEO.warnBulb, MAT.warnOff);
          bulb.position.set(px * TILE * 0.45, 2.38, 0.95);
          group.add(pole, bulb);
          rd.warnLights.push(bulb);
        });
        const train = createTrain();
        train.visible = false;
        if (rd.dir < 0) train.rotation.y = Math.PI;
        group.add(train);
        rd.train = { mesh: train, halfLen: (train.userData.length as number) * 0.48 };
        rd.speed = 36 + Math.min(14, rowIndex * 0.15);
        rd.trainTimer = 1.6 + Math.random() * 3.4;
      }

      if (rowIndex > 1 && type !== 'finish') {
        const openTiles: number[] = [];
        for (let gx = MIN_X + 1; gx <= MAX_X - 1; gx++) {
          if (!rd.blocked.has(gx)) openTiles.push(gx);
        }
        if (openTiles.length > 0) {
          const baseY = type === 'grass' ? GRASS_Y : 0;
          if (st.mode === 'timerush' && rowIndex % 6 === 0) {
            const gx = openTiles[Math.floor(Math.random() * openTiles.length)];
            const orb = new THREE.Mesh(GEO.orb, MAT.timeOrb);
            orb.position.set(gx * TILE, baseY + 0.85, 0);
            group.add(orb);
            rd.pickups.push({ type: 'time', gx, baseY, mesh: orb, collected: false });
          } else if (Math.random() < (type === 'road' ? 0.36 : 0.22)) {
            const gx = openTiles[Math.floor(Math.random() * openTiles.length)];
            const coin = new THREE.Mesh(GEO.coin, MAT.gold);
            coin.position.set(gx * TILE, baseY + 0.72, 0);
            group.add(coin);
            rd.pickups.push({ type: 'coin', gx, baseY, mesh: coin, collected: false });
          }
        }
      }

      scene.add(group);
      st.rows.set(rowIndex, rd);
      st.maxGeneratedRow = Math.max(st.maxGeneratedRow, rowIndex);
    }

    function ensureRowsAhead() {
      const needed = st.row + 30;
      for (let r = st.maxGeneratedRow + 1; r <= needed; r++) generateRow(r);
      const minKeep = st.row - 9;
      for (const [key, rd] of st.rows) {
        if (key < minKeep) {
          scene.remove(rd.group);
          st.rows.delete(key);
        }
      }
    }

    function getCameraProfile() {
      const isPortrait = container!.clientHeight >= container!.clientWidth;
      if (saveRef.current.camView === 'close') {
        return isPortrait
          ? { offsetX: 1.6, offsetY: 7.4, offsetZ: 7.4, lookZ: -4.2, fov: 58 }
          : { offsetX: 2.6, offsetY: 6.4, offsetZ: 6.6, lookZ: -4.5, fov: 53 };
      }
      return isPortrait
        ? { offsetX: 3.2, offsetY: 18.4, offsetZ: 15.6, lookZ: -4.2, fov: 56 }
        : { offsetX: 6.2, offsetY: 16.2, offsetZ: 14.2, lookZ: -4.2, fov: 50 };
    }

    function previewMode(m: GameMode) {
      clearPendingTimeout();
      st.mode = m;
      st.targetRows = m === 'levels' ? 16 : 0;
      clearWorld();
      applyAtmosphere(m, 0);
      for (let r = -4; r <= 24; r++) generateRow(r);
      playerMesh.position.set(0, getRowY(0), 0);
      playerMesh.scale.set(1, 1, 1);
      playerMesh.rotation.set(0, 0, 0);
    }

    function startRun(m: GameMode) {
      clearPendingTimeout();
      st.mode = m;
      st.screen = 'playing';
      st.score = 0;
      st.runCoins = 0;
      st.combo = 0;
      st.timeLeft = 25;
      st.revivedOnce = false;
      st.shake = 0;
      st.gridX = 0;
      st.row = 0;
      st.moving = false;
      st.inputQueue = [];
      st.facingY = 0;
      st.targetRows = m === 'levels' ? 22 + (saveRef.current.level - 1) * 5 : 0;

      clearWorld();
      applyAtmosphere(m, 0);
      for (let r = -5; r <= 30; r++) generateRow(r);

      playerMesh.position.set(0, getRowY(0), 0);
      playerMesh.scale.set(1, 1, 1);
      playerMesh.rotation.set(0, 0, 0);

      const prof = getCameraProfile();
      camera.fov = prof.fov;
      camera.updateProjectionMatrix();
      camera.position.set(prof.offsetX, prof.offsetY, prof.offsetZ);
      camera.lookAt(0, 0.6, prof.lookZ);

      setMode(m);
      setScreen('playing');
      syncHudToReact();
      sfx.init();
    }

    function addRunCoins(amount: number) {
      st.runCoins += amount;
      persist(prev => ({ ...prev, coins: prev.coins + amount }));
    }

    function triggerCrash(reason: string) {
      if (st.screen !== 'playing') return;
      st.screen = 'gameover';
      st.shake = 0.55;
      sfx.crash();
      playerMesh.scale.set(1.35, 0.22, 1.35);
      spawnParticles(playerMesh.position.x, 0.6, playerMesh.position.z, 0xef4444, 16, 7.5);
      spawnParticles(playerMesh.position.x, 0.8, playerMesh.position.z, 0xfbbf24, 12, 6);

      persist(prev => ({
        ...prev,
        bestEndless: st.mode === 'endless' ? Math.max(prev.bestEndless, st.score) : prev.bestEndless,
        bestTimeRush: st.mode === 'timerush' ? Math.max(prev.bestTimeRush, st.score) : prev.bestTimeRush,
        bestNightStorm: st.mode === 'nightstorm' ? Math.max(prev.bestNightStorm, st.score) : prev.bestNightStorm,
      }));

      clearPendingTimeout();
      pendingOverlayTimeout = setTimeout(() => {
        syncHudToReact(reason);
        setScreen('gameover');
      }, 480);
    }

    function triggerLevelWin() {
      if (st.screen !== 'playing') return;
      st.screen = 'levelwin';
      sfx.win();
      const clearedLvl = saveRef.current.level;
      const reward = 25 + clearedLvl * 5;
      addRunCoins(reward);
      spawnParticles(playerMesh.position.x, 1.6, playerMesh.position.z, 0xfbbf24, 20, 8);
      spawnParticles(playerMesh.position.x, 1.6, playerMesh.position.z, 0x34d399, 20, 8);
      persist(prev => ({ ...prev, level: prev.level + 1 }));

      clearPendingTimeout();
      pendingOverlayTimeout = setTimeout(() => {
        syncHudToReact(`Level ${clearedLvl} cleared! Bonus +${reward} Coins!`);
        setScreen('levelwin');
      }, 480);
    }

    function tryStartMove(dx: number, dz: number) {
      const nextX = st.gridX + dx;
      const nextRow = st.row + dz;
      if (nextX < MIN_X || nextX > MAX_X) return false;
      if (nextRow < Math.max(0, st.score - 4)) return false;

      const targetRow = st.rows.get(nextRow);
      if (targetRow && targetRow.blocked.has(nextX)) return false;

      const currentRow = st.rows.get(st.row);
      if (currentRow && currentRow.type === 'road' && !currentRow.nearMissAwarded && dz > 0) {
        const px = playerMesh.position.x;
        for (const v of currentRow.vehicles) {
          const dist = Math.abs(v.mesh.position.x - px) - v.halfLen;
          if (dist > 0.25 && dist < 2.2) {
            currentRow.nearMissAwarded = true;
            st.combo++;
            const bonus = st.mode === 'nightstorm' ? 6 : 3;
            addRunCoins(bonus);
            sfx.nearMiss();
            spawnParticles(px, 0.8, -st.row * TILE, 0xfbbf24, 10, 4.5);
            showToast(st.combo > 1 ? `NEAR MISS x${st.combo}! +${bonus}` : `NEAR MISS! +${bonus}`);
            break;
          }
        }
      }

      st.startPos.copy(playerMesh.position);
      st.endPos.set(nextX * TILE, getRowY(nextRow), -nextRow * TILE);
      st.gridX = nextX;
      st.row = nextRow;
      st.moving = true;
      st.moveTime = 0;
      if (dz > 0) st.facingY = 0;
      else if (dz < 0) st.facingY = Math.PI;
      else if (dx < 0) st.facingY = Math.PI / 2;
      else if (dx > 0) st.facingY = -Math.PI / 2;

      sfx.hop();
      spawnParticles(st.startPos.x, st.startPos.y + 0.15, st.startPos.z, 0xd1fae5, 4, 2.2);
      return true;
    }

    function onLanded() {
      if (st.row > st.score) {
        st.score = st.row;
        if (st.mode === 'timerush') st.timeLeft = Math.min(30, st.timeLeft + 0.35);
        if (st.mode === 'endless') applyAtmosphere(st.mode, st.score);
      }
      ensureRowsAhead();

      const rd = st.rows.get(st.row);
      if (rd) {
        for (const p of rd.pickups) {
          if (!p.collected && p.gx === st.gridX) {
            p.collected = true;
            p.mesh.visible = false;
            if (p.type === 'coin') {
              const mult = st.mode === 'nightstorm' ? 2 : 1;
              addRunCoins(5 * mult);
              sfx.coin();
              spawnParticles(playerMesh.position.x, playerMesh.position.y + 0.9, playerMesh.position.z, 0xfbbf24, 10, 4);
              if (mult > 1) showToast('+10 COINS (2X NIGHT)');
            } else {
              st.timeLeft = Math.min(35, st.timeLeft + 4.0);
              sfx.timeOrb();
              spawnParticles(playerMesh.position.x, playerMesh.position.y + 1.0, playerMesh.position.z, 0x34d399, 14, 5);
              showToast('+4.0 SECONDS!');
            }
          }
        }
        if (st.mode === 'levels' && rd.type === 'finish') triggerLevelWin();
      }
      syncHudToReact();
    }

    function queueMove(dx: number, dz: number) {
      if (st.screen !== 'playing') return;
      if (st.inputQueue.length < 2) st.inputQueue.push({ dx, dz });
    }

    function revive() {
      clearPendingTimeout();
      st.revivedOnce = true;
      st.screen = 'playing';
      st.moving = false;
      st.inputQueue = [];
      if (st.mode === 'timerush' && st.timeLeft < 8) st.timeLeft = 10;

      let safeRow = st.row;
      while (safeRow > 0) {
        const r = st.rows.get(safeRow);
        if (r && r.type === 'grass' && !r.blocked.has(st.gridX)) break;
        safeRow--;
      }
      st.row = safeRow;
      playerMesh.scale.set(1, 1, 1);
      playerMesh.position.set(st.gridX * TILE, getRowY(st.row), -st.row * TILE);
      for (let r = st.row; r <= st.row + 2; r++) {
        const rd = st.rows.get(r);
        rd?.vehicles.forEach(v => {
          if (Math.abs(v.mesh.position.x - playerMesh.position.x) < 6) v.mesh.position.x += rd.dir * 10;
        });
      }
      setScreen('playing');
      syncHudToReact();
      showToast('REVIVED! GO!');
    }

    // Bind React controls bridge
    engineRef.current = {
      startRun,
      previewMode,
      queueMove,
      pauseGame: () => {
        if (st.screen === 'playing') {
          st.screen = 'paused';
          setScreen('paused');
        }
      },
      resumeGame: () => {
        if (st.screen === 'paused') {
          st.screen = 'playing';
          setScreen('playing');
        }
      },
      returnHome: () => {
        clearPendingTimeout();
        st.screen = 'menu';
        setScreen('menu');
        previewMode(st.mode);
      },
      revive,
      rebuildSkin: (skinId: string) => {
        const pos = playerMesh.position.clone();
        const rot = playerMesh.rotation.clone();
        scene.remove(playerMesh);
        playerMesh = buildPlayerMesh(skinId);
        playerMesh.position.copy(pos);
        playerMesh.rotation.copy(rot);
        scene.add(playerMesh);
      },
      syncSound: (on: boolean) => {
        sfx.enabled = on;
      },
    };

    /* ---------- 60 FPS MAIN LOOP ---------- */
    let rafId = 0;
    let lastTime = performance.now();
    let clockTotal = 0;
    let timerUiAccum = 0;

    function updateEntities(dt: number, checkCol: boolean) {
      const px = playerMesh.position.x;
      const pz = playerMesh.position.z;

      for (const rd of st.rows.values()) {
        for (const p of rd.pickups) {
          if (!p.collected) {
            p.mesh.rotation.y += dt * 3.0;
            p.mesh.position.y = p.baseY + 0.72 + Math.sin(clockTotal * 4 + p.gx) * 0.14;
          }
        }

        if (rd.type === 'road') {
          const limit = 27;
          for (const v of rd.vehicles) {
            v.mesh.position.x += rd.dir * rd.speed * dt;
            if (rd.dir > 0 && v.mesh.position.x > limit) { v.mesh.position.x = -limit; v.honked = false; }
            else if (rd.dir < 0 && v.mesh.position.x < -limit) { v.mesh.position.x = limit; v.honked = false; }

            if (v.mesh.userData.siren) {
              const flash = Math.floor(clockTotal * 10) % 2 === 0;
              v.mesh.userData.siren[0].visible = flash;
              v.mesh.userData.siren[1].visible = !flash;
            }

            if (checkCol && st.screen === 'playing') {
              const rowZ = -rd.index * TILE;
              if (Math.abs(pz - rowZ) < 1.05) {
                const distX = Math.abs(v.mesh.position.x - px);
                if (distX < v.halfLen + 0.34) {
                  triggerCrash('Hit by oncoming highway traffic!');
                  return;
                }
                const approaching = (rd.dir > 0 && v.mesh.position.x < px) || (rd.dir < 0 && v.mesh.position.x > px);
                if (approaching && distX < v.halfLen + 4.5 && !v.honked) {
                  v.honked = true;
                  if (Math.random() < 0.45) sfx.horn();
                }
              }
            }
          }
        }

        if (rd.type === 'rail' && rd.train) {
          rd.trainTimer -= dt;
          const tObj = rd.train;
          if (rd.trainState === 'idle') {
            if (rd.trainTimer <= 0) {
              rd.trainState = 'warning';
              rd.trainTimer = 1.45;
              if (checkCol && Math.abs(rd.index - st.row) < 6) sfx.railBell();
            }
          } else if (rd.trainState === 'warning') {
            const blink = Math.floor(clockTotal * 12) % 2 === 0;
            rd.warnLights.forEach(b => (b.material = blink ? MAT.warnOn : MAT.warnOff));
            if (rd.trainTimer <= 0) {
              rd.trainState = 'passing';
              tObj.mesh.visible = true;
              tObj.mesh.position.x = -rd.dir * 40;
            }
          } else {
            const blink = Math.floor(clockTotal * 14) % 2 === 0;
            rd.warnLights.forEach(b => (b.material = blink ? MAT.warnOn : MAT.warnOff));
            tObj.mesh.position.x += rd.dir * rd.speed * dt;
            if (checkCol && st.screen === 'playing') {
              const rowZ = -rd.index * TILE;
              if (Math.abs(pz - rowZ) < 1.15 && Math.abs(tObj.mesh.position.x - px) < tObj.halfLen + 0.4) {
                triggerCrash('Struck by the Express Train! Watch the red crossing lights.');
                return;
              }
            }
            if (Math.abs(tObj.mesh.position.x) > 44) {
              tObj.mesh.visible = false;
              rd.trainState = 'idle';
              rd.trainTimer = 3.0 + Math.random() * 4.2;
              rd.warnLights.forEach(b => (b.material = MAT.warnOff));
            }
          }
        }
      }
    }

    function updateRain(dt: number) {
      if (!rainPoints.visible) return;
      rainPoints.position.set(playerMesh.position.x, 0, playerMesh.position.z);
      const pos = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 24 * dt;
        if (y < 0) y = 26;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    function updateParticles(dt: number) {
      for (let i = 0; i < particlePool.length; i++) {
        const p = particlePool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += dt * 6;
        p.mesh.scale.setScalar(Math.max(0.05, p.life * 1.4));
      }
    }

    function animate(now: number) {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      clockTotal += dt;

      if (st.screen === 'menu') {
        updateEntities(dt, false);
        updateRain(dt);
        const prof = getCameraProfile();
        camera.fov += (prof.fov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
        camera.position.set(Math.sin(clockTotal * 0.25) * 3.5 + prof.offsetX, prof.offsetY, prof.offsetZ);
        camera.lookAt(0, 0.6, prof.lookZ - 2);
        renderer.render(scene, camera);
        return;
      }

      if (st.screen === 'paused') {
        renderer.render(scene, camera);
        return;
      }

      if (st.screen === 'playing' && st.mode === 'timerush') {
        st.timeLeft -= dt;
        timerUiAccum += dt;
        if (st.timeLeft <= 0) {
          st.timeLeft = 0;
          syncHudToReact();
          triggerCrash("Time's up! Grab green Time Orbs to extend the clock.");
        } else if (timerUiAccum >= 0.08) {
          timerUiAccum = 0;
          syncHudToReact();
        }
      }

      if (st.screen === 'playing' && !st.moving && st.inputQueue.length > 0) {
        const next = st.inputQueue.shift()!;
        tryStartMove(next.dx, next.dz);
      }

      if (st.moving && st.screen === 'playing') {
        st.moveTime += dt;
        const t = Math.min(1, st.moveTime / st.moveDuration);
        playerMesh.position.lerpVectors(st.startPos, st.endPos, t);
        const baseH = THREE.MathUtils.lerp(st.startPos.y, st.endPos.y, t);
        playerMesh.position.y = baseH + Math.sin(t * Math.PI) * 0.85;
        playerMesh.rotation.y = st.facingY;

        const swing = Math.sin(t * Math.PI) * 0.85;
        playerMesh.userData.legL.rotation.x = swing;
        playerMesh.userData.legR.rotation.x = -swing;
        playerMesh.userData.armL.rotation.x = -swing * 0.8;
        playerMesh.userData.armR.rotation.x = swing * 0.8;

        if (t >= 1) {
          st.moving = false;
          playerMesh.position.copy(st.endPos);
          playerMesh.userData.legL.rotation.x = 0;
          playerMesh.userData.legR.rotation.x = 0;
          playerMesh.userData.armL.rotation.x = 0;
          playerMesh.userData.armR.rotation.x = 0;
          onLanded();
        }
      } else if (st.screen === 'playing') {
        playerMesh.position.y = getRowY(st.row) + Math.abs(Math.sin(clockTotal * 3.5)) * 0.04;
      }

      updateEntities(dt, st.screen === 'playing');
      updateParticles(dt);
      updateRain(dt);

      // Smooth Camera Follow
      const prof = getCameraProfile();
      const follow = saveRef.current.camView === 'close' ? 0.82 : 0.48;
      const smooth = Math.min(1, dt * 6.5);
      camera.position.x += (playerMesh.position.x * follow + prof.offsetX - camera.position.x) * smooth;
      camera.position.y += (prof.offsetY - camera.position.y) * smooth;
      camera.position.z += (playerMesh.position.z + prof.offsetZ - camera.position.z) * smooth;

      if (Math.abs(camera.fov - prof.fov) > 0.05) {
        camera.fov += (prof.fov - camera.fov) * smooth;
        camera.updateProjectionMatrix();
      }

      let sx = 0, sy = 0;
      if (st.shake > 0) {
        sx = (Math.random() - 0.5) * st.shake;
        sy = (Math.random() - 0.5) * st.shake;
        st.shake = Math.max(0, st.shake - dt * 1.8);
      }
      camera.lookAt(playerMesh.position.x * 0.65 + sx, 0.6 + sy, playerMesh.position.z + prof.lookZ);

      dirLight.position.set(playerMesh.position.x + 18, 32, playerMesh.position.z + 16);
      dirLight.target.position.set(playerMesh.position.x, 0, playerMesh.position.z - 4);
      dirLight.target.updateMatrixWorld();

      renderer.render(scene, camera);
    }

    // Input & System Listeners
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyC') {
        const nextCam: CamView = saveRef.current.camView === 'far' ? 'close' : 'far';
        persist(p => ({ ...p, camView: nextCam }));
        showToast(nextCam === 'far' ? 'CAMERA: FAR VIEW' : 'CAMERA: CLOSE VIEW');
        return;
      }
      if (st.screen === 'playing') {
        if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') { e.preventDefault(); queueMove(0, 1); }
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); queueMove(0, -1); }
        else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); queueMove(-1, 0); }
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); queueMove(1, 0); }
        else if (e.code === 'Escape' || e.code === 'KeyP') { st.screen = 'paused'; setScreen('paused'); }
      } else if (st.screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        st.screen = 'playing';
        setScreen('playing');
      }
    };

    let tStartX = 0, tStartY = 0;
    const onTouchStart = (e: TouchEvent) => {
      if (st.screen !== 'playing' || e.touches.length === 0) return;
      tStartX = e.touches[0].clientX;
      tStartY = e.touches[0].clientY;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (st.screen !== 'playing' || e.changedTouches.length === 0) return;
      const dx = e.changedTouches[0].clientX - tStartX;
      const dy = e.changedTouches[0].clientY - tStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) queueMove(0, 1);
      else if (Math.abs(dx) > Math.abs(dy)) queueMove(dx > 0 ? 1 : -1, 0);
      else queueMove(0, dy < 0 ? 1 : -1);
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      setIsLandscapeView(w > h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onVisibilityChange = () => {
      if (document.hidden && st.screen === 'playing') {
        st.screen = 'paused';
        setScreen('paused');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: true });
    renderer.domElement.addEventListener('touchend', onTouchEnd, { passive: true });

    // Boot Live Preview
    onResize();
    previewMode('endless');
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      clearPendingTimeout();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('touchstart', onTouchStart);
      renderer.domElement.removeEventListener('touchend', onTouchEnd);
      disposables.forEach(d => d.dispose());
      renderer.dispose();
      sfx.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [persist, showToast]);

  /* =========================================================
     6. UI HANDLERS
     ========================================================= */
  const handleModeSelect = (m: GameMode) => {
    setMode(m);
    engineRef.current?.previewMode(m);
  };

  const handleCamChange = (cam: CamView) => {
    persist(p => ({ ...p, camView: cam }));
    showToast(cam === 'far' ? 'CAMERA: FAR VIEW' : 'CAMERA: CLOSE VIEW');
  };

  const handleOrientChange = (orient: OrientMode) => {
    persist(p => ({ ...p, orientation: orient }));
    enterFullscreenAndLock(orient);
    showToast(orient === 'portrait' ? 'PORTRAIT MODE' : 'LANDSCAPE MODE');
  };

  const handleToggleSound = () => {
    const next = !save.sound;
    persist(p => ({ ...p, sound: next }));
    engineRef.current?.syncSound(next);
  };

  const handlePlay = () => {
    setMinimized(false);
    enterFullscreenAndLock(save.orientation);
    engineRef.current?.startRun(mode);
  };

  const handleEquipOrBuySkin = (sk: SkinDef) => {
    const unlocked = save.unlockedSkins.includes(sk.id);
    if (unlocked) {
      persist(p => ({ ...p, equippedSkin: sk.id }));
      engineRef.current?.rebuildSkin(sk.id);
      return;
    }
    if (save.coins >= sk.cost) {
      persist(p => ({
        ...p,
        coins: p.coins - sk.cost,
        unlockedSkins: [...p.unlockedSkins, sk.id],
        equippedSkin: sk.id,
      }));
      engineRef.current?.rebuildSkin(sk.id);
      showToast(`${sk.name.toUpperCase()} UNLOCKED!`);
    } else {
      showToast('NEED MORE COINS!');
    }
  };

  const handleDpad = (dx: number, dz: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    engineRef.current?.queueMove(dx, dz);
  };

  return (
    <section className={`gk-stage ${minimized ? 'minimized' : ''}`} aria-label="Highway Cross 3D Game Canvas">
      <div ref={mountRef} className="gk-canvas-wrap" />

      {/* Toggle Fullscreen vs SEO Guide */}
      {screen === 'menu' && (
        <button
          type="button"
          className="gk-guide-chip"
          onClick={() => {
            setMinimized(m => !m);
            setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
          }}
        >
          {minimized ? '⛶ Fullscreen' : 'ⓘ Guide'}
        </button>
      )}

      {/* Top HUD */}
      {screen !== 'menu' && (
        <div className="gk-hud">
          <div className="hud-group">
            <div className="pill">
              <div>
                <div className="label">
                  {mode === 'levels' ? `LEVEL ${save.level}` : mode.toUpperCase()}
                </div>
                <div className="val">
                  {mode === 'levels'
                    ? `${Math.min(hudData.score, hudData.targetRows)}/${hudData.targetRows}`
                    : hudData.score}
                </div>
              </div>
            </div>

            {mode !== 'levels' && (
              <div className={`pill ${mode === 'timerush' && hudData.timeLeft <= 6 ? 'timer-low' : ''}`}>
                <div>
                  <div className="label">
                    {mode === 'timerush' ? 'CLOCK' : mode === 'nightstorm' ? 'BONUS' : 'BEST'}
                  </div>
                  <div className="val">
                    {mode === 'timerush'
                      ? `${hudData.timeLeft.toFixed(1)}s`
                      : mode === 'nightstorm'
                      ? '2X'
                      : Math.max(hudData.score, save.bestEndless)}
                  </div>
                </div>
              </div>
            )}

            <div className="pill gold">
              <span>&#129689;</span>
              <span className="val">{save.coins}</span>
            </div>
          </div>

          <div className="hud-group">
            <button
              type="button"
              className="icon-btn"
              onClick={() => handleCamChange(save.camView === 'far' ? 'close' : 'far')}
              title="Switch Camera (C)"
            >
              &#127909;<span className="btn-tag">{save.camView === 'far' ? 'FAR' : 'CLOSE'}</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => handleOrientChange(save.orientation === 'portrait' ? 'landscape' : 'portrait')}
              title="Portrait / Landscape"
            >
              &#128241;<span className="btn-tag">{save.orientation === 'portrait' ? 'PORT' : 'LAND'}</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => persist(p => ({ ...p, showDpad: !p.showDpad }))}
              title="Toggle D-Pad"
            >
              &#127918;
            </button>
            <button type="button" className="icon-btn" onClick={handleToggleSound} title="Sound">
              {save.sound ? '🔊' : '🔇'}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => engineRef.current?.pauseGame()}
              title="Pause"
            >
              &#9208;
            </button>
          </div>
        </div>
      )}

      {/* Levels Progress Bar */}
      {screen === 'playing' && mode === 'levels' && (
        <div className="gk-progress-wrap">
          <div
            className="gk-progress-fill"
            style={{ width: `${Math.min(100, (hudData.score / Math.max(1, hudData.targetRows)) * 100)}%` }}
          />
        </div>
      )}

      {/* Toast */}
      <div className={`gk-toast ${toastVisible ? 'show' : ''}`}>{toastMsg}</div>

      {/* On-Screen D-Pad */}
      {screen === 'playing' && save.showDpad && (
        <div className={`gk-dpad ${isLandscapeView ? 'landscape' : ''}`}>
          <button type="button" className="dpad-btn dpad-up" onPointerDown={handleDpad(0, 1)}>&#9650;</button>
          <button type="button" className="dpad-btn dpad-left" onPointerDown={handleDpad(-1, 0)}>&#9664;</button>
          <button type="button" className="dpad-btn dpad-down" onPointerDown={handleDpad(0, -1)}>&#9660;</button>
          <button type="button" className="dpad-btn dpad-right" onPointerDown={handleDpad(1, 0)}>&#9654;</button>
        </div>
      )}

      {/* Home Page Overlay */}
      {screen === 'menu' && !showSkins && (
        <div className="gk-overlay">
          <div className="gk-card">
            <div className="brand-badge">Gamerkie Present</div>
            <h2 className="game-title">HIGHWAY CROSS 3D</h2>
            <p className="subtitle">Cross realistic 3D highways, city avenues, express rails &amp; stormy roads.</p>

            <div className="stats-row">
              <div className="stat-chip">Level: <strong>{save.level}</strong></div>
              <div className="stat-chip">Best: <strong>{save.bestEndless}</strong></div>
              <div className="stat-chip">Coins: <strong>{save.coins}</strong></div>
            </div>

            <div className="quick-settings">
              <div className="setting-box">
                <div className="setting-title">Camera View</div>
                <div className="seg-group">
                  <button
                    type="button"
                    className={`seg-btn ${save.camView === 'far' ? 'active' : ''}`}
                    onClick={() => handleCamChange('far')}
                  >
                    FAR (Default)
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${save.camView === 'close' ? 'active' : ''}`}
                    onClick={() => handleCamChange('close')}
                  >
                    CLOSE
                  </button>
                </div>
              </div>
              <div className="setting-box">
                <div className="setting-title">Screen Orientation</div>
                <div className="seg-group">
                  <button
                    type="button"
                    className={`seg-btn ${save.orientation === 'portrait' ? 'active' : ''}`}
                    onClick={() => handleOrientChange('portrait')}
                  >
                    PORTRAIT
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${save.orientation === 'landscape' ? 'active' : ''}`}
                    onClick={() => handleOrientChange('landscape')}
                  >
                    LANDSCAPE
                  </button>
                </div>
              </div>
            </div>

            <div className="mode-grid">
              <button
                type="button"
                className={`mode-btn ${mode === 'endless' ? 'active' : ''}`}
                onClick={() => handleModeSelect('endless')}
              >
                <div className="mode-head"><span>Endless</span><span className="mode-tag">CLASSIC</span></div>
                <div className="mode-desc">Infinite expressway lanes with dynamic daylight-to-sunset shifts.</div>
              </button>
              <button
                type="button"
                className={`mode-btn ${mode === 'levels' ? 'active' : ''}`}
                onClick={() => handleModeSelect('levels')}
              >
                <div className="mode-head"><span>Levels</span><span className="mode-tag">LVL {save.level}</span></div>
                <div className="mode-desc">City avenues with zebra crossings. Reach the Finish Plaza.</div>
              </button>
              <button
                type="button"
                className={`mode-btn ${mode === 'timerush' ? 'active' : ''}`}
                onClick={() => handleModeSelect('timerush')}
              >
                <div className="mode-head"><span>Time Rush</span><span className="mode-tag">ARCADE</span></div>
                <div className="mode-desc">Sunset speedway! Grab glowing Time Orbs (+4s) to survive.</div>
              </button>
              <button
                type="button"
                className={`mode-btn ${mode === 'nightstorm' ? 'active' : ''}`}
                onClick={() => handleModeSelect('nightstorm')}
              >
                <div className="mode-head"><span>Night Storm</span><span className="mode-tag">2X COINS</span></div>
                <div className="mode-desc">Lit neon highway, rain, streetlamps, headlights &amp; police cars.</div>
              </button>
            </div>

            <div className="btn-row">
              <button type="button" className="btn btn-primary" onClick={handlePlay}>&#9654; PLAY NOW</button>
              <button type="button" className="btn btn-gold" onClick={() => setShowSkins(true)}>&#128085; SKINS</button>
            </div>

            <div className="controls-hint">
              Desktop: Arrows / WASD / C (Camera) &nbsp;|&nbsp; Mobile: Tap Forward, Swipe or D-Pad
            </div>
          </div>
        </div>
      )}

      {/* Skins Shop Overlay */}
      {screen === 'menu' && showSkins && (
        <div className="gk-overlay">
          <div className="gk-card">
            <div className="brand-badge">Runner Wardrobe</div>
            <h2 className="game-title" style={{ fontSize: 26 }}>UNLOCK SKINS</h2>
            <p className="subtitle">Balance: <strong style={{ color: 'var(--gold-light)' }}>{save.coins}</strong> Coins</p>
            <div className="skins-grid">
              {SKINS.map(sk => {
                const unlocked = save.unlockedSkins.includes(sk.id);
                const equipped = save.equippedSkin === sk.id;
                return (
                  <div key={sk.id} className={`skin-card ${equipped ? 'equipped' : ''}`}>
                    <div className="skin-swatch" style={{ background: sk.grad }} />
                    <div className="skin-name">{sk.name}</div>
                    <button
                      type="button"
                      className={`skin-btn ${equipped ? 'equipped' : unlocked ? 'equip' : 'buy'}`}
                      onClick={() => handleEquipOrBuySkin(sk)}
                    >
                      {equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `BUY (${sk.cost})`}
                    </button>
                    {!unlocked && GAMERKIE_ADS.isReady() && (
                      <button
                        type="button"
                        className="skin-btn ad"
                        onClick={() =>
                          GAMERKIE_ADS.showRewarded(() => {
                            persist(p => ({
                              ...p,
                              unlockedSkins: [...p.unlockedSkins, sk.id],
                              equippedSkin: sk.id,
                            }));
                            engineRef.current?.rebuildSkin(sk.id);
                          })
                        }
                      >
                        FREE VIA AD
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="btn-row">
              <button type="button" className="btn btn-ghost" onClick={() => setShowSkins(false)}>Back to Home</button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {screen === 'paused' && (
        <div className="gk-overlay">
          <div className="gk-card" style={{ maxWidth: 390 }}>
            <div className="brand-badge">Game Paused</div>
            <h2 className="game-title" style={{ fontSize: 28 }}>TAKE A BREATHER</h2>
            <div className="btn-row" style={{ marginTop: 16, flexDirection: 'column' }}>
              <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.resumeGame()}>&#9654; RESUME</button>
              <button type="button" className="btn btn-ghost" onClick={handlePlay}>&#8635; RESTART</button>
              <button type="button" className="btn btn-ghost" onClick={() => engineRef.current?.returnHome()}>&#127968; HOME PAGE</button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Level Complete Overlay */}
      {(screen === 'gameover' || screen === 'levelwin') && (
        <div className="gk-overlay">
          <div className="gk-card" style={{ maxWidth: 420 }}>
            <div className="brand-badge">{screen === 'levelwin' ? 'Stage Cleared' : 'Traffic Impact'}</div>
            <h2 className="game-title" style={{ fontSize: 30 }}>
              {screen === 'levelwin' ? `LEVEL ${save.level - 1} COMPLETE!` : 'GAME OVER'}
            </h2>
            <p className="subtitle">{hudData.endReason}</p>
            <div className="result-grid">
              <div className="res-box"><small>Distance</small><span>{hudData.score}</span></div>
              <div className="res-box"><small>Best</small><span>{mode === 'levels' ? `LVL ${save.level}` : hudData.best}</span></div>
              <div className="res-box"><small>Coins</small><span style={{ color: 'var(--gold-light)' }}>+{hudData.runCoins}</span></div>
            </div>
            <div className="btn-row" style={{ flexDirection: 'column' }}>
              {screen === 'gameover' && !hudData.revivedOnce && GAMERKIE_ADS.isReady() && (
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => GAMERKIE_ADS.showRewarded(() => engineRef.current?.revive())}
                >
                  &#127916; WATCH AD TO CONTINUE
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={handlePlay}>
                {screen === 'levelwin' ? `▶ NEXT LEVEL (${save.level})` : '↻ PLAY AGAIN'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => engineRef.current?.returnHome()}>
                &#127968; HOME PAGE
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
