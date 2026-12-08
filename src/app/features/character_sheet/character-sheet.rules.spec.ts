import { CasterType, Character, CharacterClass } from '../../core/models/character';
import { newCharacter, newSpellcastingSource } from './character-draft';
import {
  SKILLS,
  abilityModifier,
  averageHitPoints,
  calculateSpellSlots,
  casterLevel,
  hitDiceByDie,
  unmetPrerequisites,
  carriedWeight,
  carryingCapacity,
  helperTotal,
  pointBuyCost,
  pointsSpent,
  formatModifier,
  hitDiceSummary,
  initiative,
  passiveScore,
  proficiencyBonus,
  proficiencyBonusForLevel,
  savingThrow,
  skillModifier,
  spellAttackBonus,
  spellLevelLabel,
  spellSaveDc,
  totalLevel,
} from './character-sheet.rules';

function skill(id: string) {
  return SKILLS.find((entry) => entry.id === id)!;
}

/** A level 5 character (proficiency +3) with Dexterity 16 and Wisdom 12. */
function createCharacter(): Character {
  const character = newCharacter();
  character.classes[0] = { name: 'Rogue', subclass: '', level: 5, hitDie: 8, casterType: 'none' };
  character.abilityScores.dex = 16;
  character.abilityScores.wis = 12;
  return character;
}

