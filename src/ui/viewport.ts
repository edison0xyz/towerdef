import { GAME_HEIGHT, GAME_WIDTH } from '../rules/config.ts';

export type HingeOrientation = 'none' | 'vertical' | 'horizontal';

export interface ViewportInput {
  visualWidth: number;
  visualHeight: number;
  safeTop: number;
  safeRight: number;
  safeBottom: number;
  safeLeft: number;
  coarsePointer: boolean;
  horizontalSegments: number;
  verticalSegments: number;
  devicePixelRatio: number;
}

export interface ViewportMetrics {
  visualWidth: number;
  visualHeight: number;
  aspectRatio: number;
  isPortrait: boolean;
  isTouch: boolean;
  isCompactMobile: boolean;
  isSmallPhone: boolean;
  isDualScreen: boolean;
  hingeOrientation: HingeOrientation;
  shouldPromptRotate: boolean;
  safeTopCss: number;
  safeRightCss: number;
  safeBottomCss: number;
  safeLeftCss: number;
  safeTopGame: number;
  safeRightGame: number;
  safeBottomGame: number;
  safeLeftGame: number;
  canvasScale: number;
  recommendedDpr: number;
}

/**
 * Pure, deterministic layout calculation for iPhones, Android phones, tablets,
 * dual-screen / foldable ("Duo") devices, and desktop viewports.
 */
export function computeViewportLayout(input: ViewportInput): ViewportMetrics {
  const visualWidth = Math.max(240, Math.round(input.visualWidth || GAME_WIDTH));
  const visualHeight = Math.max(200, Math.round(input.visualHeight || GAME_HEIGHT));
  const safeTopCss = Math.max(0, input.safeTop || 0);
  const safeRightCss = Math.max(0, input.safeRight || 0);
  const safeBottomCss = Math.max(0, input.safeBottom || 0);
  const safeLeftCss = Math.max(0, input.safeLeft || 0);

  const aspectRatio = visualWidth / Math.max(1, visualHeight);
  const isPortrait = visualHeight > visualWidth;
  const isTouch = Boolean(input.coarsePointer);

  const horizontalSegments = Math.max(1, input.horizontalSegments || 1);
  const verticalSegments = Math.max(1, input.verticalSegments || 1);
  const hingeOrientation: HingeOrientation =
    verticalSegments >= 2 ? 'horizontal' : horizontalSegments >= 2 ? 'vertical' : 'none';
  const isDualScreen = hingeOrientation !== 'none';

  const shortSide = Math.min(visualWidth, visualHeight);
  const longSide = Math.max(visualWidth, visualHeight);

  // Covers all iPhones (SE 667x375 through 16 Pro Max 956x440), Android phones,
  // and compact foldable single-screen views (e.g. Duo 720x540), while keeping desktop & large iPads standard.
  const isCompactMobile = isTouch && (shortSide <= 540 || longSide <= 980);
  const isSmallPhone = isTouch && shortSide <= 415;

  // Prompt landscape rotation on tall portrait phones, except dual-screen horizontal-hinge devices
  // (where the top pane is already landscape above the hinge).
  const shouldPromptRotate = isTouch && isPortrait && visualWidth <= 640 && hingeOrientation !== 'horizontal';

  // #app reserves horizontal safe-area insets (Dynamic Island / Notch) so the canvas never collides with hardware cutouts.
  // Vertically we bleed edge-to-edge on landscape phones and lift bottom HUD controls inside Phaser above the Home Indicator.
  const usableW = Math.max(240, visualWidth - safeLeftCss - safeRightCss);
  const usableH = Math.max(
    180,
    hingeOrientation === 'horizontal' ? Math.floor(visualHeight * 0.485) - safeTopCss : visualHeight - safeTopCss,
  );

  const canvasScale = Math.min(usableW / GAME_WIDTH, usableH / GAME_HEIGHT);
  const canvasCssW = GAME_WIDTH * canvasScale;
  const canvasCssH = GAME_HEIGHT * canvasScale;

  // Any remaining bottom safe-area (iOS Home Indicator) that actually overlaps the fitted canvas converts to virtual game units.
  const bottomLetterboxCss = Math.max(0, (usableH - canvasCssH) / 2);
  const overlapBottomCss = hingeOrientation === 'horizontal' ? 0 : Math.max(0, safeBottomCss - bottomLetterboxCss);
  const safeBottomGame =
    overlapBottomCss > 0
      ? Math.min(56, Math.ceil(overlapBottomCss / Math.max(0.2, canvasScale)) + 6)
      : isCompactMobile && !isPortrait
        ? 8
        : 0;

  // Slight inward corner cushion for curved iPhone/Android corners when canvas nearly touches horizontal edges.
  const sideLetterboxCss = Math.max(0, (usableW - canvasCssW) / 2);
  const curvedEdgeBuffer = isTouch && (safeLeftCss > 0 || safeRightCss > 0) && sideLetterboxCss < 12 ? 10 : 0;
  const safeLeftGame = curvedEdgeBuffer;
  const safeRightGame = curvedEdgeBuffer;
  const safeTopGame = 0;

  const rawDpr = Math.max(1, input.devicePixelRatio || 1);
  // Cap backing-store DPR at 1.75 on compact phones (still sharper than native landscape pixels on 3x iPhones,
  // while cutting fragment fill-rate ~24% to prevent thermal throttling in Wave 10).
  const recommendedDpr = isCompactMobile ? Math.min(rawDpr, 1.75) : Math.min(rawDpr, 2);

  return {
    visualWidth,
    visualHeight,
    aspectRatio,
    isPortrait,
    isTouch,
    isCompactMobile,
    isSmallPhone,
    isDualScreen,
    hingeOrientation,
    shouldPromptRotate,
    safeTopCss,
    safeRightCss,
    safeBottomCss,
    safeLeftCss,
    safeTopGame,
    safeRightGame,
    safeBottomGame,
    safeLeftGame,
    canvasScale,
    recommendedDpr,
  };
}

