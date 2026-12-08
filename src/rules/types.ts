export interface Vec2 {
  x: number;
  y: number;
}

export type TowerType = 'archer' | 'barracks' | 'ice' | 'mage' | 'artillery' | 'hydra';
export type DamageSourceKey = TowerType | 'hero' | 'spells';
export type ArcherSpecialization = 'multishot' | 'rapid';
export type ArtillerySpecialization = 'machine_cannon' | 'tank_cannon';
export type HydraSpecialization = 'fireblast' | 'tri_hydra';
export type TowerSpecialization = ArcherSpecialization | ArtillerySpecialization | HydraSpecialization;
export type HeroId = 'gerald' | 'lyra' | 'ninja';
export type HeroWeaponSpec = 'greatsword' | 'polearm' | 'twin_bow' | 'greatbow' | 'dual_katana' | 'claw';

export interface HeroRosterDefinition {
  id: HeroId;
  name: string;
  title: string;
  role: string;
  description: string;
  accentColor: number;
  spriteKey: string;
  moveSpeed: number;
  attackRate: number;
  attackRange: number;
  damageType: DamageType;
  abilityName: string;
  abilityCooldown: number;
  abilityRadius: number;
  weaponOptions: [HeroWeaponSpec, HeroWeaponSpec];
  hpMult: number;
  dmgMult: number;
  armorOffset: number;
  critBonus: number;
}
export type EnemyType =
  | 'goblin'
  | 'spider'
  | 'orc'
  | 'berserker'
  | 'bat'
  | 'gargoyle'
  | 'shaman'
  | 'necromancer'
  | 'knight'
  | 'minotaur'
  | 'deathknight'
  | 'dragon'
  | 'elderdragon'
  | 'cinderdrake'
  | 'spellbreaker'
  | 'shadowarcher'
  | 'juggernaut'
  | 'troll'
  | 'yeti'
  | 'golem'
  | 'voiddragon';
export type DamageType = 'physical' | 'magic' | 'explosive' | 'frost' | 'fire';
export type ElementalComboType = 'shatter' | 'thermal_shock' | 'superconduct';
export type TargetingMode = 'first' | 'strongest' | 'weakest' | 'last' | 'closest';
export type SpellType = 'reinforcements' | 'meteor';
export type GameStatus = 'playing' | 'victory' | 'defeat';
export type MapId = 'highlands' | 'frostpeak' | 'caldera' | 'shadowmire' | 'citadel' | 'sunken_dunes' | 'stormspire';
export type BiomeType = 'meadow' | 'snow' | 'volcanic' | 'swamp' | 'abyss' | 'desert' | 'storm';
export type DifficultyId = 'normal' | 'veteran' | 'heroic';
export type DamageBubbleMode = 'graphical' | 'minimal' | 'disable';
export type GraphicsQuality = 'high' | 'balanced' | 'low';

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  description: string;
  lives: number;
  hpMult: number;
  speedMult: number;
  scoreMult: number;
  color: string;
}

export interface TowerLevelStats {
  cost: number;
  damage: number;
  fireRate: number;
  range: number;
  critChance?: number;
  splashRadius?: number;
  projectileSpeed?: number;
  multiTargetCount?: number;
  slowFactor?: number;
  slowDuration?: number;
  freezeDuration?: number;
  icicleDamage?: number;
  icicleFireRate?: number;
  icicleTargetCount?: number;
  burstCount?: number;
  bounceCount?: number;
  bounceRadius?: number;
  bounceDamageMult?: number;
  chainCount?: number;
  chainRadius?: number;
  chainFalloff?: number;
  stunChance?: number;
  stunDuration?: number;
  burnDps?: number;
  burnDuration?: number;
  canHitFlying?: boolean;
  independentHeads?: number;
  knockbackCooldown?: number;
  knockbackMaxTargets?: number;
  knockbackDistance?: number;
  secondaryRange?: number;
  // Standardized Lv.1–5 Secondary Skill (7s -> 6s -> 5s CD; Artillery Catapult 5s)
  spellName?: string;
  spellCooldown?: number;
  spellDamage?: number;
  spellRadius?: number;
  spellMaxTargets?: number;
  spellStunDuration?: number;
  spellHealFraction?: number;
  spellBuffDuration?: number;
  // Standardized Lv.5 Ultimate Skill (10s CD, grand animation + SFX)
  ultimateName?: string;
  ultimateDescription?: string;
  ultimateCooldown?: number;
  ultimateDamage?: number;
  ultimateRadius?: number;
  ultimateDuration?: number;
  ultimateCount?: number;
  ultimateChainCount?: number;
  soldierCount?: number;
  soldierHp?: number;
  soldierDamage?: number;
  soldierArmor?: number;
  soldierAttackRate?: number;
  respawnTime?: number;
}

