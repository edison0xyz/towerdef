import Phaser from 'phaser';

export const VFX_TEX = {
  SOFT_GLOW: 'vfx-soft-glow',
  FLAME_WISP: 'vfx-flame-wisp',
  SMOKE_PUFF: 'vfx-smoke-puff',
  FROST_FLAKE: 'vfx-frost-flake',
  PLASMA_FLARE: 'vfx-plasma-flare',
} as const;

/**
 * Generates crisp soft-alpha procedural textures once per Phaser game instance
 * for realistic additive fire/lightning glow, billowing smoke, sinking frost mist,
 * and crystalline snowflakes without external asset overhead.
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

      // Inner bright teardrop core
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

  // 3. Multi-lobe cloudy vapor/smoke puff (used for both rising fire smoke and sinking cold frost mist!)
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

  // 4. Crisp 6-point dendritic crystalline snowflake (for Frost Bolts & Frost Nova blizzard!)
  if (!scene.textures.exists(VFX_TEX.FROST_FLAKE)) {
    const tex = scene.textures.createCanvas(VFX_TEX.FROST_FLAKE, 48, 48);
    if (tex) {
      const ctx = tex.getContext();
      const cx = 24;
      const cy = 24;
      // Soft icy halo behind crystal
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

        // Side dendritic branches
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

  // 5. Sharp 4-point anisotropic plasma starburst flare (lightning nodes, snap-freeze & flash!)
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

      // Horizontal & vertical lens spikes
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
