import {
  CLASS_MASTERY_MAX_LEVEL,
  HERO_CLASSES,
  HERO_CLASS_IDS,
  getClassMasteryXpRequired,
  type HeroClassId,
} from '../config/Classes';
import {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_IDS,
  type DifficultyId,
} from '../config/Difficulty';
import {
  META_UPGRADES,
  META_UPGRADE_IDS,
  getMetaXpRequired,
  type MetaUpgradeId,
} from '../config/MetaConfig';

const SAVE_KEY = 'hunt_meta_save_v1';

export interface ClassMasteryState {
  level: number;
  xp: number;
}

export interface MetaSaveData {
  gold: number;
  metaLevel: number;
  metaXp: number;
  selectedClass: HeroClassId;
  selectedDifficulty: DifficultyId;
  purchasedClasses: HeroClassId[];
  selectedStyles: Record<HeroClassId, string>;
  classMastery: Record<HeroClassId, ClassMasteryState>;
  upgrades: Record<MetaUpgradeId, number>;
  stats: {
    totalRuns: number;
    totalKills: number;
    bossKills: number;
    bestTimeSec: number;
    bestLevel: number;
  };
}

export interface ComputedMetaBonuses {
  bonusHp: number;
  baseHpRegenPerSec: number;
  damageMult: number;
  speedMult: number;
  goldMult: number;
  metaXpMult: number;
  magnetMult: number;
  dashCooldownMult: number;
}

export interface ClassMasteryBonuses {
  level: number;
  secondStyleUnlocked: boolean;
  passiveUpgraded: boolean;
  ultimateCooldownMult: number;
  masterStatMult: number;
}

export interface RunInputSummary {
  classId: HeroClassId;
  elapsedSec: number;
  kills: number;
  bossKills: number;
  level: number;
  goldCollected: number;
}

export interface RunRewardReport {
  classId: HeroClassId;
  goldCollected: number;
  goldBonus: number;
  totalGoldEarned: number;
  metaXpEarned: number;
  prevMetaLevel: number;
  newMetaLevel: number;
  prevMetaXp: number;
  newMetaXp: number;
  newMetaXpRequired: number;
  classXpEarned: number;
  prevClassLevel: number;
  newClassLevel: number;
  newClassXp: number;
  newClassXpRequired: number;
  unlockedMessages: string[];
  isNewBestTime: boolean;
}

function createDefaultMastery(): Record<HeroClassId, ClassMasteryState> {
  const rec = {} as Record<HeroClassId, ClassMasteryState>;
  for (const id of HERO_CLASS_IDS) {
    rec[id] = { level: 1, xp: 0 };
  }
  return rec;
}

function createDefaultStyles(): Record<HeroClassId, string> {
  const rec = {} as Record<HeroClassId, string>;
  for (const id of HERO_CLASS_IDS) {
    rec[id] = HERO_CLASSES[id].styles[0].id;
  }
  return rec;
}