export interface TowerSpecializationDef<T extends TowerSpecialization = TowerSpecialization> {
  id: T;
  name: string;
  shortName: string;
  description: string;
  accentColor: number;
  lv3Stats: TowerLevelStats;
  lv4Name: string;
  lv4Description: string;
  lv4Stats: TowerLevelStats;
  lv5Name: string;
  lv5Description: string;
  lv5Stats: TowerLevelStats;
  /** Alias for lv3Stats (initial specialization tier at Lv.3) */
  stats: TowerLevelStats;
}

export interface TowerDefinition {
  type: TowerType;
  name: string;
  shortName: string;
  description: string;
  lv3Name?: string;
  lv3Description?: string;
  lv4Name?: string;
  lv4Description?: string;
  lv5Name?: string;
  lv5Description?: string;
  damageType: DamageType;
  accentColor: number;
  canHitFlying: boolean;
  levels: TowerLevelStats[];
}

export interface EnemyDefinition {
  type: EnemyType;
  name: string;
  maxHp: number;
  speed: number;
  armor: number;
  magicResist?: number; // 0..0.8 reduction to magic & frost damage
  fireResist?: number; // 0..0.8 reduction to fire damage
  slowResist?: number; // 0..0.9 reduction to incoming slow factor
  stunResist?: number; // 0..0.8 reduction to stun duration
  enrageSpeedMult?: number; // speed multiplier when below 50% HP
  flying?: boolean;
  splitOnDeath?: { type: EnemyType; count: number };
  targetsHeroRanged?: boolean;
  healAmount?: number;
  healRadius?: number;
  healCooldown?: number;
  meleeDamage: number;
  meleeRate: number;
  bounty: number;
  livesCost: number;
  radius: number;
  isBoss?: boolean;
  regenPerSec?: number;
  slamSplashRadius?: number;
  breathDamage?: number;
  breathRadius?: number;
  breathRange?: number;
  breathCooldown?: number;
  rangedDamage?: number;
  rangedRange?: number;
  rangedCooldown?: number;
}

export interface WaveGroup {
  type: EnemyType;
  count: number;
  spacing: number;
  delayBefore?: number;
  laneIndex?: number; // optional lane override for multi-lane maps; defaults to alternating
}

export interface WaveDefinition {
  index: number;
  title: string;
  preview: string;
  groups: WaveGroup[];
  clearBonus: number;
}

export interface PlotConfig {
  id: string;
  x: number;
  y: number;
}

export interface MapDefinition {
  id: MapId;
  stageNumber: number;
  name: string;
  subtitle: string;
  biome: BiomeType;
  startingGold: number;
  enemyHpMult: number; // balances enemy durability relative to lane length
  worldScale?: number; // optional camera zoom (< 1 = grand-scale zoomed-out battlefield with longer paths)
  controlLanes: Vec2[][]; // control points smoothed via Catmull-Rom spline
  plots: PlotConfig[];
  heroSpawn: Vec2;
  caves: Vec2[];
  castlePos: Vec2;
  streams: Vec2[][];
  natureProps: { x: number; y: number; key: string; scale: number; flip?: boolean }[];
}