describe('character sheet rules', () => {
  it('derives ability modifiers, counting an empty score as 10', () => {
    expect(abilityModifier(1)).toBe(-5);
    expect(abilityModifier(9)).toBe(-1);
    expect(abilityModifier(10)).toBe(0);
    expect(abilityModifier(15)).toBe(2);
    expect(abilityModifier(30)).toBe(10);
    expect(abilityModifier(null)).toBe(0);
  });

  it('raises the proficiency bonus every four levels', () => {
    expect([1, 4, 5, 8, 9, 13, 17, 20].map(proficiencyBonusForLevel)).toEqual([
      2, 2, 3, 3, 4, 5, 6, 6,
    ]);
    expect(proficiencyBonusForLevel(0)).toBe(2);
  });

  it('adds up the levels of all classes', () => {
    const character = createCharacter();
    character.classes.push({
      name: 'Fighter',
      subclass: '',
      level: 2,
      hitDie: 10,
      casterType: 'none',
    });
    character.classes.push({ name: '', subclass: '', level: null, hitDie: 8, casterType: 'none' });

    expect(totalLevel(character.classes)).toBe(7);
    expect(proficiencyBonus(character)).toBe(3);
  });

  it('adds proficiency to proficient saving throws only', () => {
    const character = createCharacter();
    character.savingThrows.dex.proficient = true;

    expect(savingThrow(character, 'dex')).toBe(6);
    expect(savingThrow(character, 'wis')).toBe(1);
  });

  it('doubles proficiency for expertise', () => {
    const character = createCharacter();
    character.skills.stealth.proficiency = 'proficient';
    character.skills.acrobatics.proficiency = 'expertise';

    expect(skillModifier(character, skill('stealth'))).toBe(6);
    expect(skillModifier(character, skill('acrobatics'))).toBe(9);
    expect(skillModifier(character, skill('sleightOfHand'))).toBe(3);
  });

  it('adds half proficiency, rounded down, with Jack of All Trades', () => {
    const character = createCharacter();
    character.jackOfAllTrades = true;
    character.skills.stealth.proficiency = 'proficient';

    expect(skillModifier(character, skill('sleightOfHand'))).toBe(4);
    expect(skillModifier(character, skill('stealth'))).toBe(6);
    expect(initiative(character)).toBe(4);
  });

  it('prefers values set by hand over calculated ones', () => {
    const character = createCharacter();
    character.proficiencyBonusOverride = 4;
    character.skills.perception.override = 0;
    character.savingThrows.dex.override = -2;
    character.combat.initiativeOverride = 7;

    expect(proficiencyBonus(character)).toBe(4);
    expect(skillModifier(character, skill('perception'))).toBe(0);
    expect(passiveScore(character, 'perception')).toBe(10);
    expect(savingThrow(character, 'dex')).toBe(-2);
    expect(initiative(character)).toBe(7);
  });

  it('calculates passive scores as 10 plus the skill', () => {
    const character = createCharacter();
    character.skills.perception.proficiency = 'proficient';

    expect(passiveScore(character, 'perception')).toBe(14);
    expect(passiveScore(character, 'investigation')).toBe(10);
  });

  it('sums Hit Dice by die size, largest first', () => {
    expect(
      hitDiceSummary([
        { name: 'Rogue', subclass: '', level: 3, hitDie: 8, casterType: 'none' },
        { name: 'Fighter', subclass: '', level: 2, hitDie: 10, casterType: 'none' },
        { name: 'Bard', subclass: '', level: 1, hitDie: 8, casterType: 'none' },
        { name: '', subclass: '', level: null, hitDie: 12, casterType: 'none' },
      ]),
    ).toBe('2d10 + 4d8');
    expect(hitDiceSummary([])).toBe('');
  });

  it('calculates spell save DC and attack bonus per spellcasting source', () => {
    const character = createCharacter();
    const source = newSpellcastingSource('Rogue');
    expect(spellSaveDc(character, source)).toBeNull();
    expect(spellAttackBonus(character, source)).toBeNull();

    source.ability = 'dex';
    expect(spellSaveDc(character, source)).toBe(14);
    expect(spellAttackBonus(character, source)).toBe(6);

    const wisdom = newSpellcastingSource('Cleric', 'wis');
    expect(spellSaveDc(character, wisdom)).toBe(12);

    source.saveDcOverride = 15;
    source.attackBonusOverride = 7;
    expect(spellSaveDc(character, source)).toBe(15);
    expect(spellAttackBonus(character, source)).toBe(7);
  });

  function classes(...entries: [string, number, CasterType][]): CharacterClass[] {
    return entries.map(([name, level, casterType]) => ({
      name,
      subclass: '',
      level,
      hitDie: 8,
      casterType,
    }));
  }

  it('uses the own slot progression of a single class', () => {
    expect(calculateSpellSlots(classes(['Wizard', 5, 'full'])).slots).toEqual([
      4, 3, 2, 0, 0, 0, 0, 0, 0,
    ]);
    expect(casterLevel(classes(['Paladin', 1, 'half']))).toBe(0);
    expect(casterLevel(classes(['Paladin', 5, 'half']))).toBe(3);
    expect(casterLevel(classes(['Fighter', 3, 'third']))).toBe(1);
    expect(casterLevel(classes(['Fighter', 7, 'third']))).toBe(3);
    expect(calculateSpellSlots(classes(['Wizard', 20, 'full'])).slots).toEqual([
      4, 3, 3, 3, 3, 2, 2, 1, 1,
    ]);
  });

  it('adds up multiclass caster levels, rounding half and third casters down', () => {
    expect(casterLevel(classes(['Paladin', 5, 'half'], ['Sorcerer', 3, 'full']))).toBe(5);
    expect(casterLevel(classes(['Paladin', 1, 'half'], ['Wizard', 5, 'full']))).toBe(5);
    expect(casterLevel(classes(['Fighter', 8, 'third'], ['Ranger', 5, 'half']))).toBe(4);
    expect(casterLevel(classes(['Rogue', 4, 'none'], ['Cleric', 3, 'full']))).toBe(3);
  });

  it('keeps Pact Magic apart from the other slots', () => {
    expect(calculateSpellSlots(classes(['Warlock', 5, 'pact']))).toEqual({
      slots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      pact: { count: 2, slotLevel: 3 },
    });
    const mixed = calculateSpellSlots(classes(['Warlock', 2, 'pact'], ['Sorcerer', 3, 'full']));
    expect(mixed.slots.slice(0, 3)).toEqual([4, 2, 0]);
    expect(mixed.pact).toEqual({ count: 2, slotLevel: 1 });
    expect(calculateSpellSlots(classes(['Warlock', 1, 'pact'])).pact).toEqual({
      count: 1,
      slotLevel: 1,
    });
    expect(calculateSpellSlots(classes(['Warlock', 17, 'pact'])).pact).toEqual({
      count: 4,
      slotLevel: 5,
    });
  });

  it('averages hit points over all classes, with the full die only at the very first level', () => {
    const character = newCharacter();
    character.abilityScores.con = 14;
    character.classes = [
      { name: 'Fighter', subclass: '', level: 1, hitDie: 10, casterType: 'none' },
      { name: 'Rogue', subclass: '', level: 2, hitDie: 8, casterType: 'none' },
    ];
    expect(averageHitPoints(character)).toBe(12 + 7 + 7);

    character.abilityScores.con = 1;
    character.classes = [{ name: 'Wizard', subclass: '', level: 3, hitDie: 6, casterType: 'full' }];
    expect(averageHitPoints(character)).toBe(3);

    character.classes = [{ name: '', subclass: '', level: null, hitDie: 8, casterType: 'none' }];
    expect(averageHitPoints(character)).toBeNull();
  });

  it('lists the Hit Dice by size', () => {
    expect(
      hitDiceByDie([
        { name: 'Rogue', subclass: '', level: 3, hitDie: 8, casterType: 'none' },
        { name: 'Fighter', subclass: '', level: 2, hitDie: 10, casterType: 'none' },
      ]),
    ).toEqual([
      { die: 'd10', sides: 10, count: 2 },
      { die: 'd8', sides: 8, count: 3 },
    ]);
  });

  it('names unmet multiclassing prerequisites, but only when multiclassing', () => {
    const character = newCharacter();
    character.abilityScores.dex = 14;
    character.abilityScores.wis = 10;
    character.classes = classes(['Fighter', 3, 'none']).concat(classes(['Monk', 1, 'none']));
    expect(unmetPrerequisites(character)).toEqual([
      { className: 'Monk', requirement: 'Dexterity 13 and Wisdom 13' },
    ]);

    character.abilityScores.dex = 10;
    character.abilityScores.str = 10;
    expect(unmetPrerequisites(character)[0]).toEqual({
      className: 'Fighter',
      requirement: 'Strength 13 or Dexterity 13',
    });

    character.classes = classes(['Monk', 4, 'none']);
    expect(unmetPrerequisites(character)).toEqual([]);
  });

  it('names spell levels', () => {
    expect([0, 1, 2, 3, 4, 9].map(spellLevelLabel)).toEqual([
      'Cantrips',
      '1st level',
      '2nd level',
      '3rd level',
      '4th level',
      '9th level',
    ]);
  });

  it('carries Strength × 15 pounds and adds up the equipment', () => {
    const character = createCharacter();
    character.abilityScores.str = 14;
    expect(carryingCapacity(character)).toBe(210);

    expect(
      carriedWeight([
        { name: 'Rope', quantity: 1, weight: 10, notes: '' },
        { name: 'Darts', quantity: 10, weight: 0.25, notes: '' },
        { name: 'Pouch', quantity: null, weight: 1, notes: '' },
        { name: 'Letter', quantity: 3, weight: null, notes: '' },
      ]),
    ).toBe(13.5);
  });

  it('prices point buy from 8 (free) to 15 (9 points)', () => {
    expect([8, 9, 13, 14, 15].map(pointBuyCost)).toEqual([0, 1, 5, 7, 9]);
    expect(pointBuyCost(7)).toBeNull();
    expect(pointBuyCost(16)).toBeNull();
    expect(pointsSpent({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: null })).toBe(27);
  });

  it('adds species bonus and increases to the base score', () => {
    const helper = newCharacter().abilityHelper;
    helper.base.con = 14;
    helper.speciesBonus.con = 2;
    helper.increases.con = 2;
    helper.base.wis = null;
    helper.speciesBonus.wis = 1;

    expect(helperTotal(helper, 'con')).toBe(18);
    expect(helperTotal(helper, 'str')).toBe(8);
    expect(helperTotal(helper, 'wis')).toBeNull();
  });

  it('formats modifiers with a sign', () => {
    expect(formatModifier(3)).toBe('+3');
    expect(formatModifier(0)).toBe('+0');
    expect(formatModifier(-1)).toBe('-1');
  });
});
