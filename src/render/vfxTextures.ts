import Phaser from 'phaser';
import { RENDER_DPR } from '../ui/typography.ts';

export const VFX_TEX = {
  SOFT_GLOW: 'vfx-soft-glow',
  FLAME_WISP: 'vfx-flame-wisp',
  SMOKE_PUFF: 'vfx-smoke-puff',
  FROST_FLAKE: 'vfx-frost-flake',
  PLASMA_FLARE: 'vfx-plasma-flare',
} as const;

export const VFX_ATLAS_KEY = 'vfx-batched-atlas';

export const VFX_FRAME = {
  SPARK_DOT: 'spark_dot',
  DECAL_BLOOD: 'decal_blood',
  DECAL_SCORCH: 'decal_scorch',
  PROJ_SHADOW: 'proj_shadow',
  ARROW_NORMAL: 'arrow_normal',
  ARROW_VOLLEY: 'arrow_volley',
  ARROW_RAPID: 'arrow_rapid',
  ICICLE_NORMAL: 'icicle_normal',
  ICICLE_LV4: 'icicle_lv4',
  JAVELIN_NORMAL: 'javelin_normal',
  JAVELIN_HERO: 'javelin_hero',
  JAVELIN_RAPID: 'javelin_rapid',
  SHURIKEN_KNIFE: 'shuriken_knife',
  SHURIKEN_BLUE: 'shuriken_blue',
  SHURIKEN_SHADOW: 'shuriken_shadow',
  MAGIC_ORB: 'magic_orb',
  FIREBALL_NORMAL: 'fireball_normal',
  FIREBALL_BLAST: 'fireball_blast',
  FIREBALL_INFERNO: 'fireball_inferno',
  FIREBALL_TRI: 'fireball_tri',
  SHELL_STONE: 'shell_stone',
  SHELL_CATAPULT: 'shell_catapult',
  SHELL_MACHINE: 'shell_machine',
  SHELL_TANK: 'shell_tank',
} as const;

/**
 * Generates crisp soft-alpha procedural textures once per Phaser game instance
 * for realistic additive fire/lightning glow, billowing smoke, sinking frost mist,
 * crystalline snowflakes, AND a single batched projectile/decal/spark sprite atlas!
 */
