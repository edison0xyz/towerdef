export interface Vec2 {
  x: number;
  y: number;
}

export type TowerType = 'archer' | 'barracks' | 'mage' | 'artillery';
export type EnemyType = 'goblin' | 'orc' | 'knight' | 'troll';
export type DamageType = 'physical' | 'magic' | 'explosive';
export type SpellType = 'reinforcements' | 'meteor';
export type GameStatus = 'playing' | 'victory' | 'defeat';

export interface TowerLevelStats {
  cost: number; // build cost for level 1, upgrade cost for levels 2 & 3
  damage: number;
  fireRate: number; // attacks per second (0 for barracks)
  range: number; // attack range or barracks rally radius
  splashRadius?: number;
  projectileSpeed?: number;
  // Barracks-specific
  soldierCount?: number;
  soldierHp?: number;
  soldierDamage?: number;
  soldierArmor?: number;
  soldierAttackRate?: number;
  soldierRespawn?: number;
}

export interface TowerDefinition {
  type: TowerType;
  name: string;
  shortName: string;
  description: string;
  damageType: DamageType;
  accentColor: number;
  levels: [TowerLevelStats, TowerLevelStats, TowerLevelStats];
}

export interface EnemyDefinition {
  type: EnemyType;
  name: string;
  maxHp: number;
  speed: number; // px / s
  armor: number; // 0..0.9 physical reduction
  meleeDamage: number;
  meleeRate: number; // attacks / s
  bounty: number;
  livesCost: number;
  radius: number;
  isBoss?: boolean;
  regenPerSec?: number;
  slamSplashRadius?: number;
}

export interface WaveGroup {
  type: EnemyType;
  count: number;
  spacing: number; // seconds between spawns
  delayBefore?: number; // pause before this group begins
}

export interface WaveDefinition {
  index: number; // 1-based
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

export interface TowerEntity {
  id: number;
  plotId: string;
  type: TowerType;
  level: 1 | 2 | 3;
  x: number;
  y: number;
  totalInvested: number;
  cooldown: number;
  maxCooldown: number;
  fireAnim: number; // 0..1 recoil/release decay
  aimAngle: number;
  // Barracks-specific
  rallyPoint: Vec2 | null;
  soldierIds: number[];
  respawnTimers: number[];
}

export interface HeroEntity {
  id: number;
  name: string;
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
  cleaveAnim: number;
  walkPhase: number;
  regenDelay: number;
}

export interface SoldierEntity {
  id: number;
  towerId: number | null; // null if from Reinforcements spell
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
  facing: number; // 1 right, -1 left
  hurtFlash: number;
  attackAnim: number;
  regenDelay: number;
  level: 1 | 2 | 3;
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  pathDistance: number;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number;
  meleeDamage: number;
  meleeRate: number;
  attackCooldown: number;
  bounty: number;
  livesCost: number;
  radius: number;
  engagedBySoldierId: number | null;
  engagedByHero: boolean;
  facing: number;
  hurtFlash: number;
  attackAnim: number;
  walkPhase: number;
  isBoss: boolean;
}

export interface ProjectileEntity {
  id: number;
  kind: 'arrow' | 'magic' | 'shell';
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  targetEnemyId: number | null;
  damage: number;
  damageType: DamageType;
  splashRadius: number;
  speed: number;
  progress: number; // 0..1 for arcing shells
  flightDuration: number;
  elapsed: number;
  arcHeight: number;
  angle: number;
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
  timeRemaining: number;
}

export interface SpellState {
  type: SpellType;
  cooldownRemaining: number;
  maxCooldown: number;
}

export type GameEvent =
  | { type: 'tower_built'; towerId: number; towerType: TowerType; x: number; y: number }
  | { type: 'tower_upgraded'; towerId: number; towerType: TowerType; level: number; x: number; y: number }
  | { type: 'tower_sold'; x: number; y: number; refund: number }
  | { type: 'rally_set'; towerId: number; x: number; y: number }
  | { type: 'projectile_fired'; kind: 'arrow' | 'magic' | 'shell'; x: number; y: number }
  | { type: 'damage_dealt'; x: number; y: number; amount: number; damageType: DamageType; resisted: boolean }
  | { type: 'melee_clash'; x: number; y: number; heavy?: boolean }
  | { type: 'explosion'; x: number; y: number; radius: number; isMeteor: boolean }
  | { type: 'enemy_killed'; x: number; y: number; enemyType: EnemyType; bounty: number }
  | { type: 'enemy_leaked'; x: number; y: number; enemyType: EnemyType; livesLost: number }
  | { type: 'soldier_spawned'; x: number; y: number; isTemporary: boolean }
  | { type: 'soldier_died'; x: number; y: number }
  | { type: 'hero_moved'; x: number; y: number }
  | { type: 'hero_cleave'; x: number; y: number; radius: number }
  | { type: 'hero_leveled_up'; level: number; x: number; y: number }
  | { type: 'hero_died'; x: number; y: number }
  | { type: 'hero_respawned'; x: number; y: number }
  | { type: 'wave_started'; wave: number; earlyBonusGold: number }
  | { type: 'wave_cleared'; wave: number; bonusGold: number }
  | { type: 'spell_cast'; spell: SpellType; x: number; y: number }
  | { type: 'game_ended'; status: 'victory' | 'defeat'; score: number; stars: number };

export interface GameState {
  status: GameStatus;
  paused: boolean;
  speedMultiplier: 1 | 2;
  gold: number;
  lives: number;
  maxLives: number;
  score: number;
  enemiesKilled: number;
  currentWave: number; // 0 before wave 1 starts, 1..8 during waves
  totalWaves: number;
  waveInProgress: boolean;
  spawningActive: boolean;
  waveCountdown: number | null; // null when wave 1 hasn't been started yet or during final wave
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
  spells: Record<SpellType, SpellState>;
  events: GameEvent[];
}

export interface PersistedProgress {
  bestScore: number;
  bestWave: number;
  bestStars: number;
  victories: number;
  muted: boolean;
}