export interface TowerEntity {
  id: number;
  plotId: string;
  type: TowerType;
  level: number;
  specialization?: TowerSpecialization;
  targeting: TargetingMode;
  x: number;
  y: number;
  totalInvested: number;
  cooldown: number;
  maxCooldown: number;
  secondaryCooldown: number;
  ultimateCooldown: number;
  fireAnim: number;
  aimAngle: number;
  burstRemaining?: number;
  burstTimer?: number;
  headCooldowns?: number[];
  headFireAnims?: number[];
  headAimAngles?: number[];
  rallyX?: number;
  rallyY?: number;
  respawnTimers?: number[];
}

export type HeroAttackKind = 'melee' | 'throw' | 'bow' | 'spear' | 'slam' | 'storm' | 'rain';

export interface HeroEntity {
  id: number;
  heroId: HeroId;
  name: string;
  x: number;
  y: number;
  rallyX: number;
  rallyY: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  critChance: number;
  attackRange: number;
  damageType: DamageType;
  attackRate: number;
  attackCooldown: number;
  cleaveCooldown: number;
  cleaveMaxCooldown: number;
  cleaveDamage: number;
  cleaveRadius: number;
  auraRadius: number;
  level: number;
  maxLevel: number;
  xp: number;
  xpToNext: number;
  alive: boolean;
  respawnTimer: number;
  maxRespawn: number;
  engagedEnemyId: number | null;
  facing: number;
  hurtFlash: number;
  attackAnim: number;
  attackAnimMax: number;
  attackAngle: number;
  attackKind?: HeroAttackKind;
  attackSwingCount: number;
  cleaveAnim: number;
  sweepAnim: number;
  walkPhase: number;
  regenDelay: number;
  weaponSpec?: HeroWeaponSpec;
  savageBlowTargetId: number | null;
  savageBlowRemaining: number;
  savageBlowTimer: number;
  savageBlowHitIndex: number;
  airAttackCooldown: number;
  // Warrior Giant Two-Handed Sword charge stacks (0..5) & Lv.5+ Map-Wide Rally
  swordChargeStacks: number;
  rallyCooldown: number;
  rallyActiveTimer: number;
  rallyDamageBonus: number;
  // Shinobi Lv.5+ Map-Wide Shadow Tempo Aura (Crit Rate + Attack Speed for ALL towers incl. Mages!)
  shadowAuraCooldown: number;
  shadowAuraActiveTimer: number;
  shadowAuraCritBonus: number;
  shadowAuraSpeedBonus: number;
  // Shinobi Shadow Partner trailing coordinates & animation mirror
  shadowX: number;
  shadowY: number;
  shadowAttackAnim: number;
  shadowAttackAnimMax: number;
  shadowAttackAngle: number;
}

export interface SoldierEntity {
  id: number;
  towerId: number | null;
  slotIndex: number;
  x: number;
  y: number;
  rallyX: number;
  rallyY: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  attackRate: number;
  attackCooldown: number;
  engagedEnemyId: number | null;
  isTemporary: boolean;
  remainingLifetime: number | null;
  maxLifetime: number | null;
  facing: number;
  hurtFlash: number;
  attackAnim: number;
  regenDelay: number;
  level: number;
  critChance: number;
  buffTimer?: number;
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  laneIndex: number;
  x: number;
  y: number;
  pathDistance: number;
  laneOffset: number;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number;
  magicResist: number;
  fireResist: number;
  slowResist: number;
  stunResist: number;
  enrageSpeedMult: number;
  flying: boolean;
  healCooldown: number;
  castAnim: number;
  meleeDamage: number;
  meleeRate: number;
  attackCooldown: number;
  rangedAttackCooldown: number;
  bounty: number;
  livesCost: number;
  radius: number;
  engagedBySoldierId: number | null;
  engagedByHero: boolean;
  slowTimer: number;
  slowFactor: number;
  freezeTimer: number;
  stunTimer: number;
  burnTimer: number;
  burnDps: number;
  burnTickTimer: number;
  burnSource?: DamageSourceKey;
  shockTimer: number;
  comboCooldown?: number;
  armorShredTimer?: number;
  armorShredAmount?: number;
  facing: number;
  hurtFlash: number;
  attackAnim: number;
  walkPhase: number;
  isBoss: boolean;
}

