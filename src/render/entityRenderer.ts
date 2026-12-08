import Phaser from 'phaser';
import type { ProjectileEntity } from '../rules/types.ts';
import { RENDER_DPR } from '../ui/typography.ts';
import { ensureVfxTextures, VFX_ATLAS_KEY, VFX_FRAME } from './vfxTextures.ts';

interface ProjectileMeta {
  frame: string;
  originX: number;
  originY: number;
  spinRate?: number;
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
        return { frame: VFX_FRAME.SHURIKEN_BLUE, originX: 0.5, originY: 0.5, spinRate: 26 };
      }
      if (p.variant === 'shadow_star') {
        return { frame: VFX_FRAME.SHURIKEN_SHADOW, originX: 0.5, originY: 0.5, spinRate: 26 };
      }
      return { frame: VFX_FRAME.SHURIKEN_KNIFE, originX: 38 / 64, originY: 0.5 };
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
  private shadowPool: Phaser.GameObjects.Image[] = [];
  private baseScale: number;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    ensureVfxTextures(scene);
    this.baseScale = 1 / RENDER_DPR;
  }

  public sync(projectiles: ProjectileEntity[]): void {
    let bodyIdx = 0;
    let shadowIdx = 0;

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      const meta = getProjectileMeta(p);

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

      let spr = this.bodyPool[bodyIdx];
      if (!spr) {
        spr = this.scene.add.image(0, 0, VFX_ATLAS_KEY, meta.frame).setDepth(26);
        this.bodyPool.push(spr);
      } else if (spr.frame.name !== meta.frame) {
        spr.setFrame(meta.frame);
      }

      const rot = meta.spinRate ? p.elapsed * meta.spinRate + p.id : p.angle;
      spr
        .setOrigin(meta.originX, meta.originY)
        .setPosition(p.x, p.y)
        .setRotation(rot)
        .setScale(this.baseScale)
        .setVisible(true);
      bodyIdx++;
    }

    // Hide unused pooled sprites without destroying them (zero GC churn)
    for (let i = bodyIdx; i < this.bodyPool.length; i++) {
      if (this.bodyPool[i].visible) this.bodyPool[i].setVisible(false);
    }
    for (let i = shadowIdx; i < this.shadowPool.length; i++) {
      if (this.shadowPool[i].visible) this.shadowPool[i].setVisible(false);
    }
  }

  public destroy(): void {
    for (const s of this.bodyPool) s.destroy();
    for (const s of this.shadowPool) s.destroy();
    this.bodyPool.length = 0;
    this.shadowPool.length = 0;
  }
}
