import {
  Ability,
  AbilityHelper,
  Character,
  CharacterClass,
  Item,
  SkillId,
} from '../../core/models/character';

// The 2014 fifth-edition rules the sheet calculates. Plain functions without Angular, so they
// can be tested directly and reused by the PDF export.

export interface AbilityInfo {
  id: Ability;
  label: string;
  short: string;
}

export const ABILITIES: readonly AbilityInfo[] = [
  { id: 'str', label: 'Strength', short: 'STR' },
  { id: 'dex', label: 'Dexterity', short: 'DEX' },
  { id: 'con', label: 'Constitution', short: 'CON' },
  { id: 'int', label: 'Intelligence', short: 'INT' },
  { id: 'wis', label: 'Wisdom', short: 'WIS' },
  { id: 'cha', label: 'Charisma', short: 'CHA' },
];

export interface SkillInfo {
  id: SkillId;
  label: string;
  ability: Ability;
}

export const SKILLS: readonly SkillInfo[] = [
  { id: 'acrobatics', label: 'Acrobatics', ability: 'dex' },
  { id: 'animalHandling', label: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', label: 'Arcana', ability: 'int' },
  { id: 'athletics', label: 'Athletics', ability: 'str' },
  { id: 'deception', label: 'Deception', ability: 'cha' },
  { id: 'history', label: 'History', ability: 'int' },
  { id: 'insight', label: 'Insight', ability: 'wis' },
  { id: 'intimidation', label: 'Intimidation', ability: 'cha' },
  { id: 'investigation', label: 'Investigation', ability: 'int' },
  { id: 'medicine', label: 'Medicine', ability: 'wis' },
  { id: 'nature', label: 'Nature', ability: 'int' },
  { id: 'perception', label: 'Perception', ability: 'wis' },
  { id: 'performance', label: 'Performance', ability: 'cha' },
  { id: 'persuasion', label: 'Persuasion', ability: 'cha' },
  { id: 'religion', label: 'Religion', ability: 'int' },
  { id: 'sleightOfHand', label: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', label: 'Stealth', ability: 'dex' },
  { id: 'survival', label: 'Survival', ability: 'wis' },
];

/** The skills whose passive score the sheet shows. */
export const PASSIVE_SKILLS: readonly SkillId[] = ['perception', 'investigation', 'insight'];

export function abilityModifier(score: number | null): number {
  // An empty score counts as the average 10 rather than producing a huge penalty.
  return Math.floor(((score ?? 10) - 10) / 2);
}

export function totalLevel(classes: readonly CharacterClass[]): number {
  return classes.reduce((sum, entry) => sum + Math.max(0, entry.level ?? 0), 0);
}

export function proficiencyBonusForLevel(level: number): number {
  const clamped = Math.min(20, Math.max(1, level));
  return 2 + Math.floor((clamped - 1) / 4);
}

export function proficiencyBonus(character: Character): number {
  return (
    character.proficiencyBonusOverride ?? proficiencyBonusForLevel(totalLevel(character.classes))
  );
}

export function calculatedSavingThrow(character: Character, ability: Ability): number {
  const proficient = character.savingThrows[ability].proficient;
  return (
    abilityModifier(character.abilityScores[ability]) +
    (proficient ? proficiencyBonus(character) : 0)
  );
}

export function savingThrow(character: Character, ability: Ability): number {
  return character.savingThrows[ability].override ?? calculatedSavingThrow(character, ability);
}

/** Jack of All Trades: half the bonus, rounded down, on checks without proficiency. */
function jackOfAllTradesBonus(character: Character): number {
  return character.jackOfAllTrades ? Math.floor(proficiencyBonus(character) / 2) : 0;
}

export function calculatedSkill(character: Character, skill: SkillInfo): number {
  const bonus = proficiencyBonus(character);
  const proficiency = character.skills[skill.id].proficiency;
  const added =
    proficiency === 'expertise'
      ? bonus * 2
      : proficiency === 'proficient'
        ? bonus
        : jackOfAllTradesBonus(character);
  return abilityModifier(character.abilityScores[skill.ability]) + added;
}

export function skillModifier(character: Character, skill: SkillInfo): number {
  return character.skills[skill.id].override ?? calculatedSkill(character, skill);
}

export function passiveScore(character: Character, skillId: SkillId): number {
  const skill = SKILLS.find((entry) => entry.id === skillId)!;
  return 10 + skillModifier(character, skill);
}

/** Initiative is a Dexterity check, so Jack of All Trades applies to it too. */
export function calculatedInitiative(character: Character): number {
  return abilityModifier(character.abilityScores.dex) + jackOfAllTradesBonus(character);
}

export function initiative(character: Character): number {
  return character.combat.initiativeOverride ?? calculatedInitiative(character);
}

/** The Hit Dice of all classes, largest die first, e.g. "2d10 + 3d8". */
export function hitDiceSummary(classes: readonly CharacterClass[]): string {
  const counts = new Map<number, number>();
  for (const entry of classes) {
    const level = Math.max(0, entry.level ?? 0);
    if (level > 0) {
      counts.set(entry.hitDie, (counts.get(entry.hitDie) ?? 0) + level);
    }
  }
  return [...counts.entries()]
    .sort(([a], [b]) => b - a)
    .map(([die, count]) => `${count}d${die}`)
    .join(' + ');
}

export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_MIN = 8;
export const POINT_BUY_MAX = 15;
export const STANDARD_ARRAY: readonly number[] = [15, 14, 13, 12, 10, 8];

const POINT_BUY_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

/** Points a point-buy score costs; `null` outside 8 to 15, where point buy can't go. */
export function pointBuyCost(score: number | null): number | null {
  return POINT_BUY_COSTS[score ?? POINT_BUY_MIN] ?? null;
}

/** Points spent on all six base scores; an empty score counts as 8. */
export function pointsSpent(base: Record<Ability, number | null>): number {
  return ABILITIES.reduce((sum, ability) => sum + (pointBuyCost(base[ability.id]) ?? 0), 0);
}

/** Base + species bonus + increases; `null` while the base score is still empty. */
export function helperTotal(helper: AbilityHelper, ability: Ability): number | null {
  const base = helper.base[ability];
  return base === null
    ? null
    : base + (helper.speciesBonus[ability] ?? 0) + (helper.increases[ability] ?? 0);
}

/** 8 + proficiency + spellcasting modifier; `null` until a spellcasting ability is picked. */
export function calculatedSpellSaveDc(character: Character): number | null {
  const ability = character.spellcasting.ability;
  return ability
    ? 8 + proficiencyBonus(character) + abilityModifier(character.abilityScores[ability])
    : null;
}

export function spellSaveDc(character: Character): number | null {
  return character.spellcasting.saveDcOverride ?? calculatedSpellSaveDc(character);
}

/** Proficiency + spellcasting modifier; `null` until a spellcasting ability is picked. */
export function calculatedSpellAttackBonus(character: Character): number | null {
  const ability = character.spellcasting.ability;
  return ability
    ? proficiencyBonus(character) + abilityModifier(character.abilityScores[ability])
    : null;
}

export function spellAttackBonus(character: Character): number | null {
  return character.spellcasting.attackBonusOverride ?? calculatedSpellAttackBonus(character);
}

/** "Cantrips", "1st level", "2nd level", … */
export function spellLevelLabel(spellLevel: number): string {
  if (spellLevel === 0) {
    return 'Cantrips';
  }
  const suffix = spellLevel === 1 ? 'st' : spellLevel === 2 ? 'nd' : spellLevel === 3 ? 'rd' : 'th';
  return `${spellLevel}${suffix} level`;
}

/** A character can be attuned to at most this many magic items at once. */
export const ATTUNEMENT_LIMIT = 3;

/** Strength score × 15, in pounds. */
export function carryingCapacity(character: Character): number {
  return (character.abilityScores.str ?? 10) * 15;
}

/** Total weight of the equipment in pounds; an empty quantity counts as one item. */
export function carriedWeight(items: readonly Item[]): number {
  const total = items.reduce((sum, item) => sum + (item.quantity ?? 1) * (item.weight ?? 0), 0);
  // Fractional weights (0.25 lb) add up to float noise like 3.0000000004.
  return Math.round(total * 100) / 100;
}

/** "+3", "+0" or "-1". A plain hyphen, because the PDF's built-in fonts have no minus sign. */
export function formatModifier(value: number): string {
  return value >= 0 ? `+${value}` : String(value);
}