export interface ProjectileEntity {
  id: number;
  kind: 'arrow' | 'magic' | 'shell' | 'icicle' | 'javelin' | 'fireball' | 'shuriken';
  variant?:
    | 'normal'
    | 'volley'
    | 'rapid'
    | 'lv4'
    | 'fireblast'
    | 'tri_hydra'
    | 'knife'
    | 'blue_star'
    | 'shadow_star'
    | 'stone'
    | 'catapult'
    | 'machine'
    | 'tank'
    | 'inferno_bolt';
  source?: DamageSourceKey;
  armorPierce?: number;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  targetEnemyId: number | null;
  damage: number;
  damageType: DamageType;
  critChance?: number;
  splashRadius: number;
  slowFactor?: number;
  slowDuration?: number;
  burnDps?: number;
  burnDuration?: number;
  stunDuration?: number;
  chainCount?: number;
  chainRadius?: number;
  chainFalloff?: number;
  bouncesRemaining?: number;
  bounceRadius?: number;
  bounceDamageMult?: number;
  bounceLaneIndex?: number;
  bouncePathDist?: number;
  hitEnemyIds?: number[];
  speed: number;
  progress: number;
  flightDuration: number;
  elapsed: number;
  arcHeight: number;
  angle: number;
  curveOffset?: number;
  spinDir?: 1 | -1;
  launchOffsetX?: number;
  launchOffsetY?: number;
}

export interface BurnZone {
  id: number;
  source?: DamageSourceKey;
  x: number;
  y: number;
  radius: number;
  dps: number;
  tickTimer: number;
  remaining: number;
  maxDuration: number;
}

export interface StormZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  damagePerStrike: number;
  remaining: number;
  maxDuration: number;
  strikeTimer: number;
  critChance: number;
}

export interface AvalancheEntity {
  id: number;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  distanceTraveled: number;
  maxDistance: number;
  radius: number;
  damage: number;
  freezeDuration: number;
  slowFactor: number;
  slowDuration: number;
  critChance: number;
  hitEnemyIds: number[];
}

export interface PendingMeteor {
  id: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  duration: number;
  damage: number;
  radius: number;
}

export interface SpawnTask {
  type: EnemyType;
  laneIndex: number;
  timeRemaining: number;
}

export interface SpellState {
  type: SpellType;
  cooldownRemaining: number;
  maxCooldown: number;
}

export type LootboxRewardType = 'gold' | 'attack_speed' | 'damage';

export interface LootboxEntity {
  id: number;
  x: number;
  y: number;
  reward: LootboxRewardType;
  age: number;
  ttl: number;
}

export interface ActiveLootBuffs {
  attackSpeedTimer: number;
  attackSpeedBonus: number;
  damageTimer: number;
  damageBonus: number;
}

