import Phaser from 'phaser';
import type { ProjectileEntity } from '../rules/types.ts';
import { RENDER_DPR } from '../ui/typography.ts';
import { ensureVfxTextures, VFX_ATLAS_KEY, VFX_FRAME } from './vfxTextures.ts';

interface ProjectileMeta {
  frame: string;
  originX: number;
  originY: number;
  spinRate?: number;
  trailFrame?: string;
  hasGhostStars?: boolean;
  hasGroundShadow?: boolean;
  shadowScaleX?: number;
  shadowScaleY?: number;
}

function getProjectileMeta(p: ProjectileEntity): ProjectileMeta {
  switch (p.kind) {
    case 'arrow':
      return {
        frame:
          p.variant === 'volley'
            ? VFX_FRAME.ARROW_VOLLEY
            : p.variant === 'rapid'
              ? VFX_FRAME.ARROW_RAPID
              : VFX_FRAME.ARROW_NORMAL,
        originX: 46 / 72,
        originY: 0.5,
      };
    case 'icicle':
      return {
        frame: p.variant === 'lv4' ? VFX_FRAME.ICICLE_LV4 : VFX_FRAME.ICICLE_NORMAL,
        originX: 46 / 76,
        originY: 0.5,
      };
    case 'javelin':
      return {
        frame:
          p.variant === 'rapid'
            ? VFX_FRAME.JAVELIN_RAPID
            : p.variant === 'lv4'
              ? VFX_FRAME.JAVELIN_HERO
              : VFX_FRAME.JAVELIN_NORMAL,
        originX: 44 / 72,
        originY: 0.5,
      };
    case 'shuriken':
      if (p.variant === 'blue_star') {
        return {
          frame: VFX_FRAME.SHURIKEN_BLUE,
          originX: 0.5,
          originY: 0.5,
          spinRate: 44,
          trailFrame: VFX_FRAME.SHURIKEN_TRAIL_BLUE,
          hasGhostStars: true,
        };
      }
      if (p.variant === 'shadow_star') {
        return {
          frame: VFX_FRAME.SHURIKEN_SHADOW,
          originX: 0.5,
          originY: 0.5,
          spinRate: 42,
          trailFrame: VFX_FRAME.SHURIKEN_TRAIL_SHADOW,
          hasGhostStars: true,
        };
      }
      return {
        frame: VFX_FRAME.SHURIKEN_KNIFE,
        originX: 0.5,
        originY: 0.5,
        spinRate: 36,
        trailFrame: VFX_FRAME.SHURIKEN_TRAIL_STEEL,
        hasGhostStars: true,
      };
    case 'magic':
      return { frame: VFX_FRAME.MAGIC_ORB, originX: 42 / 64, originY: 0.5 };
    case 'fireball':
      return {
        frame:
          p.variant === 'fireblast'
            ? VFX_FRAME.FIREBALL_BLAST
            : p.variant === 'inferno_bolt'
              ? VFX_FRAME.FIREBALL_INFERNO
              : p.variant === 'tri_hydra'
                ? VFX_FRAME.FIREBALL_TRI
                : VFX_FRAME.FIREBALL_NORMAL,
        originX: 80 / 112,
        originY: 0.5,
      };
    default: {
      if (p.variant === 'stone') {
        return {
          frame: VFX_FRAME.SHELL_STONE,
          originX: 32 / 52,
          originY: 0.5,
          hasGroundShadow: true,
          shadowScaleX: 0.55,
          shadowScaleY: 0.55,
        };
      }
      if (p.variant === 'catapult') {
        return {
          frame: VFX_FRAME.SHELL_CATAPULT,
          originX: 56 / 82,
          originY: 0.5,
          hasGroundShadow: true,
          shadowScaleX: 0.85,
          shadowScaleY: 0.85,
        };
      }
      if (p.variant === 'machine') {
        return {
          frame: VFX_FRAME.SHELL_MACHINE,
          originX: 44 / 64,
          originY: 0.5,
          hasGroundShadow: true,
          shadowScaleX: 0.45,
          shadowScaleY: 0.45,
        };
      }
      return {
        frame: VFX_FRAME.SHELL_TANK,
        originX: 52 / 78,
        originY: 0.5,
        hasGroundShadow: true,
        shadowScaleX: 0.72,
        shadowScaleY: 0.72,
      };
    }
  }
}

/**
 * Pooled GPU-batched sprite renderer for all active projectiles.
 * Replaces per-frame Graphics tessellation with 1 single WebGL texture batch!
 */
