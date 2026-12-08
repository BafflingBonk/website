import {
  Ability,
  ArcEntry,
  Attack,
  Character,
  CharacterClass,
  Connection,
  Debt,
  Faction,
  Feature,
  Goal,
  Item,
  MagicItem,
  PartyBond,
  Secret,
  Social,
  Spell,
  SpellcastingSource,
} from '../../core/models/character';
import { ABILITIES, SKILLS } from './character-sheet.rules';
import { HIT_DICE } from './srd-options';

export const CHARACTER_SCHEMA_VERSION = 1;

const DRAFT_KEY = 'character-sheet-draft';

const SKILL_PROFICIENCIES: readonly string[] = ['none', 'proficient', 'expertise'];

export function newCharacterClass(): CharacterClass {
  return { name: '', subclass: '', level: 1, hitDie: 8, casterType: 'none' };
}

export function newAttack(): Attack {
  return { name: '', bonus: '', damage: '', notes: '' };
}

export function newFeature(): Feature {
  return { name: '', source: '', usesMax: null, usesSpent: null, recharge: '', description: '' };
}

export function newItem(): Item {
  return { name: '', quantity: 1, weight: null, notes: '' };
}

export function newMagicItem(): MagicItem {
  return {
    name: '',
    attuned: false,
    chargesMax: null,
    chargesUsed: null,
    recharge: '',
    description: '',
  };
}

export function newSpell(spellLevel = 0, sourceId = ''): Spell {
  return {
    name: '',
    spellLevel,
    prepared: false,
    ritual: false,
    concentration: false,
    castingTime: '',
    range: '',
    components: '',
    duration: '',
    notes: '',
    sourceId,
  };
}

export function newSpellcastingSource(name = '', ability: Ability | '' = ''): SpellcastingSource {
  return { id: newId(), name, ability, saveDcOverride: null, attackBonusOverride: null };
}

/** Short random id for list entries that other entries point to. */
export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function newConnection(): Connection {
  return {
    id: newId(),
    name: '',
    role: '',
    kind: '',
    attitude: 'neutral',
    status: 'alive',
    wants: '',
    owed: '',
    lastSeen: '',
    notes: '',
  };
}

export function newPartyBond(): PartyBond {
  return { id: newId(), name: '', bond: '' };
}

export function newFaction(): Faction {
  return { name: '', rank: '', attitude: 'neutral', opinion: '' };
}

export function newSecret(): Secret {
  return { text: '', knownBy: [] };
}

export function newGoal(): Goal {
  return { text: '', longTerm: false, done: false };
}

export function newDebt(): Debt {
  return { who: '', what: '', direction: 'iOwe', settled: false };
}

export function newArcEntry(): ArcEntry {
  return { when: '', change: '' };
}

function newSocial(): Social {
  return {
    pronouns: '',
    age: '',
    look: '',
    voice: '',
    mannerism: '',
    catchphrase: '',
    want: '',
    need: '',
    fear: '',
    line: '',
    contradiction: '',
    traits: '',
    ideals: '',
    bonds: '',
    flaws: '',
    connections: [],
    partyBonds: [],
    factions: [],
    origin: '',
    turningPoint: '',
    runningFromOrToward: '',
    unfinishedBusiness: '',
    backstory: '',
    hooks: ['', '', ''],
    secrets: [],
    avoid: '',
    goals: [],
    debts: [],
    arc: [],
  };
}

export function newCharacter(): Character {
  return {
    schemaVersion: CHARACTER_SCHEMA_VERSION,
    name: '',
    playerName: '',
    species: '',
    background: '',
    alignment: '',
    experience: null,
    classes: [newCharacterClass()],
    abilityScores: byAbility(() => 10),
    abilityHelper: {
      method: 'pointBuy',
      base: byAbility(() => 8),
      speciesBonus: byAbility(() => null),
      increases: byAbility(() => null),
    },
    savingThrows: byAbility(() => ({ proficient: false, override: null })),
    skills: Object.fromEntries(
      SKILLS.map((skill) => [skill.id, { proficiency: 'none', override: null }]),
    ) as Character['skills'],
    jackOfAllTrades: false,
    proficiencyBonusOverride: null,
    inspiration: false,
    combat: {
      armorClass: null,
      initiativeOverride: null,
      speed: '30 ft.',
      hitPointsMax: null,
      hitPointsCurrent: null,
      hitPointsTemporary: null,
      hitDiceSpent: { d6: null, d8: null, d10: null, d12: null },
      deathSaveSuccesses: [false, false, false],
      deathSaveFailures: [false, false, false],
    },
    attacks: [],
    features: [],
    proficiencies: { armor: '', weapons: '', tools: '', languages: '' },
    equipment: [],
    magicItems: [],
    coins: { cp: null, sp: null, ep: null, gp: null, pp: null },
    spellcasting: {
      enabled: false,
      sources: [],
      slots: Array.from({ length: 9 }, () => ({ max: null, used: null })),
      pactSlots: { count: null, slotLevel: null, used: null },
      spells: [],
    },
    social: newSocial(),
    notes: '',
  };
}