export function ensureVfxTextures(scene: Phaser.Scene): void {
  // 1. Smooth radial glow (for ADD-blend fire cores, lava light, lightning coronas, frost aura)
  if (!scene.textures.exists(VFX_TEX.SOFT_GLOW)) {
    const tex = scene.textures.createCanvas(VFX_TEX.SOFT_GLOW, 64, 64);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.24, 'rgba(255,255,255,0.82)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      tex.refresh();
    }
  }

  // 2. Organic teardrop flame tongue (hot base tapering upward into wispy tip)
  if (!scene.textures.exists(VFX_TEX.FLAME_WISP)) {
    const tex = scene.textures.createCanvas(VFX_TEX.FLAME_WISP, 64, 96);
    if (tex) {
      const ctx = tex.getContext();
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.bezierCurveTo(46, 28, 56, 54, 48, 76);
      ctx.bezierCurveTo(42, 89, 22, 89, 16, 76);
      ctx.bezierCurveTo(8, 54, 18, 28, 32, 6);
      ctx.closePath();

      const grad = ctx.createRadialGradient(32, 66, 3, 32, 54, 40);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.35, 'rgba(255,245,220,0.88)');
      grad.addColorStop(0.7, 'rgba(255,210,160,0.42)');
      grad.addColorStop(1.0, 'rgba(255,180,120,0.0)');
      ctx.fillStyle = grad;
      ctx.fill();

      const core = ctx.createRadialGradient(32, 68, 1, 32, 62, 18);
      core.addColorStop(0.0, 'rgba(255,255,255,0.95)');
      core.addColorStop(0.6, 'rgba(255,255,255,0.35)');
      core.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, 64, 96);
      ctx.restore();
      tex.refresh();
    }
  }

  // 3. Multi-lobe cloudy vapor/smoke puff
  if (!scene.textures.exists(VFX_TEX.SMOKE_PUFF)) {
    const tex = scene.textures.createCanvas(VFX_TEX.SMOKE_PUFF, 64, 64);
    if (tex) {
      const ctx = tex.getContext();
      const lobes = [
        { x: 32, y: 32, r: 20, a: 0.55 },
        { x: 22, y: 34, r: 16, a: 0.46 },
        { x: 42, y: 35, r: 16, a: 0.46 },
        { x: 30, y: 23, r: 15, a: 0.44 },
        { x: 35, y: 40, r: 14, a: 0.4 },
      ];
      for (const l of lobes) {
        const g = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, l.r);
        g.addColorStop(0.0, `rgba(255,255,255,${l.a})`);
        g.addColorStop(0.55, `rgba(255,255,255,${l.a * 0.45})`);
        g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
        ctx.fill();
      }
      tex.refresh();
    }
  }

  // 4. Crisp 6-point dendritic crystalline snowflake
  if (!scene.textures.exists(VFX_TEX.FROST_FLAKE)) {
    const tex = scene.textures.createCanvas(VFX_TEX.FROST_FLAKE, 48, 48);
    if (tex) {
      const ctx = tex.getContext();
      const cx = 24;
      const cy = 24;
      const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, 20);
      halo.addColorStop(0.0, 'rgba(220,250,255,0.75)');
      halo.addColorStop(0.6, 'rgba(120,225,255,0.22)');
      halo.addColorStop(1.0, 'rgba(120,225,255,0.0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 48, 48);

      ctx.strokeStyle = 'rgba(255,255,255,0.96)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + cos * 17, cy + sin * 17);
        ctx.stroke();

        ctx.lineWidth = 1.4;
        for (const frac of [0.5, 0.76]) {
          const bx = cx + cos * (17 * frac);
          const by = cy + sin * (17 * frac);
          const bLen = frac < 0.6 ? 6.5 : 4.2;
          for (const dir of [-1, 1]) {
            const ba = a + dir * 0.72;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(ba) * bLen, by + Math.sin(ba) * bLen);
            ctx.stroke();
          }
        }
      }
      tex.refresh();
    }
  }

  // 5. Sharp 4-point anisotropic plasma starburst flare
  if (!scene.textures.exists(VFX_TEX.PLASMA_FLARE)) {
    const tex = scene.textures.createCanvas(VFX_TEX.PLASMA_FLARE, 64, 64);
    if (tex) {
      const ctx = tex.getContext();
      const cx = 32;
      const cy = 32;
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, 24);
      halo.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      halo.addColorStop(0.35, 'rgba(255,255,255,0.65)');
      halo.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 64, 64);

      for (const [rx, ry] of [
        [30, 3.2],
        [3.2, 30],
      ]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(rx, ry);
        const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        sg.addColorStop(0.0, 'rgba(255,255,255,1.0)');
        sg.addColorStop(0.55, 'rgba(255,255,255,0.45)');
        sg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      tex.refresh();
    }
  }

  // 6. Single batched HiDPI atlas for ALL projectiles, blood splatters, scorches & spark particles!
  ensureBatchedVfxAtlas(scene);
}