function createDefaultSave(): MetaSaveData {
  return {
    gold: 0,
    metaLevel: 1,
    metaXp: 0,
    selectedClass: 'mage',
    selectedDifficulty: 'hunter',
    purchasedClasses: [],
    selectedStyles: createDefaultStyles(),
    classMastery: createDefaultMastery(),
    upgrades: {
      meta_vitality: 0,
      meta_regen: 0,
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
      bossKills: 0,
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

  public getClassMastery(classId: HeroClassId): ClassMasteryState {
    return this.data.classMastery[classId] ?? { level: 1, xp: 0 };
  }

  public getClassMasteryBonuses(classId: HeroClassId): ClassMasteryBonuses {
    const m = this.getClassMastery(classId);
    return {
      level: m.level,
      secondStyleUnlocked: m.level >= 2,
      passiveUpgraded: m.level >= 3,
      ultimateCooldownMult: m.level >= 4 ? 0.85 : 1,
      masterStatMult: m.level >= 5 ? 1.15 : 1,
    };
  }

  public getSelectedStyleId(classId: HeroClassId): string {
    const def = HERO_CLASSES[classId];
    const saved = this.data.selectedStyles[classId];
    const style = def.styles.find((s) => s.id === saved) ?? def.styles[0];
    if (style.unlockMasteryLevel > this.getClassMastery(classId).level) {
      return def.styles[0].id;
    }
    return style.id;
  }

  public selectStyle(classId: HeroClassId, styleId: string): boolean {
    const def = HERO_CLASSES[classId];
    const style = def.styles.find((s) => s.id === styleId);
    if (!style) return false;
    if (this.getClassMastery(classId).level < style.unlockMasteryLevel) return false;
    this.data.selectedStyles[classId] = styleId;
    this.persist();
    return true;
  }

  public isClassUnlocked(classId: HeroClassId): boolean {
    const def = HERO_CLASSES[classId];
    if (!def.implemented) return false;
    if (this.data.purchasedClasses.includes(classId)) return true;

    const rule = def.unlockRule;
    switch (rule.type) {
      case 'free':
        return true;
      case 'gold':
        return false;
      case 'level_or_gold':
        return this.data.metaLevel >= rule.metaLevel;
      case 'boss_or_gold':
        return this.data.stats.bossKills >= rule.bossKills;
      case 'kills_or_gold':
        return this.data.stats.totalKills >= rule.totalKills;
    }
  }

  public getClassGoldCost(classId: HeroClassId): number | null {
    const def = HERO_CLASSES[classId];
    if (!def.implemented || this.isClassUnlocked(classId)) return null;
    const rule = def.unlockRule;
    if (rule.type === 'free') return null;
    return rule.goldCost;
  }

  public buyClass(classId: HeroClassId): boolean {
    const cost = this.getClassGoldCost(classId);
    if (cost === null || this.data.gold < cost) return false;
    this.data.gold -= cost;
    if (!this.data.purchasedClasses.includes(classId)) {
      this.data.purchasedClasses.push(classId);
    }
    this.data.selectedClass = classId;
    this.persist();
    return true;
  }

  public selectClass(classId: HeroClassId): boolean {
    if (!this.isClassUnlocked(classId)) return false;
    this.data.selectedClass = classId;
    this.persist();
    return true;
  }

  public selectDifficulty(id: DifficultyId): void {
    if (!DIFFICULTY_IDS.includes(id)) return;
    this.data.selectedDifficulty = id;
    this.persist();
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
    const extraLevels = Math.min(12, Math.max(0, lvl - 3));
    const levelDmgBonus = lvl >= 2 ? 0.05 : 0;

    return {
      bonusHp: u.meta_vitality * 12 + extraLevels * 3,
      baseHpRegenPerSec: u.meta_regen * 0.5,
      damageMult: 1 + u.meta_might * 0.07 + levelDmgBonus,
      speedMult: 1 + u.meta_swiftness * 0.06,
      goldMult: 1 + u.meta_greed * 0.12 + extraLevels * 0.02,
      metaXpMult: 1 + u.meta_wisdom * 0.15,
      magnetMult: 1 + u.meta_magnet * 0.2,
      dashCooldownMult: Math.pow(0.93, u.meta_dash),
    };
  }

  public recordRun(run: RunInputSummary): RunRewardReport {
    const bonuses = this.getComputedBonuses();
    const prevMetaLevel = this.data.metaLevel;
    const prevMetaXp = this.data.metaXp;

    const previouslyUnlocked = new Set<HeroClassId>(
      HERO_CLASS_IDS.filter((id) => this.isClassUnlocked(id))
    );

    const diffRewardMult = DIFFICULTY_CONFIGS[this.data.selectedDifficulty].rewardMult;

    const rawBounty =
      Math.floor(run.elapsedSec / 18) + Math.floor(run.kills / 10) + run.bossKills * 15;
    const goldBonus = Math.round(rawBounty * bonuses.goldMult * diffRewardMult);
    const totalGoldEarned = Math.max(1, run.goldCollected + goldBonus);

    const rawMetaXp =
      15 +
      Math.floor(run.kills * 0.35) +
      Math.floor(run.elapsedSec * 0.45) +
      (run.level - 1) * 6 +
      run.bossKills * 35;
    const metaXpEarned = Math.round(rawMetaXp * bonuses.metaXpMult * diffRewardMult);

    // Update account gold, meta-XP & stats
    this.data.gold += totalGoldEarned;
    this.data.metaXp += metaXpEarned;

    const unlockedMessages: string[] = [];
    while (this.data.metaXp >= getMetaXpRequired(this.data.metaLevel)) {
      this.data.metaXp -= getMetaXpRequired(this.data.metaLevel);
      this.data.metaLevel++;
      if (this.data.metaLevel === 2) {
        unlockedMessages.push('БОНУС ОХОТНИКА: +5% УРОНА ВСЕМ КЛАССАМ!');
      }
    }

    const isNewBestTime = run.elapsedSec > this.data.stats.bestTimeSec;
    this.data.stats.totalRuns++;
    this.data.stats.totalKills += run.kills;
    this.data.stats.bossKills += run.bossKills;
    if (isNewBestTime) {
      this.data.stats.bestTimeSec = Math.floor(run.elapsedSec);
    }
    if (run.level > this.data.stats.bestLevel) {
      this.data.stats.bestLevel = run.level;
    }

    // Check newly unlocked classes (by meta-level, boss kills, or total kills)
    for (const id of HERO_CLASS_IDS) {
      if (!previouslyUnlocked.has(id) && this.isClassUnlocked(id)) {
        unlockedMessages.push(`ОТКРЫТ КЛАСС: ${HERO_CLASSES[id].name.toUpperCase()}!`);
      }
    }

    // Class Mastery XP progression
    const mastery = this.data.classMastery[run.classId] ?? { level: 1, xp: 0 };
    this.data.classMastery[run.classId] = mastery;
    const prevClassLevel = mastery.level;
    const classXpEarned = Math.max(10, Math.round(metaXpEarned * 0.75));

    if (mastery.level < CLASS_MASTERY_MAX_LEVEL) {
      mastery.xp += classXpEarned;
      while (
        mastery.level < CLASS_MASTERY_MAX_LEVEL &&
        mastery.xp >= getClassMasteryXpRequired(mastery.level)
      ) {
        mastery.xp -= getClassMasteryXpRequired(mastery.level);
        mastery.level++;
        if (mastery.level === 2) {
          unlockedMessages.push(
            `ОТКРЫТ 2-Й СТИЛЬ ОРУЖИЯ: ${HERO_CLASSES[run.classId].styles[1].name.toUpperCase()}!`
          );
        } else if (mastery.level === 3) {
          unlockedMessages.push(`УСИЛЕНА ПАССИВКА КЛАССА!`);
        } else if (mastery.level === 4) {
          unlockedMessages.push(`УЛЬТА КЛАССА: -15% К ОТКАТУ!`);
        } else if (mastery.level === 5) {
          unlockedMessages.push(`МАСТЕР КЛАССА: +15% К БАЗОВЫМ СТАТАМ!`);
        }
      }
      if (mastery.level >= CLASS_MASTERY_MAX_LEVEL) {
        mastery.xp = 0;
      }
    }

    this.persist();

    return {
      classId: run.classId,
      goldCollected: run.goldCollected,
      goldBonus,
      totalGoldEarned,
      metaXpEarned,
      prevMetaLevel,
      newMetaLevel: this.data.metaLevel,
      prevMetaXp,
      newMetaXp: this.data.metaXp,
      newMetaXpRequired: getMetaXpRequired(this.data.metaLevel),
      classXpEarned,
      prevClassLevel,
      newClassLevel: mastery.level,
      newClassXp: mastery.xp,
      newClassXpRequired: getClassMasteryXpRequired(mastery.level),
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

      const purchasedClasses: HeroClassId[] = Array.isArray(parsed.purchasedClasses)
        ? parsed.purchasedClasses.filter((c): c is HeroClassId => HERO_CLASS_IDS.includes(c))
        : [];

      const classMastery = createDefaultMastery();
      if (parsed.classMastery) {
        for (const id of HERO_CLASS_IDS) {
          const entry = parsed.classMastery[id];
          if (entry && typeof entry.level === 'number' && typeof entry.xp === 'number') {
            classMastery[id] = {
              level: Math.max(1, Math.min(CLASS_MASTERY_MAX_LEVEL, Math.floor(entry.level))),
              xp: Math.max(0, Math.floor(entry.xp)),
            };
          }
        }
      }

      const selectedStyles = createDefaultStyles();
      if (parsed.selectedStyles) {
        for (const id of HERO_CLASS_IDS) {
          const st = parsed.selectedStyles[id];
          if (typeof st === 'string' && HERO_CLASSES[id].styles.some((s) => s.id === st)) {
            selectedStyles[id] = st;
          }
        }
      }

      const candidateClass =
        parsed.selectedClass && HERO_CLASS_IDS.includes(parsed.selectedClass)
          ? parsed.selectedClass
          : 'mage';

      const selectedDifficulty: DifficultyId =
        parsed.selectedDifficulty && DIFFICULTY_IDS.includes(parsed.selectedDifficulty)
          ? parsed.selectedDifficulty
          : 'hunter';

      const loaded: MetaSaveData = {
        gold: typeof parsed.gold === 'number' && parsed.gold >= 0 ? Math.floor(parsed.gold) : 0,
        metaLevel,
        metaXp:
          typeof parsed.metaXp === 'number' && parsed.metaXp >= 0 ? Math.floor(parsed.metaXp) : 0,
        selectedClass: HERO_CLASSES[candidateClass].implemented ? candidateClass : 'mage',
        selectedDifficulty,
        purchasedClasses,
        selectedStyles,
        classMastery,
        upgrades,
        stats: {
          totalRuns: Math.max(0, Math.floor(parsed.stats?.totalRuns ?? 0)),
          totalKills: Math.max(0, Math.floor(parsed.stats?.totalKills ?? 0)),
          bossKills: Math.max(0, Math.floor(parsed.stats?.bossKills ?? 0)),
          bestTimeSec: Math.max(0, Math.floor(parsed.stats?.bestTimeSec ?? 0)),
          bestLevel: Math.max(1, Math.floor(parsed.stats?.bestLevel ?? 1)),
        },
      };

      return loaded;
    } catch {
      return def;
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors
    }
  }
}

export const metaProgression = new MetaProgressionManager();
