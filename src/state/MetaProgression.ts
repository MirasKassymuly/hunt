import {
  HERO_CLASSES,
  META_UPGRADES,
  META_UPGRADE_IDS,
  getMetaXpRequired,
  type HeroClassId,
  type MetaUpgradeId,
} from '../config/MetaConfig';

const SAVE_KEY = 'hunt_meta_save_v1';

export interface MetaSaveData {
  gold: number;
  metaLevel: number;
  metaXp: number;
  selectedClass: HeroClassId;
  upgrades: Record<MetaUpgradeId, number>;
  stats: {
    totalRuns: number;
    totalKills: number;
    bestTimeSec: number;
    bestLevel: number;
  };
}

export interface ComputedMetaBonuses {
  bonusHp: number;
  damageMult: number;
  speedMult: number;
  goldMult: number;
  metaXpMult: number;
  magnetMult: number;
  dashCooldownMult: number;
}

export interface RunInputSummary {
  elapsedSec: number;
  kills: number;
  level: number;
  goldCollected: number;
}

export interface RunRewardReport {
  goldCollected: number;
  goldBonus: number;
  totalGoldEarned: number;
  metaXpEarned: number;
  prevMetaLevel: number;
  newMetaLevel: number;
  prevMetaXp: number;
  newMetaXp: number;
  newMetaXpRequired: number;
  unlockedMessages: string[];
  isNewBestTime: boolean;
}

function createDefaultSave(): MetaSaveData {
  return {
    gold: 0,
    metaLevel: 1,
    metaXp: 0,
    selectedClass: 'mage',
    upgrades: {
      meta_vitality: 0,
      meta_might: 0,
      meta_swiftness: 0,
      meta_greed: 0,
      meta_wisdom: 0,
      meta_magnet: 0,
      meta_dash: 0,
    },
    stats: {
      totalRuns: 0,
      totalKills: 0,
      bestTimeSec: 0,
      bestLevel: 1,
    },
  };
}

class MetaProgressionManager {
  private data: MetaSaveData;

  constructor() {
    this.data = this.load();
  }

  public get save(): Readonly<MetaSaveData> {
    return this.data;
  }

  public get metaXpRequired(): number {
    return getMetaXpRequired(this.data.metaLevel);
  }

  public isClassUnlocked(classId: HeroClassId): boolean {
    return this.data.metaLevel >= HERO_CLASSES[classId].unlockMetaLevel;
  }

  public selectClass(classId: HeroClassId): boolean {
    if (!this.isClassUnlocked(classId)) return false;
    this.data.selectedClass = classId;
    this.persist();
    return true;
  }

  public getUpgradeRank(id: MetaUpgradeId): number {
    return this.data.upgrades[id] ?? 0;
  }

  public getNextUpgradeCost(id: MetaUpgradeId): number | null {
    const def = META_UPGRADES[id];
    const rank = this.getUpgradeRank(id);
    if (rank >= def.maxRank) return null;
    return def.costs[rank] ?? def.costs[def.costs.length - 1];
  }

  public canAffordUpgrade(id: MetaUpgradeId): boolean {
    const cost = this.getNextUpgradeCost(id);
    return cost !== null && this.data.gold >= cost;
  }

  public buyUpgrade(id: MetaUpgradeId): boolean {
    const cost = this.getNextUpgradeCost(id);
    if (cost === null || this.data.gold < cost) return false;

    this.data.gold -= cost;
    this.data.upgrades[id] = this.getUpgradeRank(id) + 1;
    this.persist();
    return true;
  }

  public getComputedBonuses(): ComputedMetaBonuses {
    const u = this.data.upgrades;
    const lvl = this.data.metaLevel;
    // Account level passive perks:
    // Lv2+: +5% base damage; Lv4+: +3 HP and +2% gold per level above 3
    const extraLevels = Math.max(0, lvl - 3);
    const levelDmgBonus = lvl >= 2 ? 0.05 : 0;

    return {
      bonusHp: u.meta_vitality * 15 + extraLevels * 3,
      damageMult: 1 + u.meta_might * 0.1 + levelDmgBonus,
      speedMult: 1 + u.meta_swiftness * 0.06,
      goldMult: 1 + u.meta_greed * 0.2 + extraLevels * 0.02,
      metaXpMult: 1 + u.meta_wisdom * 0.15,
      magnetMult: 1 + u.meta_magnet * 0.2,
      dashCooldownMult: Math.pow(0.92, u.meta_dash),
    };
  }