export type GameEvent =
  | { type: 'tower_built'; towerId: number; towerType: TowerType; x: number; y: number }
  | { type: 'tower_upgraded'; towerId: number; towerType: TowerType; level: number; x: number; y: number }
  | { type: 'tower_sold'; x: number; y: number; refund: number }
  | {
      type: 'projectile_fired';
      kind: 'arrow' | 'magic' | 'shell' | 'icicle' | 'javelin' | 'fireball' | 'shuriken';
      x: number;
      y: number;
      isHeavy?: boolean;
      variant?: string;
    }
  | { type: 'chain_lightning'; points: Vec2[]; level: number }
  | { type: 'frost_nova'; x: number; y: number; radius: number; level: number }
  | { type: 'enemy_stunned'; x: number; y: number; duration: number }
  | { type: 'enemy_frozen'; x: number; y: number; duration: number }
  | { type: 'enemy_thawed'; x: number; y: number; radius: number; shattered: boolean }
  | { type: 'dragon_breath'; fromX: number; fromY: number; toX: number; toY: number; radius: number; isVoid: boolean }
  | { type: 'enemy_ranged_attack'; fromX: number; fromY: number; toX: number; toY: number; color: number }
  | {
      type: 'archer_windblast';
      fromX: number;
      fromY: number;
      angle: number;
      range: number;
      pushedTargets: { fromX: number; fromY: number; toX: number; toY: number }[];
    }
  | {
      type: 'mage_tempest';
      fromX: number;
      fromY: number;
      strikes: Vec2[];
    }
  | {
      type: 'mage_thunder_spear';
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    }
  | {
      type: 'ult_mage_storm';
      x: number;
      y: number;
      radius: number;
      duration: number;
    }
  | {
      type: 'ult_mage_storm_bolt';
      x: number;
      y: number;
      targetX: number;
      targetY: number;
    }
  | {
      type: 'ult_ice_avalanche';
      id: number;
      x: number;
      y: number;
      angle: number;
      maxDistance: number;
      radius: number;
    }
  | {
      type: 'ult_archer_rain';
      x: number;
      y: number;
      radius: number;
      arrowCount: number;
    }
  | {
      type: 'ult_fire_inferno';
      x: number;
      y: number;
      mapRadius: number;
      boltCount: number;
    }
  | {
      type: 'ult_artillery_bombardment';
      x: number;
      y: number;
      targets: Vec2[];
      radius: number;
    }
  | {
      type: 'ult_barracks_charge';
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'hero_shinobi_aura';
      x: number;
      y: number;
      critPct: number;
      speedPct: number;
      duration: number;
    }
  | {
      type: 'hydra_inferno_nova';
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'artillery_barrage';
      fromX: number;
      fromY: number;
      targets: Vec2[];
    }
  | {
      type: 'barracks_warhorn';
      x: number;
      y: number;
      radius: number;
      healedPositions: Vec2[];
    }
  | { type: 'barracks_rally_moved'; towerId: number; x: number; y: number }
  | { type: 'enemy_healed'; x: number; y: number; radius: number; amount: number }
  | {
      type: 'damage_dealt';
      enemyId?: number;
      x: number;
      y: number;
      amount: number;
      damageType: DamageType;
      resisted: boolean;
      isCrit: boolean;
      source?: DamageSourceKey;
      stackIndex?: number;
    }
  | { type: 'melee_clash'; x: number; y: number; heavy?: boolean; isHero?: boolean }
  | { type: 'explosion'; x: number; y: number; radius: number; isMeteor: boolean; isFireblast?: boolean }
  | { type: 'enemy_killed'; x: number; y: number; enemyType: EnemyType; bounty: number; facing: number }
  | { type: 'enemy_leaked'; x: number; y: number; enemyType: EnemyType; livesLost: number }
  | { type: 'soldier_spawned'; x: number; y: number; isTemporary: boolean }
  | { type: 'soldier_died'; x: number; y: number }
  | { type: 'hero_moved'; x: number; y: number }
  | { type: 'hero_cleave'; x: number; y: number; radius: number }
  | { type: 'hero_sword_storm'; x: number; y: number; radius: number; charges: number }
  | { type: 'hero_earthshatter'; x: number; y: number; angle: number; length: number; width: number }
  | { type: 'hero_warrior_rally'; x: number; y: number; bonusPct: number; duration: number }
  | { type: 'hero_arrow_rain'; x: number; y: number; radius: number }
  | { type: 'hero_ninja_spear'; fromX: number; fromY: number; angle: number; length: number; isShadow?: boolean }
  | { type: 'hero_ninja_explosion'; x: number; y: number; radius: number; isShadow?: boolean }
  | { type: 'hero_savage_slash'; x: number; y: number; hitIndex: number; isShadow?: boolean }
  | { type: 'hero_polearm_sweep'; x: number; y: number; facing: number; radius: number }
  | {
      type: 'hero_attack_fx';
      heroId: HeroId;
      weaponSpec?: HeroWeaponSpec;
      kind: HeroAttackKind;
      x: number;
      y: number;
      angle: number;
      facing: number;
      swingIndex: number;
      isShadow?: boolean;
      isBlueStar?: boolean;
    }
  | {
      type: 'shuriken_impact';
      x: number;
      y: number;
      angle: number;
      variant: 'knife' | 'blue_star' | 'shadow_star';
    }
  | { type: 'rampage_started'; tier: number }
  | { type: 'rampage_tier_up'; tier: number }
  | { type: 'hero_weapon_chosen'; weapon: HeroWeaponSpec; x: number; y: number }
  | { type: 'hero_leveled_up'; level: number; x: number; y: number }
  | { type: 'hero_died'; x: number; y: number }
  | { type: 'hero_respawned'; x: number; y: number }
  | { type: 'wave_started'; wave: number; earlyBonusGold: number }
  | { type: 'wave_cleared'; wave: number; bonusGold: number }
  | { type: 'spell_cast'; spell: SpellType; x: number; y: number }
  | { type: 'lootbox_spawned'; id: number; x: number; y: number; reward: LootboxRewardType }
  | {
      type: 'lootbox_opened';
      id: number;
      x: number;
      y: number;
      reward: LootboxRewardType;
      goldAmount?: number;
      bonusPct?: number;
      duration?: number;
    }
  | {
      type: 'elemental_combo';
      combo: ElementalComboType;
      x: number;
      y: number;
      bonusDamage: number;
      arcToX?: number;
      arcToY?: number;
    }
  | { type: 'game_ended'; status: 'victory' | 'defeat'; score: number; stars: number };

