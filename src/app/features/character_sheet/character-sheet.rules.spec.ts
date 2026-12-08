import { Character } from '../../core/models/character';
import { newCharacter } from './character-draft';
import {
  SKILLS,
  abilityModifier,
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
  character.classes[0] = { name: 'Rogue', subclass: '', level: 5, hitDie: 8 };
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
    character.classes.push({ name: 'Fighter', subclass: '', level: 2, hitDie: 10 });
    character.classes.push({ name: '', subclass: '', level: null, hitDie: 8 });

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
        { name: 'Rogue', subclass: '', level: 3, hitDie: 8 },
        { name: 'Fighter', subclass: '', level: 2, hitDie: 10 },
        { name: 'Bard', subclass: '', level: 1, hitDie: 8 },
        { name: '', subclass: '', level: null, hitDie: 12 },
      ]),
    ).toBe('2d10 + 4d8');
    expect(hitDiceSummary([])).toBe('');
  });

  it('calculates spell save DC and attack bonus from the spellcasting ability', () => {
    const character = createCharacter();
    expect(spellSaveDc(character)).toBeNull();
    expect(spellAttackBonus(character)).toBeNull();

    character.spellcasting.ability = 'dex';
    expect(spellSaveDc(character)).toBe(14);
    expect(spellAttackBonus(character)).toBe(6);

    character.spellcasting.saveDcOverride = 15;
    character.spellcasting.attackBonusOverride = 7;
    expect(spellSaveDc(character)).toBe(15);
    expect(spellAttackBonus(character)).toBe(7);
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