export class ProjectileRenderer {
  private scene: Phaser.Scene;
  private bodyPool: Phaser.GameObjects.Image[] = [];
  private trailPool: Phaser.GameObjects.Image[] = [];
  private shadowPool: Phaser.GameObjects.Image[] = [];
  private baseScale: number;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    ensureVfxTextures(scene);
    this.baseScale = 1 / RENDER_DPR;
  }

  public sync(projectiles: ProjectileEntity[]): void {
    let bodyIdx = 0;
    let trailIdx = 0;
    let shadowIdx = 0;

    const acquireTrail = (frame: string, depth: number): Phaser.GameObjects.Image => {
      let spr = this.trailPool[trailIdx];
      if (!spr) {
        spr = this.scene.add.image(0, 0, VFX_ATLAS_KEY, frame).setDepth(depth);
        this.trailPool.push(spr);
      } else {
        if (spr.frame.name !== frame) spr.setFrame(frame);
        if (spr.depth !== depth) spr.setDepth(depth);
      }
      trailIdx++;
      return spr;
    };

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      const meta = getProjectileMeta(p);
      const prog = Math.max(0, Math.min(1, p.progress || p.elapsed / Math.max(0.05, p.flightDuration)));

      // Compute graceful visual flight position & tangent angle (preserves exact simulation hit timing!)
      const loX = p.launchOffsetX ? (1 - prog) * p.launchOffsetX : 0;
      const loY = p.launchOffsetY ? (1 - prog) * p.launchOffsetY : 0;
      let drawX = p.x + loX;
      let drawY = p.y + loY;
      let travelAngle = p.angle;

      if (p.kind === 'shuriken' && p.curveOffset) {
        const chordX = p.targetX - p.fromX;
        const chordY = p.targetY - p.fromY;
        const chordLen = Math.max(1, Math.hypot(chordX, chordY));
        const perpX = -chordY / chordLen;
        const perpY = chordX / chordLen;
        const curveShift = Math.sin(prog * Math.PI) * p.curveOffset;
        drawX += perpX * curveShift;
        drawY += perpY * curveShift;
        // True instantaneous tangent along the curved whip-arc!
        const dCurve = Math.cos(prog * Math.PI) * Math.PI * p.curveOffset;
        travelAngle = Math.atan2(chordY + perpY * dCurve, chordX + perpX * dCurve);
      } else if ((p.kind === 'arrow' || p.kind === 'javelin') && p.arcHeight > 0) {
        const lift = 4 * p.arcHeight * prog * (1 - prog);
        drawY -= lift;
        const chordX = p.targetX - p.fromX;
        const chordY = p.targetY - p.fromY;
        const dLift = 4 * p.arcHeight * (1 - 2 * prog);
        travelAngle = Math.atan2(chordY - dLift, chordX);
      }

      // Optional ground shadow beneath arcing artillery shells
      if (meta.hasGroundShadow) {
        let sh = this.shadowPool[shadowIdx];
        if (!sh) {
          sh = this.scene.add
            .image(0, 0, VFX_ATLAS_KEY, VFX_FRAME.PROJ_SHADOW)
            .setDepth(25.2)
            .setOrigin(0.5);
          this.shadowPool.push(sh);
        }
        const linearX = p.fromX + (p.targetX - p.fromX) * p.progress;
        const linearY = p.fromY + (p.targetY - p.fromY) * p.progress;
        sh.setPosition(linearX, linearY + 4)
          .setScale(this.baseScale * (meta.shadowScaleX ?? 0.6), this.baseScale * (meta.shadowScaleY ?? 0.6))
          .setVisible(true);
        shadowIdx++;
      }

      const spinDir = p.spinDir ?? 1;
      const spinAngle = meta.spinRate ? p.elapsed * meta.spinRate * spinDir + p.id * 1.7 : travelAngle;

      // High-speed ninja throwing-star slipstream ribbon + spinning ghost afterimages!
      if (meta.trailFrame) {
        const ribbon = acquireTrail(meta.trailFrame, 25.6);
        const speedStretch = Math.min(1.15, 0.45 + prog * 1.6);
        ribbon
          .setOrigin(86 / 96, 0.5)
          .setPosition(drawX, drawY)
          .setRotation(travelAngle)
          .setScale(this.baseScale * speedStretch, this.baseScale * 0.92)
          .setAlpha(0.86)
          .setVisible(true);
      }

      if (meta.hasGhostStars && p.elapsed > 0.012) {
        const cos = Math.cos(travelAngle);
        const sin = Math.sin(travelAngle);
        for (let gIdx = 1; gIdx <= 2; gIdx++) {
          const backDist = gIdx * 12;
          const ghost = acquireTrail(meta.frame, 25.75 - gIdx * 0.05);
          ghost
            .setOrigin(0.5, 0.5)
            .setPosition(drawX - cos * backDist, drawY - sin * backDist)
            .setRotation(spinAngle - gIdx * 0.55 * spinDir)
            .setScale(this.baseScale * (1 - gIdx * 0.14))
            .setAlpha(gIdx === 1 ? 0.46 : 0.22)
            .setVisible(true);
        }
      }

      let spr = this.bodyPool[bodyIdx];
      if (!spr) {
        spr = this.scene.add.image(0, 0, VFX_ATLAS_KEY, meta.frame).setDepth(26);
        this.bodyPool.push(spr);
      } else if (spr.frame.name !== meta.frame) {
        spr.setFrame(meta.frame);
      }

      spr
        .setOrigin(meta.originX, meta.originY)
        .setPosition(drawX, drawY)
        .setRotation(spinAngle)
        .setScale(this.baseScale)
        .setAlpha(1)
        .setVisible(true);
      bodyIdx++;
    }

    // Hide unused pooled sprites without destroying them (zero GC churn)
    for (let i = bodyIdx; i < this.bodyPool.length; i++) {
      if (this.bodyPool[i].visible) this.bodyPool[i].setVisible(false);
    }
    for (let i = trailIdx; i < this.trailPool.length; i++) {
      if (this.trailPool[i].visible) this.trailPool[i].setVisible(false);
    }
    for (let i = shadowIdx; i < this.shadowPool.length; i++) {
      if (this.shadowPool[i].visible) this.shadowPool[i].setVisible(false);
    }
  }

  public destroy(): void {
    for (const s of this.bodyPool) s.destroy();
    for (const s of this.trailPool) s.destroy();
    for (const s of this.shadowPool) s.destroy();
    this.bodyPool.length = 0;
    this.trailPool.length = 0;
    this.shadowPool.length = 0;
  }
}
