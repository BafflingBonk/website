import { Ability, CasterType } from '../../core/models/character';

// Suggestions for the sheet's text fields and the species' ability bonuses, limited to the System Reference Document 5.1
// (CC-BY-4.0). Anything outside the SRD, such as other subclasses or setting names, must not be
// added here; players type it in themselves.

export interface SrdClass {
  name: string;
  hitDie: number;
  subclass: string;
  casterType: CasterType;
  spellcastingAbility: Ability | '';
  /**
   * Minimum scores of 13 for multiclassing into or out of the class: any one of the groups,
   * with every ability in that group.
   */
  prerequisites: Ability[][];
}

export const SRD_CLASSES: readonly SrdClass[] = [
  srdClass('Barbarian', 12, 'Path of the Berserker', 'none', '', [['str']]),
  srdClass('Bard', 8, 'College of Lore', 'full', 'cha', [['cha']]),
  srdClass('Cleric', 8, 'Life Domain', 'full', 'wis', [['wis']]),
  srdClass('Druid', 8, 'Circle of the Land', 'full', 'wis', [['wis']]),
  srdClass('Fighter', 10, 'Champion', 'none', '', [['str'], ['dex']]),
  srdClass('Monk', 8, 'Way of the Open Hand', 'none', '', [['dex', 'wis']]),
  srdClass('Paladin', 10, 'Oath of Devotion', 'half', 'cha', [['str', 'cha']]),
  srdClass('Ranger', 10, 'Hunter', 'half', 'wis', [['dex', 'wis']]),
  srdClass('Rogue', 8, 'Thief', 'none', '', [['dex']]),
  srdClass('Sorcerer', 6, 'Draconic Bloodline', 'full', 'cha', [['cha']]),
  srdClass('Warlock', 8, 'The Fiend', 'pact', 'cha', [['cha']]),
  srdClass('Wizard', 6, 'School of Evocation', 'full', 'int', [['int']]),
];

function srdClass(
  name: string,
  hitDie: number,
  subclass: string,
  casterType: CasterType,
  spellcastingAbility: Ability | '',
  prerequisites: Ability[][],
): SrdClass {
  return { name, hitDie, subclass, casterType, spellcastingAbility, prerequisites };
}

export const SRD_SPELLCASTING_CLASSES: readonly string[] = SRD_CLASSES.filter(
  (srdClass) => srdClass.casterType !== 'none',
).map((srdClass) => srdClass.name);

export const SRD_SPECIES: readonly string[] = [
  'Dragonborn',
  'Dwarf',
  'Hill Dwarf',
  'Elf',
  'High Elf',
  'Gnome',
  'Rock Gnome',
  'Half-Elf',
  'Half-Orc',
  'Halfling',
  'Lightfoot Halfling',
  'Human',
  'Tiefling',
];

/** Ability Score Increases of the SRD 5.1 species; a subspecies includes its parent's. */
const SRD_SPECIES_BONUSES: Record<string, Partial<Record<Ability, number>>> = {
  dragonborn: { str: 2, cha: 1 },
  dwarf: { con: 2 },
  'hill dwarf': { con: 2, wis: 1 },
  elf: { dex: 2 },
  'high elf': { dex: 2, int: 1 },
  gnome: { int: 2 },
  'rock gnome': { int: 2, con: 1 },
  // Half-elves also raise two other abilities of their choice by 1; the player adds those.
  'half-elf': { cha: 2 },
  'half-orc': { str: 2, con: 1 },
  halfling: { dex: 2 },
  'lightfoot halfling': { dex: 2, cha: 1 },
  human: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
  tiefling: { int: 1, cha: 2 },
};

/** The SRD species bonuses for what the player typed, ignoring case and spaces. */
export function findSpeciesBonuses(species: string): Partial<Record<Ability, number>> | undefined {
  return SRD_SPECIES_BONUSES[species.trim().toLowerCase()];
}

export const SRD_BACKGROUNDS: readonly string[] = ['Acolyte'];

export const ALIGNMENTS: readonly string[] = [
  'Lawful good',
  'Neutral good',
  'Chaotic good',
  'Lawful neutral',
  'Neutral',
  'Chaotic neutral',
  'Lawful evil',
  'Neutral evil',
  'Chaotic evil',
  'Unaligned',
];

export const HIT_DICE: readonly number[] = [6, 8, 10, 12];

export const CASTER_TYPES: readonly { id: CasterType; label: string }[] = [
  { id: 'none', label: 'No spell slots' },
  { id: 'full', label: 'Full caster' },
  { id: 'half', label: 'Half caster' },
  { id: 'third', label: 'One-third caster' },
  { id: 'pact', label: 'Pact Magic' },
];

/** The SRD class whose name matches what the player typed, ignoring case and spaces. */
export function findSrdClass(name: string): SrdClass | undefined {
  const wanted = name.trim().toLowerCase();
  return SRD_CLASSES.find((srdClass) => srdClass.name.toLowerCase() === wanted);
}
