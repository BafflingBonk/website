import { Ability } from '../../core/models/character';

// Suggestions for the sheet's text fields and the species' ability bonuses, limited to the System Reference Document 5.1
// (CC-BY-4.0). Anything outside the SRD, such as other subclasses or setting names, must not be
// added here; players type it in themselves.

export interface SrdClass {
  name: string;
  hitDie: number;
  subclass: string;
}

export const SRD_CLASSES: readonly SrdClass[] = [
  { name: 'Barbarian', hitDie: 12, subclass: 'Path of the Berserker' },
  { name: 'Bard', hitDie: 8, subclass: 'College of Lore' },
  { name: 'Cleric', hitDie: 8, subclass: 'Life Domain' },
  { name: 'Druid', hitDie: 8, subclass: 'Circle of the Land' },
  { name: 'Fighter', hitDie: 10, subclass: 'Champion' },
  { name: 'Monk', hitDie: 8, subclass: 'Way of the Open Hand' },
  { name: 'Paladin', hitDie: 10, subclass: 'Oath of Devotion' },
  { name: 'Ranger', hitDie: 10, subclass: 'Hunter' },
  { name: 'Rogue', hitDie: 8, subclass: 'Thief' },
  { name: 'Sorcerer', hitDie: 6, subclass: 'Draconic Bloodline' },
  { name: 'Warlock', hitDie: 8, subclass: 'The Fiend' },
  { name: 'Wizard', hitDie: 6, subclass: 'School of Evocation' },
];

export const SRD_SPELLCASTING_CLASSES: readonly string[] = [
  'Bard',
  'Cleric',
  'Druid',
  'Paladin',
  'Ranger',
  'Sorcerer',
  'Warlock',
  'Wizard',
];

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

/** The SRD class whose name matches what the player typed, ignoring case and spaces. */
export function findSrdClass(name: string): SrdClass | undefined {
  const wanted = name.trim().toLowerCase();
  return SRD_CLASSES.find((srdClass) => srdClass.name.toLowerCase() === wanted);
}