type ViewportListener = (metrics: ViewportMetrics) => void;

const listeners = new Set<ViewportListener>();
let currentMetrics: ViewportMetrics | null = null;
let portraitDismissed = false;
let initialized = false;
let probeEl: HTMLDivElement | null = null;
let onPortraitBlockChange: ((blocked: boolean) => void) | null = null;

function readSafeAreaProbe(): { top: number; right: number; bottom: number; left: number } {
  if (typeof document === 'undefined' || !document.body) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  if (!probeEl) {
    probeEl = document.createElement('div');
    probeEl.id = 'safe-area-probe';
    probeEl.setAttribute('aria-hidden', 'true');
    probeEl.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top,0px);' +
      'padding-right:env(safe-area-inset-right,0px);' +
      'padding-bottom:env(safe-area-inset-bottom,0px);' +
      'padding-left:env(safe-area-inset-left,0px);';
    document.body.appendChild(probeEl);
  }
  const cs = window.getComputedStyle(probeEl);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}

function detectTouchPointer(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const maxTouch = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  return coarse || maxTouch > 0 || 'ontouchstart' in window;
}

function detectViewportSegments(): { horizontal: number; vertical: number } {
  if (typeof window === 'undefined') return { horizontal: 1, vertical: 1 };
  let horizontal = 1;
  let vertical = 1;

  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(horizontal-viewport-segments: 2)').matches) horizontal = 2;
    if (window.matchMedia('(vertical-viewport-segments: 2)').matches) vertical = 2;
  }

  // Fallback to VisualViewport / Window Segments API on Edge / Chromium foldables (Surface Duo, Fold)
  const vv = window.visualViewport as (VisualViewport & { segments?: DOMRect[] }) | null;
  const winSegs = (window as unknown as { getWindowSegments?: () => DOMRect[] }).getWindowSegments?.();
  const segs = vv?.segments ?? winSegs;
  if (Array.isArray(segs) && segs.length >= 2) {
    const dx = Math.abs(segs[1].left - segs[0].left);
    const dy = Math.abs(segs[1].top - segs[0].top);
    if (dx > dy) horizontal = Math.max(horizontal, 2);
    else if (dy > dx) vertical = Math.max(vertical, 2);
  }

  return { horizontal, vertical };
}

export function measureCurrentViewport(): ViewportMetrics {
  if (typeof window === 'undefined') {
    return computeViewportLayout({
      visualWidth: GAME_WIDTH,
      visualHeight: GAME_HEIGHT,
      safeTop: 0,
      safeRight: 0,
      safeBottom: 0,
      safeLeft: 0,
      coarsePointer: false,
      horizontalSegments: 1,
      verticalSegments: 1,
      devicePixelRatio: 1,
    });
  }

  const vv = window.visualViewport;
  const visualWidth = vv ? vv.width : window.innerWidth;
  const visualHeight = vv ? vv.height : window.innerHeight;
  const safe = readSafeAreaProbe();
  const segs = detectViewportSegments();

  return computeViewportLayout({
    visualWidth,
    visualHeight,
    safeTop: safe.top,
    safeRight: safe.right,
    safeBottom: safe.bottom,
    safeLeft: safe.left,
    coarsePointer: detectTouchPointer(),
    horizontalSegments: segs.horizontal,
    verticalSegments: segs.vertical,
    devicePixelRatio: window.devicePixelRatio || 1,
  });
}

