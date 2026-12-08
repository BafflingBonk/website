// A fifth-edition (2014 rules) character as the character sheet edits it. It is also the JSON
// that the downloaded PDF carries, so a change here needs a `schemaVersion` bump and a migration.

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type SkillId =
  | 'acrobatics'
  | 'animalHandling'
  | 'arcana'
  | 'athletics'
  | 'deception'
  | 'history'
  | 'insight'
  | 'intimidation'
  | 'investigation'
  | 'medicine'
  | 'nature'
  | 'perception'
  | 'performance'
  | 'persuasion'
  | 'religion'
  | 'sleightOfHand'
  | 'stealth'
  | 'survival';

export type SkillProficiency = 'none' | 'proficient' | 'expertise';

export type AbilityMethod = 'pointBuy' | 'standardArray' | 'manual';

/** How the ability scores were built; the helper writes the totals into `abilityScores`. */
export interface AbilityHelper {
  method: AbilityMethod;
  base: Record<Ability, number | null>;
  speciesBonus: Record<Ability, number | null>;
  /** Ability Score Improvements, feats and anything else. */
  increases: Record<Ability, number | null>;
}

/**
 * How a class counts toward spell slots: full casters by their whole level, half and third
 * casters by part of it, pact casters (Warlock) with separate Pact Magic slots.
 */
export type CasterType = 'none' | 'full' | 'half' | 'third' | 'pact';

export type HitDie = 'd6' | 'd8' | 'd10' | 'd12';

export interface CharacterClass {
  name: string;
  subclass: string;
  level: number | null;
  /** Sides of the class's Hit Die: 6, 8, 10 or 12. */
  hitDie: number;
  casterType: CasterType;
}

export interface SavingThrow {
  proficient: boolean;
  /** A value typed in by hand; `null` uses the calculated one. */
  override: number | null;
}

export interface Skill {
  proficiency: SkillProficiency;
  /** A value typed in by hand; `null` uses the calculated one. */
  override: number | null;
}

export interface CharacterCombat {
  armorClass: number | null;
  /** A value typed in by hand; `null` uses the calculated one. */
  initiativeOverride: number | null;
  speed: string;
  hitPointsMax: number | null;
  hitPointsCurrent: number | null;
  hitPointsTemporary: number | null;
  /** Spent Hit Dice per die size, since a multiclass character has several kinds. */
  hitDiceSpent: Record<HitDie, number | null>;
  deathSaveSuccesses: boolean[];
  deathSaveFailures: boolean[];
}

export interface Attack {
  name: string;
  /** Free text such as "+5" or "DC 13 Dex". */
  bonus: string;
  /** Free text such as "1d8+3 piercing". */
  damage: string;
  notes: string;
}

export interface Feature {
  name: string;
  /** Where it comes from, such as "Rogue 2" or "Species". */
  source: string;
  usesMax: number | null;
  usesSpent: number | null;
  /** When the uses come back, such as "Short rest". */
  recharge: string;
  description: string;
}

export interface Proficiencies {
  armor: string;
  weapons: string;
  tools: string;
  languages: string;
}

export interface Item {
  name: string;
  quantity: number | null;
  /** Weight of one item in pounds. */
  weight: number | null;
  notes: string;
}

export interface MagicItem {
  name: string;
  /** Attuned items count against the limit of three. */
  attuned: boolean;
  chargesMax: number | null;
  chargesUsed: number | null;
  /** When charges come back, such as "1d6+1 at dawn". */
  recharge: string;
  description: string;
}

export interface Coins {
  cp: number | null;
  sp: number | null;
  ep: number | null;
  gp: number | null;
  pp: number | null;
}

export interface SpellSlots {
  max: number | null;
  used: number | null;
}

export interface Spell {
  name: string;
  /** 0 for a cantrip, otherwise 1 to 9. */
  spellLevel: number;
  prepared: boolean;
  ritual: boolean;
  concentration: boolean;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  notes: string;
  /** The `SpellcastingSource` it is cast through; empty when there is only one. */
  sourceId: string;
}

