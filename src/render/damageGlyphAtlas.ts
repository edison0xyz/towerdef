import Phaser from 'phaser';
import { RENDER_DPR } from '../ui/typography.ts';

export const DAMAGE_GLYPH_ATLAS = 'vfx-damage-glyphs';

export type GlyphStyle = 'ms_n' | 'ms_c' | 'min_h' | 'min_o' | 'min_c';

export interface GlyphMetric {
  frame: string;
  advance: number;
  cellW: number;
  cellH: number;
}

const glyphMetrics = new Map<string, GlyphMetric>();

/**
 * Returns the logical kerning advance (in game px, pre-DPR) for a baked glyph frame.
 */
export function getDamageGlyphMetric(frame: string): GlyphMetric {
  return glyphMetrics.get(frame) ?? { frame, advance: 14, cellW: 36, cellH: 44 };
}

/**
 * Pre-bakes all MapleStory & Minimal damage digits (0-9, '!') plus the golden 7-point
 * crit starburst into ONE single HiDPI Phaser CanvasTexture with named frames.
 * Eliminates 100% of per-hit Canvas2D redraws and gl.texImage2D GPU texture uploads!
 */
export function ensureDamageGlyphAtlas(scene: Phaser.Scene): void {
  if (scene.textures.exists(DAMAGE_GLYPH_ATLAS) && glyphMetrics.size > 0) return;
  if (scene.textures.exists(DAMAGE_GLYPH_ATLAS)) {
    scene.textures.remove(DAMAGE_GLYPH_ATLAS);
  }

  const dpr = RENDER_DPR;
  const logicalW = 560;
  const logicalH = 260;
  const tex = scene.textures.createCanvas(
    DAMAGE_GLYPH_ATLAS,
    Math.round(logicalW * dpr),
    Math.round(logicalH * dpr),
  );
  if (!tex) return;

  const ctx = tex.getContext();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, logicalW, logicalH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const registerFrame = (name: string, x: number, y: number, w: number, h: number, advance: number) => {
    const px = Math.round(x * dpr);
    const py = Math.round(y * dpr);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    tex.add(name, 0, px, py, pw, ph);
    glyphMetrics.set(name, { frame: name, advance, cellW: w, cellH: h });
  };

  // Row 0 (y=0, h=52): MapleStory Normal digits 0..9 (orange-red -> golden yellow)
  const paintMapleRow = (prefix: 'ms_n' | 'ms_c', rowY: number, isCrit: boolean) => {
    const cellW = 44;
    const cellH = 52;
    const fontSize = isCrit ? 30 : 28;
    ctx.font = `900 ${fontSize}px "Fredoka", "Trebuchet MS", system-ui, sans-serif`;

    for (let d = 0; d <= 9; d++) {
      const ch = String(d);
      const x = d * cellW;
      const cx = x + cellW * 0.5;
      const cy = rowY + cellH * 0.52;

      // Pass A: Thick jet-black outer outline
      ctx.strokeStyle = '#12090d';
      ctx.lineWidth = isCrit ? 10.2 : 9.0;
      ctx.strokeText(ch, cx, cy);

      // Pass B: Crisp white inner outline
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isCrit ? 5.0 : 4.2;
      ctx.strokeText(ch, cx, cy);

      // Pass C: Signature vertical gradient fill
      const grad = ctx.createLinearGradient(0, cy - fontSize * 0.52, 0, cy + fontSize * 0.52);
      if (isCrit) {
        grad.addColorStop(0.0, '#ff1738');
        grad.addColorStop(0.45, '#ff267e');
        grad.addColorStop(1.0, '#ff68cf');
      } else {
        grad.addColorStop(0.0, '#ff531a');
        grad.addColorStop(0.48, '#ff9814');
        grad.addColorStop(1.0, '#ffe438');
      }
      ctx.fillStyle = grad;
      ctx.fillText(ch, cx, cy);

      const adv = Math.max(17, ctx.measureText(ch).width + (isCrit ? 4.8 : 4.2));
      registerFrame(`${prefix}_${d}`, x, rowY, cellW, cellH, adv);
    }
  };

  paintMapleRow('ms_n', 0, false);
  paintMapleRow('ms_c', 56, true);

  // Crit 7-point golden-white starburst at (456, 4), size 64x64
  {
    const sx = 456;
    const sy = 4;
    const sw = 64;
    const sh = 64;
    const bx = sx + sw * 0.5;
    const by = sy + sh * 0.5;

    const glow = ctx.createRadialGradient(bx, by, 2, bx, by, 25);
    glow.addColorStop(0, 'rgba(255, 255, 240, 0.98)');
    glow.addColorStop(0.45, 'rgba(255, 212, 64, 0.85)');
    glow.addColorStop(1, 'rgba(255, 160, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, 25, 0, Math.PI * 2);
    ctx.fill();

    const drawStar = (outerR: number, innerR: number, fill: string) => {
      const spikes = 7;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes - Math.PI * 0.82;
        const r = i % 2 === 0 ? outerR * (i === 0 || i === 12 ? 1.18 : 0.94) : innerR;
        const px = bx + Math.cos(a) * r;
        const py = by + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawStar(21, 8, '#ffbe26');
    drawStar(16, 6.2, '#ffffff');
    registerFrame('ms_star', sx, sy, sw, sh, 20);
  }

  // Minimal digit rows (Hero gold, Other amber, Crit pink + '!')
  const paintMinimalRow = (prefix: 'min_h' | 'min_o' | 'min_c', rowY: number, color: string, fontSize: number, strokeW: number) => {
    const cellW = 28;
    const cellH = 34;
    ctx.font = `800 ${fontSize}px "Fredoka", "Trebuchet MS", system-ui, sans-serif`;
    const chars = prefix === 'min_c' ? ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '!'] : ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    chars.forEach((ch, idx) => {
      const x = idx * cellW;
      const cx = x + cellW * 0.5;
      const cy = rowY + cellH * 0.52;
      ctx.strokeStyle = 'rgba(12, 9, 14, 0.92)';
      ctx.lineWidth = strokeW;
      ctx.strokeText(ch, cx, cy);
      ctx.fillStyle = color;
      ctx.fillText(ch, cx, cy);
      const adv = Math.max(9.5, ctx.measureText(ch).width + strokeW * 0.48);
      const key = ch === '!' ? `${prefix}_bang` : `${prefix}_${ch}`;
      registerFrame(key, x, rowY, cellW, cellH, adv);
    });
  };

  paintMinimalRow('min_h', 120, '#ffe066', 16, 3.6);
  paintMinimalRow('min_o', 160, '#ffd17a', 14, 3.4);
  paintMinimalRow('min_c', 200, '#ff79c6', 18, 4.2);

  ctx.restore();
  tex.refresh();
}