export function getViewportMetrics(): ViewportMetrics {
  if (!currentMetrics) {
    currentMetrics = measureCurrentViewport();
  }
  return currentMetrics;
}

export function subscribeViewportMetrics(listener: ViewportListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setPortraitBlockHandler(handler: ((blocked: boolean) => void) | null): void {
  onPortraitBlockChange = handler;
}

function applyDomViewportState(m: ViewportMetrics): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--app-vw', `${m.visualWidth}px`);
  root.style.setProperty('--app-vh', `${m.visualHeight}px`);
  root.classList.toggle('is-touch', m.isTouch);
  root.classList.toggle('is-compact-mobile', m.isCompactMobile);
  root.classList.toggle('is-portrait', m.isPortrait);
  root.classList.toggle('is-dual-screen', m.isDualScreen);
  root.classList.toggle('hinge-vertical', m.hingeOrientation === 'vertical');
  root.classList.toggle('hinge-horizontal', m.hingeOrientation === 'horizontal');

  if (!m.shouldPromptRotate) {
    portraitDismissed = false;
  }

  const overlay = document.getElementById('rotate-overlay');
  const blocked = m.shouldPromptRotate && !portraitDismissed;
  if (overlay) {
    overlay.classList.toggle('visible', blocked);
    overlay.setAttribute('aria-hidden', blocked ? 'false' : 'true');
  }
  onPortraitBlockChange?.(blocked);

  if (typeof window !== 'undefined') {
    Object.assign(window, { __castleRushViewport: m });
  }
}

export function syncAppViewport(): ViewportMetrics {
  const prev = currentMetrics;
  const next = measureCurrentViewport();
  currentMetrics = next;
  applyDomViewportState(next);

  const changed =
    !prev ||
    prev.visualWidth !== next.visualWidth ||
    prev.visualHeight !== next.visualHeight ||
    prev.isCompactMobile !== next.isCompactMobile ||
    prev.isPortrait !== next.isPortrait ||
    prev.hingeOrientation !== next.hingeOrientation ||
    prev.safeBottomGame !== next.safeBottomGame ||
    prev.safeLeftGame !== next.safeLeftGame ||
    prev.safeRightGame !== next.safeRightGame;

  if (changed) {
    for (const fn of listeners) {
      try {
        fn(next);
      } catch {
        // Isolate subscriber errors
      }
    }
  }
  return next;
}

export function initMobileViewport(): ViewportMetrics {
  const initial = syncAppViewport();
  if (initialized || typeof window === 'undefined') return initial;
  initialized = true;

  let rafId = 0;
  const scheduleSync = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      syncAppViewport();
      // Let Phaser re-fit the canvas inside the updated visual viewport
      const game = (window as unknown as { game?: { scale?: { refresh?: () => void } } }).game;
      game?.scale?.refresh?.();
    });
  };

  window.addEventListener('resize', scheduleSync, { passive: true });
  window.addEventListener(
    'orientationchange',
    () => {
      // iOS Safari reports final visualViewport dimensions ~120-260ms after orientationchange
      scheduleSync();
      window.setTimeout(scheduleSync, 160);
      window.setTimeout(scheduleSync, 360);
    },
    { passive: true },
  );
  window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });
  window.visualViewport?.addEventListener('scroll', scheduleSync, { passive: true });

  // Prevent iOS Safari pinch-to-zoom on page chrome while allowing Phaser canvas multi-touch pinch
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });

  // Wire "Play in Portrait Anyway" dismiss button on rotate overlay
  const dismissBtn = document.getElementById('rotate-dismiss-btn');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      portraitDismissed = true;
      if (currentMetrics) {
        applyDomViewportState(currentMetrics);
      }
    });
  }

  return initial;
}

export function canToggleFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };
  return Boolean(document.fullscreenEnabled || el.requestFullscreen || el.webkitRequestFullscreen);
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

export async function toggleLandscapeFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void>;
  };
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };

  try {
    if (isFullscreenActive()) {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      return false;
    }
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    // Lock landscape orientation where supported (Android Chrome / Surface Duo Edge)
    const orient = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    if (orient?.lock) {
      await orient.lock('landscape').catch(() => undefined);
    }
    syncAppViewport();
    return true;
  } catch {
    return isFullscreenActive();
  }
}