function byAbility<T>(create: (ability: Ability) => T): Record<Ability, T> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability.id, create(ability.id)])) as Record<
    Ability,
    T
  >;
}

/** Factories for list entries; lists not named here have a fixed length (like death saves). */
const LIST_ITEMS: Record<string, () => unknown> = {
  classes: newCharacterClass,
  attacks: newAttack,
  features: newFeature,
  equipment: newItem,
  magicItems: newMagicItem,
  spells: () => newSpell(),
  sources: () => newSpellcastingSource(),
  connections: newConnection,
  partyBonds: newPartyBond,
  factions: newFaction,
  secrets: newSecret,
  knownBy: () => '',
  goals: newGoal,
  debts: newDebt,
  arc: newArcEntry,
};

/** Number fields that can't be empty; every other number field may be `null` (left blank). */
const REQUIRED_NUMBERS: ReadonlySet<string> = new Set(['schemaVersion', 'hitDie', 'spellLevel']);

/** Fields that only take some strings. */
const ALLOWED_STRINGS: Record<string, readonly string[]> = {
  proficiency: SKILL_PROFICIENCIES,
  method: ['pointBuy', 'standardArray', 'manual'],
  casterType: ['none', 'full', 'half', 'third', 'pact'],
  attitude: ['hostile', 'wary', 'neutral', 'friendly', 'devoted'],
  status: ['alive', 'missing', 'dead', 'unknown'],
  direction: ['iOwe', 'theyOwe'],
  ability: ['', ...ABILITIES.map((ability) => ability.id)],
};

/**
 * Turns anything parsed from JSON (a stored draft, later a PDF) into a valid character: fields
 * with the wrong type or a missing field get their default and unknown fields are dropped. This
 * also lets older drafts open after fields are added.
 */
export function normalizeCharacter(raw: unknown): Character {
  const character = merge(newCharacter(), raw, '');
  character.schemaVersion = CHARACTER_SCHEMA_VERSION;
  for (const entry of character.classes) {
    if (!HIT_DICE.includes(entry.hitDie)) {
      entry.hitDie = 8;
    }
  }
  // Spells and secrets point at these ids, so they must be present and unique.
  const { spellcasting, social } = character;
  uniqueIds(spellcasting.sources);
  uniqueIds([...social.partyBonds, ...social.connections]);
  const sourceIds = new Set(spellcasting.sources.map((source) => source.id));
  for (const spell of spellcasting.spells) {
    spell.spellLevel = Math.min(9, Math.max(0, Math.round(spell.spellLevel)));
    if (!sourceIds.has(spell.sourceId)) {
      spell.sourceId = '';
    }
  }
  return character;
}

function uniqueIds(entries: { id: string }[]): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.id || seen.has(entry.id)) {
      entry.id = newId();
    }
    seen.add(entry.id);
  }
}

function merge<T>(template: T, raw: unknown, key: string): T {
  if (template === null) {
    // Every field that defaults to null is an optional number.
    return (typeof raw === 'number' && Number.isFinite(raw) ? raw : null) as T;
  }
  if (Array.isArray(template)) {
    if (!Array.isArray(raw)) {
      return template;
    }
    const createItem = LIST_ITEMS[key];
    if (createItem) {
      return raw.map((item) => merge(createItem(), item, key)) as T;
    }
    return template.map((item, index) => merge(item, raw[index], key)) as T;
  }
  if (typeof template === 'object') {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return template;
    }
    const source = raw as Record<string, unknown>;
    const result = { ...template } as Record<string, unknown>;
    for (const field of Object.keys(result)) {
      result[field] = merge(result[field], source[field], field);
    }
    return result as T;
  }
  if (typeof template === 'number') {
    if (raw === null && !REQUIRED_NUMBERS.has(key)) {
      return raw as T;
    }
    return (typeof raw === 'number' && Number.isFinite(raw) ? raw : template) as T;
  }
  if (typeof raw !== typeof template) {
    return template;
  }
  const allowed = ALLOWED_STRINGS[key];
  return (allowed && !allowed.includes(raw as string) ? template : raw) as T;
}

export function loadDraft(): Character {
  try {
    const saved = localStorage.getItem(DRAFT_KEY);
    return saved ? normalizeCharacter(JSON.parse(saved)) : newCharacter();
  } catch {
    // Blocked storage or a damaged draft: start with a blank sheet rather than fail.
    return newCharacter();
  }
}

export function saveDraft(character: Character): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(character));
  } catch {
    // Storage can be blocked or full; the sheet keeps working, only a reload loses it.
  }
}