export interface GameState {
  mapId: MapId;
  difficulty: DifficultyId;
  status: GameStatus;
  paused: boolean;
  speedMultiplier: 1 | 2 | 3;
  autoCallWave?: boolean;
  gold: number;
  lives: number;
  maxLives: number;
  score: number;
  enemiesKilled: number;
  currentWave: number;
  totalWaves: number;
  waveInProgress: boolean;
  spawningActive: boolean;
  waveCountdown: number | null;
  waveCountdownMax: number;
  canCallNextWave: boolean;
  spawnQueue: SpawnTask[];
  elapsedTime: number;
  nextEntityId: number;
  towers: TowerEntity[];
  soldiers: SoldierEntity[];
  hero: HeroEntity;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  pendingMeteors: PendingMeteor[];
  burnZones: BurnZone[];
  stormZones: StormZone[];
  avalanches: AvalancheEntity[];
  lootboxes: LootboxEntity[];
  lootboxSpawnTimer: number;
  lootBuffs: ActiveLootBuffs;
  lastLeakTime: number;
  lootboxesOpened: number;
  spells: Record<SpellType, SpellState>;
  damageStats: Record<DamageSourceKey, number>;
  rampageMode: boolean;
  rampageElapsed: number;
  rampageTier: number;
  rampageSpawnTimer: number;
  rampageBossTimer: number;
  rampageKills: number;
  events: GameEvent[];
}

export interface MapRecord {
  bestScore: number;
  bestWave: number;
  bestStars: number;
  bestRampageSeconds?: number;
  bestRampageKills?: number;
}

export interface PersistedProgress {
  version?: number;
  bestScore: number;
  bestWave: number;
  bestStars: number;
  victories: number;
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  shakeStrength: number;
  reduceFlashing: boolean;
  graphicsQuality: GraphicsQuality;
  autoCallWave: boolean;
  damageBubbleMode: DamageBubbleMode;
  lastMapId: MapId;
  lastDifficulty: DifficultyId;
  lastHeroId: HeroId;
  mapRecords: Record<MapId, MapRecord>;
}