  /**
   * Awards gold and meta-XP after a run ends, persists to localStorage,
   * and returns a detailed reward breakdown for GameOverScene.
   */
  public recordRun(run: RunInputSummary): RunRewardReport {
    const bonuses = this.getComputedBonuses();
    const prevMetaLevel = this.data.metaLevel;
    const prevMetaXp = this.data.metaXp;

    // Gold: collected coins + survival/kills bounty scaled by greed
    const rawBounty = Math.floor(run.elapsedSec / 12) + Math.floor(run.kills / 5);
    const goldBonus = Math.round(rawBounty * bonuses.goldMult);
    const totalGoldEarned = Math.max(1, run.goldCollected + goldBonus);

    // Meta-XP: rewards kills, survival time, and run level reached
    const rawMetaXp =
      15 + run.kills * 3 + Math.floor(run.elapsedSec * 1.45) + (run.level - 1) * 18;
    const metaXpEarned = Math.round(rawMetaXp * bonuses.metaXpMult);

    this.data.gold += totalGoldEarned;
    this.data.metaXp += metaXpEarned;

    const unlockedMessages: string[] = [];
    while (this.data.metaXp >= getMetaXpRequired(this.data.metaLevel)) {
      this.data.metaXp -= getMetaXpRequired(this.data.metaLevel);
      this.data.metaLevel++;

      if (this.data.metaLevel === 2) {
        unlockedMessages.push('БОНУС ОХОТНИКА: +5% УРОНА ВСЕМ КЛАССАМ!');
      } else if (this.data.metaLevel === HERO_CLASSES.knight.unlockMetaLevel) {
        unlockedMessages.push('ОТКРЫТ НОВЫЙ КЛАСС: ТЁМНЫЙ РЫЦАРЬ!');
      }
    }

    const isNewBestTime = run.elapsedSec > this.data.stats.bestTimeSec;
    this.data.stats.totalRuns++;
    this.data.stats.totalKills += run.kills;
    if (isNewBestTime) {
      this.data.stats.bestTimeSec = Math.floor(run.elapsedSec);
    }
    if (run.level > this.data.stats.bestLevel) {
      this.data.stats.bestLevel = run.level;
    }

    this.persist();

    return {
      goldCollected: run.goldCollected,
      goldBonus,
      totalGoldEarned,
      metaXpEarned,
      prevMetaLevel,
      newMetaLevel: this.data.metaLevel,
      prevMetaXp,
      newMetaXp: this.data.metaXp,
      newMetaXpRequired: getMetaXpRequired(this.data.metaLevel),
      unlockedMessages,
      isNewBestTime,
    };
  }

  public resetSave(): void {
    this.data = createDefaultSave();
    this.persist();
  }

  private load(): MetaSaveData {
    const def = createDefaultSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<MetaSaveData>;

      const upgrades = { ...def.upgrades };
      if (parsed.upgrades) {
        for (const id of META_UPGRADE_IDS) {
          const v = parsed.upgrades[id];
          if (typeof v === 'number' && Number.isFinite(v)) {
            upgrades[id] = Math.max(0, Math.min(META_UPGRADES[id].maxRank, Math.floor(v)));
          }
        }
      }

      const metaLevel =
        typeof parsed.metaLevel === 'number' && parsed.metaLevel >= 1
          ? Math.floor(parsed.metaLevel)
          : 1;

      const selectedClass: HeroClassId =
        parsed.selectedClass === 'knight' && metaLevel >= HERO_CLASSES.knight.unlockMetaLevel
          ? 'knight'
          : 'mage';

      return {
        gold: typeof parsed.gold === 'number' && parsed.gold >= 0 ? Math.floor(parsed.gold) : 0,
        metaLevel,
        metaXp:
          typeof parsed.metaXp === 'number' && parsed.metaXp >= 0 ? Math.floor(parsed.metaXp) : 0,
        selectedClass,
        upgrades,
        stats: {
          totalRuns: Math.max(0, Math.floor(parsed.stats?.totalRuns ?? 0)),
          totalKills: Math.max(0, Math.floor(parsed.stats?.totalKills ?? 0)),
          bestTimeSec: Math.max(0, Math.floor(parsed.stats?.bestTimeSec ?? 0)),
          bestLevel: Math.max(1, Math.floor(parsed.stats?.bestLevel ?? 1)),
        },
      };
    } catch {
      return def;
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota/security errors
    }
  }
}

export const metaProgression = new MetaProgressionManager();