/** A class (or species, feat, …) that casts spells, with its own ability, DC and attack. */
export interface SpellcastingSource {
  /** Stable, so spells can name their source even after a rename. */
  id: string;
  /** Such as "Wizard" or "Tiefling". */
  name: string;
  /** Empty until the player picks one. */
  ability: Ability | '';
  /** A value typed in by hand; `null` uses the calculated one. */
  saveDcOverride: number | null;
  /** A value typed in by hand; `null` uses the calculated one. */
  attackBonusOverride: number | null;
}

/** Warlock Pact Magic: a few slots, all of one level, kept apart from the other slots. */
export interface PactSlots {
  count: number | null;
  slotLevel: number | null;
  used: number | null;
}

export interface Spellcasting {
  /** Off for characters without spells; the spells page then stays out of the way. */
  enabled: boolean;
  sources: SpellcastingSource[];
  /** Slots for spell levels 1 to 9, in that order. */
  slots: SpellSlots[];
  pactSlots: PactSlots;
  spells: Spell[];
}

/** How someone feels about the character, from worst to best. */
export type Attitude = 'hostile' | 'wary' | 'neutral' | 'friendly' | 'devoted';

export type ConnectionStatus = 'alive' | 'missing' | 'dead' | 'unknown';

export interface Connection {
  /** Stable, so secrets can name who knows them even after a rename. */
  id: string;
  name: string;
  /** Who they are, such as "the smith in Brindle". */
  role: string;
  /** Family, mentor, rival, …; free text with suggestions. */
  kind: string;
  attitude: Attitude;
  status: ConnectionStatus;
  wants: string;
  /** Who owes whom, and what. */
  owed: string;
  lastSeen: string;
  notes: string;
}

/** A bond with a fellow player character. */
export interface PartyBond {
  /** Stable, so secrets can name who knows them even after a rename. */
  id: string;
  name: string;
  bond: string;
}

export interface Faction {
  name: string;
  rank: string;
  attitude: Attitude;
  opinion: string;
}

export interface Secret {
  text: string;
  /** Ids of the party bonds and connections who know it. */
  knownBy: string[];
}

export interface Goal {
  text: string;
  longTerm: boolean;
  done: boolean;
}

export interface Debt {
  who: string;
  what: string;
  direction: 'iOwe' | 'theyOwe';
  settled: boolean;
}

export interface ArcEntry {
  /** A session, level or date, in the player's words. */
  when: string;
  change: string;
}

export interface Social {
  pronouns: string;
  age: string;
  look: string;
  voice: string;
  mannerism: string;
  catchphrase: string;
  want: string;
  need: string;
  fear: string;
  line: string;
  contradiction: string;
  traits: string;
  ideals: string;
  bonds: string;
  flaws: string;
  connections: Connection[];
  partyBonds: PartyBond[];
  factions: Faction[];
  origin: string;
  turningPoint: string;
  runningFromOrToward: string;
  unfinishedBusiness: string;
  backstory: string;
  /** Three hooks the player would like the DM to use. */
  hooks: string[];
  secrets: Secret[];
  avoid: string;
  goals: Goal[];
  debts: Debt[];
  arc: ArcEntry[];
}

export interface Character {
  schemaVersion: number;
  name: string;
  playerName: string;
  /** Called "race" in the 2014 rules. */
  species: string;
  background: string;
  alignment: string;
  experience: number | null;
  classes: CharacterClass[];
  abilityScores: Record<Ability, number | null>;
  abilityHelper: AbilityHelper;
  savingThrows: Record<Ability, SavingThrow>;
  skills: Record<SkillId, Skill>;
  /** Half the proficiency bonus on ability checks without proficiency (Bard). */
  jackOfAllTrades: boolean;
  proficiencyBonusOverride: number | null;
  inspiration: boolean;
  combat: CharacterCombat;
  attacks: Attack[];
  features: Feature[];
  proficiencies: Proficiencies;
  equipment: Item[];
  magicItems: MagicItem[];
  coins: Coins;
  spellcasting: Spellcasting;
  social: Social;
  notes: string;
}