function ensureBatchedVfxAtlas(scene: Phaser.Scene): void {
  if (scene.textures.exists(VFX_ATLAS_KEY)) return;

  const dpr = RENDER_DPR;
  const W = 512;
  const H = 512;
  const tex = scene.textures.createCanvas(VFX_ATLAS_KEY, Math.round(W * dpr), Math.round(H * dpr));
  if (!tex) return;

  const ctx = tex.getContext();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const addFrame = (name: string, x: number, y: number, w: number, h: number) => {
    tex.add(name, 0, Math.round(x * dpr), Math.round(y * dpr), Math.round(w * dpr), Math.round(h * dpr));
  };

  // --- Row 0 (y=0..64): Arrows & Javelins (pointing right +X, center = (x+w/2, y+h/2)) ---
  const drawArrowFrame = (name: string, x: number, y: number, streak: string, shaft: string, tip: string, fletch: string, rapid: boolean) => {
    const w = 72;
    const h = 24;
    const cx = x + 46;
    const cy = y + h / 2;

    // Wind streak
    ctx.strokeStyle = streak;
    ctx.lineWidth = rapid ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.moveTo(cx - (rapid ? 34 : 26), cy);
    ctx.lineTo(cx - 10, cy);
    ctx.stroke();

    // Shaft
    ctx.strokeStyle = shaft;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy);
    ctx.lineTo(cx + 10, cy);
    ctx.stroke();

    // Arrowhead
    ctx.fillStyle = tip;
    ctx.beginPath();
    ctx.moveTo(cx + 14, cy);
    ctx.lineTo(cx + 7, cy - 3.4);
    ctx.lineTo(cx + 7, cy + 3.4);
    ctx.closePath();
    ctx.fill();

    // Fletching
    ctx.strokeStyle = fletch;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx - 15, cy - 4);
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx - 15, cy + 4);
    ctx.stroke();

    addFrame(name, x, y, w, h);
  };

  drawArrowFrame(VFX_FRAME.ARROW_NORMAL, 4, 4, 'rgba(255,255,255,0.38)', '#f2d79b', '#e2ebf2', '#ffffff', false);
  drawArrowFrame(VFX_FRAME.ARROW_VOLLEY, 80, 4, 'rgba(110,231,183,0.58)', '#f2d79b', '#6ee7b7', '#34d399', false);
  drawArrowFrame(VFX_FRAME.ARROW_RAPID, 156, 4, 'rgba(255,169,77,0.62)', '#ffe066', '#fff3bf', '#ff7b29', true);

  const drawJavelinFrame = (name: string, x: number, y: number, streak: string, shaft: string, heavy: boolean) => {
    const w = 72;
    const h = 24;
    const cx = x + 44;
    const cy = y + h / 2;

    ctx.strokeStyle = streak;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy);
    ctx.lineTo(cx - 9, cy);
    ctx.stroke();

    ctx.strokeStyle = shaft;
    ctx.lineWidth = heavy ? 3 : 2.3;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy);
    ctx.lineTo(cx + 11, cy);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx + 16, cy);
    ctx.lineTo(cx + 7, cy - 3.8);
    ctx.lineTo(cx + 7, cy + 3.8);
    ctx.closePath();
    ctx.fill();

    addFrame(name, x, y, w, h);
  };

  drawJavelinFrame(VFX_FRAME.JAVELIN_NORMAL, 232, 4, 'rgba(186,230,253,0.55)', '#d6b078', false);
  drawJavelinFrame(VFX_FRAME.JAVELIN_HERO, 308, 4, 'rgba(255,228,107,0.6)', '#ffd24c', true);
  drawJavelinFrame(VFX_FRAME.JAVELIN_RAPID, 384, 4, 'rgba(255,107,158,0.62)', '#ffe478', true);

  // --- Row 1 (y=36..92): Icicles, Shuriken Knife, Spinning Stars, Magic Orb ---
  const drawIcicleFrame = (name: string, x: number, y: number, isLv4: boolean) => {
    const w = 76;
    const h = 36;
    const cx = x + 46;
    const cy = y + h / 2;
    const len = isLv4 ? 16 : 13;
    const halfW = isLv4 ? 4.8 : 3.8;

    ctx.strokeStyle = 'rgba(122,231,255,0.55)';
    ctx.lineWidth = isLv4 ? 3.2 : 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.stroke();

    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, isLv4 ? 13 : 10);
    g.addColorStop(0, 'rgba(122,231,255,0.55)');
    g.addColorStop(1, 'rgba(76,201,240,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, isLv4 ? 13 : 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(cx + len, cy);
    ctx.lineTo(cx - 2, cy - halfW);
    ctx.lineTo(cx - len * 0.9, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(cx + len, cy);
    ctx.lineTo(cx - 2, cy + halfW);
    ctx.lineTo(cx - len * 0.9, cy);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.9, cy);
    ctx.lineTo(cx + len, cy);
    ctx.stroke();

    addFrame(name, x, y, w, h);
  };

  drawIcicleFrame(VFX_FRAME.ICICLE_NORMAL, 4, 36, false);
  drawIcicleFrame(VFX_FRAME.ICICLE_LV4, 84, 36, true);

  // Throwing Knife
  {
    const x = 164;
    const y = 36;
    const w = 64;
    const h = 28;
    const cx = x + 38;
    const cy = y + h / 2;
    ctx.strokeStyle = 'rgba(226,232,240,0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy);
    ctx.lineTo(cx - 7, cy);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(cx + 13, cy);
    ctx.lineTo(cx - 3, cy - 3.5);
    ctx.lineTo(cx - 3, cy + 3.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy);
    ctx.lineTo(cx - 9, cy);
    ctx.stroke();
    addFrame(VFX_FRAME.SHURIKEN_KNIFE, x, y, w, h);
  }

  // Spinning 4-point Shurikens (Blue Star & Shadow Star)
  const drawStarFrame = (name: string, x: number, y: number, outerR: number, glowCol: string, bladeCol: string, blade2Col: string, edgeCol: string) => {
    const size = 36;
    const cx = x + size / 2;
    const cy = y + size / 2;
    const innerR = outerR * 0.34;

    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, outerR * 1.45);
    g.addColorStop(0, glowCol);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2;
      const aL = a0 - 0.38;
      const aR = a0 + 0.38;
      const tx = cx + Math.cos(a0) * outerR;
      const ty = cy + Math.sin(a0) * outerR;
      const lx = cx + Math.cos(aL) * innerR;
      const ly = cy + Math.sin(aL) * innerR;
      const rx = cx + Math.cos(aR) * innerR;
      const ry = cy + Math.sin(aR) * innerR;
      ctx.fillStyle = i % 2 === 0 ? bladeCol : blade2Col;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.lineTo(lx, ly);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = edgeCol;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    ctx.fill();
    addFrame(name, x, y, size, size);
  };

  drawStarFrame(VFX_FRAME.SHURIKEN_BLUE, 236, 36, 11, 'rgba(56,189,248,0.5)', '#2563eb', '#38bdf8', '#bae6fd');
  drawStarFrame(VFX_FRAME.SHURIKEN_SHADOW, 276, 36, 9, 'rgba(168,85,247,0.52)', '#c084fc', '#a855f7', '#f5d0fe');

  // Magic Arcane Orb
  {
    const x = 320;
    const y = 36;
    const w = 64;
    const h = 36;
    const cx = x + 42;
    const cy = y + h / 2;

    ctx.strokeStyle = 'rgba(192,132,252,0.58)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy);
    ctx.lineTo(cx - 12, cy + 4);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(168,85,247,0.95)');
    g.addColorStop(0.7, 'rgba(216,180,254,0.4)');
    g.addColorStop(1, 'rgba(168,85,247,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.MAGIC_ORB, x, y, w, h);
  }

  // --- Row 2 (y=84..156): Fireball comets (4 variants, pointing right +X) ---
  const drawFireballFrame = (name: string, x: number, y: number, r: number, isInferno: boolean) => {
    const w = 112;
    const h = 58;
    const cx = x + 80;
    const cy = y + h / 2;

    // Outer crimson wake
    ctx.fillStyle = isInferno ? 'rgba(220,38,38,0.5)' : 'rgba(185,28,28,0.4)';
    ctx.beginPath();
    ctx.moveTo(cx - r * (isInferno ? 4.4 : 3.8), cy);
    ctx.lineTo(cx, cy - r * 1.45);
    ctx.lineTo(cx, cy + r * 1.45);
    ctx.closePath();
    ctx.fill();

    // Mid flame orange wake
    ctx.fillStyle = 'rgba(255,90,31,0.72)';
    ctx.beginPath();
    ctx.moveTo(cx - r * 2.7, cy);
    ctx.lineTo(cx, cy - r * 1.08);
    ctx.lineTo(cx, cy + r * 1.08);
    ctx.closePath();
    ctx.fill();

    // Bright gold inner flame
    ctx.fillStyle = 'rgba(255,183,3,0.9)';
    ctx.beginPath();
    ctx.moveTo(cx - r * 1.75, cy);
    ctx.lineTo(cx, cy - r * 0.72);
    ctx.lineTo(cx, cy + r * 0.72);
    ctx.closePath();
    ctx.fill();

    // Corona + core
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 1.7);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,228,120,0.98)');
    g.addColorStop(0.6, 'rgba(255,123,31,0.92)');
    g.addColorStop(1, 'rgba(255,69,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.7, 0, Math.PI * 2);
    ctx.fill();

    addFrame(name, x, y, w, h);
  };

  drawFireballFrame(VFX_FRAME.FIREBALL_NORMAL, 4, 84, 9.2, false);
  drawFireballFrame(VFX_FRAME.FIREBALL_BLAST, 120, 84, 13, false);
  drawFireballFrame(VFX_FRAME.FIREBALL_INFERNO, 236, 84, 10.5, true);
  drawFireballFrame(VFX_FRAME.FIREBALL_TRI, 352, 84, 7.6, false);

  // --- Row 3 (y=152..216): Artillery Shells (Stone, Catapult, Machine, Siege Tank) ---
  // Stone Boulder
  {
    const x = 4;
    const y = 152;
    const w = 52;
    const h = 36;
    const cx = x + 32;
    const cy = y + h / 2;
    ctx.fillStyle = 'rgba(107,114,128,0.45)';
    ctx.beginPath();
    ctx.arc(cx - 12, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78716c';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(214,211,209,0.88)';
    ctx.beginPath();
    ctx.arc(cx - 2.4, cy - 2.4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.SHELL_STONE, x, y, w, h);
  }

  // Catapult Flaming Boulder
  {
    const x = 62;
    const y = 152;
    const w = 82;
    const h = 48;
    const cx = x + 56;
    const cy = y + h / 2;
    ctx.fillStyle = 'rgba(59,53,50,0.52)';
    ctx.beginPath();
    ctx.arc(cx - 26, cy, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,107,36,0.72)';
    ctx.beginPath();
    ctx.arc(cx - 14, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 18);
    g.addColorStop(0, 'rgba(255,168,60,0.85)');
    g.addColorStop(1, 'rgba(255,69,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#44403c';
    ctx.beginPath();
    ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffa83c';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3, 3.8, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.SHELL_CATAPULT, x, y, w, h);
  }

  // Machine Autocannon Round
  {
    const x = 152;
    const y = 152;
    const w = 64;
    const h = 32;
    const cx = x + 44;
    const cy = y + h / 2;
    ctx.strokeStyle = 'rgba(251,191,36,0.65)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy);
    ctx.lineTo(cx - 4, cy);
    ctx.stroke();
    ctx.fillStyle = 'rgba(245,158,11,0.45)';
    ctx.beginPath();
    ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx + 2.5, cy, 2.8, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.SHELL_MACHINE, x, y, w, h);
  }

  // Siege Tank Heavy Shell
  {
    const x = 224;
    const y = 152;
    const w = 78;
    const h = 44;
    const cx = x + 52;
    const cy = y + h / 2;
    ctx.fillStyle = 'rgba(59,53,50,0.55)';
    ctx.beginPath();
    ctx.arc(cx - 22, cy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,107,36,0.72)';
    ctx.beginPath();
    ctx.arc(cx - 12, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 16);
    g.addColorStop(0, 'rgba(255,107,36,0.75)');
    g.addColorStop(1, 'rgba(255,79,26,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d2026';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffa83c';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.SHELL_TANK, x, y, w, h);
  }

  // Soft elliptical projectile ground shadow
  {
    const x = 310;
    const y = 156;
    const w = 44;
    const h = 24;
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.fillStyle = 'rgba(20, 26, 18, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.PROJ_SHADOW, x, y, w, h);
  }

  // Crisp glowing spark dot (white, tintable to any particle color in 1 draw call!)
  {
    const x = 368;
    const y = 156;
    const size = 24;
    const cx = x + size / 2;
    const cy = y + size / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 10);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    addFrame(VFX_FRAME.SPARK_DOT, x, y, size, size);
  }

  // --- Row 4 (y=220..360): Batched Ground Decals (White-tinted Blood Splatter & Scorch Mark) ---
  // Blood splatter decal (painted in bright neutral grayscale so setTint() cleanly colors red/green/void blood!)
  {
    const x = 8;
    const y = 224;
    const w = 128;
    const h = 76;
    const cx = x + w / 2;
    const cy = y + h / 2;

    // Outer irregular organic splatter pool
    ctx.fillStyle = 'rgba(185, 185, 185, 0.86)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 12, cy + 3, 20, 11, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 15, cy - 2, 18, 10, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Brighter wet specular center
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy - 2, 20, 10.5, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Surrounding droplets baked into the same single sprite!
    const drops: [number, number, number, number][] = [
      [-42, -8, 6.5, 3.8],
      [-35, 16, 5.2, 3.1],
      [40, 12, 7.2, 4.2],
      [38, -14, 5.0, 3.0],
      [6, -24, 5.4, 3.0],
      [-14, 24, 6.0, 3.3],
      [24, 22, 4.4, 2.7],
    ];
    ctx.fillStyle = 'rgba(210, 210, 210, 0.82)';
    for (const [dx, dy, rx, ry] of drops) {
      ctx.beginPath();
      ctx.ellipse(cx + dx, cy + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    addFrame(VFX_FRAME.DECAL_BLOOD, x, y, w, h);
  }

  // Charred explosion scorch crater decal
  {
    const x = 148;
    const y = 224;
    const w = 128;
    const h = 76;
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.58);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
    g.addColorStop(0, 'rgba(20, 14, 10, 0.82)');
    g.addColorStop(0.58, 'rgba(31, 25, 20, 0.56)');
    g.addColorStop(0.85, 'rgba(31, 25, 20, 0.22)');
    g.addColorStop(1, 'rgba(31, 25, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    addFrame(VFX_FRAME.DECAL_SCORCH, x, y, w, h);
  }

  ctx.restore();
  tex.refresh();
}

/**
 * Linearly blends two 0xRRGGBB colors (t in [0, 1]) for smooth blackbody flame ramps.
 */
export function lerpColor(c1: number, c2: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const b = Math.round(b1 + (b2 - b1) * k);
  return (r << 16) | (g << 8) | b;
}

/**
 * Physically-inspired fire blackbody color-temperature ramp:
 * t=0.0 white-hot -> 0.25 bright gold -> 0.55 vivid flame orange -> 0.85 deep crimson -> 1.0 dark ember
 */
export function sampleFireColor(t: number): number {
  if (t < 0.22) return lerpColor(0xfffbe0, 0xffd15c, t / 0.22);
  if (t < 0.52) return lerpColor(0xffd15c, 0xff6b1a, (t - 0.22) / 0.3);
  if (t < 0.82) return lerpColor(0xff6b1a, 0xd62818, (t - 0.52) / 0.3);
  return lerpColor(0xd62818, 0x5c140e, (t - 0.82) / 0.18);
}
