import {
  CHARACTER_SCHEMA_VERSION,
  loadDraft,
  newCharacter,
  normalizeCharacter,
  saveDraft,
} from './character-draft';

describe('character draft', () => {
  beforeEach(() => localStorage.clear());

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('starts with a blank sheet when nothing is stored', () => {
    expect(loadDraft()).toEqual(newCharacter());
  });

  it('keeps a stored draft across a reload', () => {
    const character = newCharacter();
    character.name = 'Wren';
    character.abilityScores.str = null;
    character.classes[0].level = null;
    character.skills.arcana = { proficiency: 'expertise', override: 5 };
    character.combat.deathSaveFailures = [true, false, false];

    saveDraft(character);

    expect(loadDraft()).toEqual(character);
  });

  it('starts blank when the stored draft is damaged or storage is blocked', () => {
    localStorage.setItem('character-sheet-draft', '{ not json');
    expect(loadDraft()).toEqual(newCharacter());

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadDraft()).toEqual(newCharacter());
  });

  it('does not fail when the draft cannot be stored', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => saveDraft(newCharacter())).not.toThrow();
  });

  it('replaces wrong or missing fields with defaults and drops unknown ones', () => {
    const character = normalizeCharacter({
      schemaVersion: 0,
      name: 42,
      species: 'Tiefling',
      abilityScores: { dex: 14, con: 'high' },
      skills: { stealth: { proficiency: 'master', override: 3 } },
      classes: [{ name: 'Wizard', level: 3, hitDie: null }, 'junk'],
      combat: { deathSaveSuccesses: [true, 'yes'], speed: null },
      secret: 'dropped',
    });
    const blank = newCharacter();

    expect(character.schemaVersion).toBe(CHARACTER_SCHEMA_VERSION);
    expect(character.name).toBe('');
    expect(character.species).toBe('Tiefling');
    expect(character.abilityScores).toEqual({ ...blank.abilityScores, dex: 14 });
    expect(character.skills.stealth).toEqual({ proficiency: 'none', override: 3 });
    expect(character.classes).toEqual([
      { name: 'Wizard', subclass: '', level: 3, hitDie: 8, casterType: 'none' },
      { name: '', subclass: '', level: 1, hitDie: 8, casterType: 'none' },
    ]);
    expect(character.combat.deathSaveSuccesses).toEqual([true, false, false]);
    expect(character.combat.speed).toBe('30 ft.');
    expect('secret' in character).toBe(false);
  });

  it('repairs list entries and keeps spell levels between 0 and 9', () => {
    const character = normalizeCharacter({
      spellcasting: {
        ability: 'luck',
        spells: [{ name: 'Light', spellLevel: 0 }, { spellLevel: 12 }, { spellLevel: -1 }],
        slots: [{ max: 4, used: 1 }],
      },
      magicItems: [{ name: 'Wand', chargesMax: 7, attuned: 'yes' }],
    });

    expect(character.spellcasting.sources).toEqual([]);
    expect(character.spellcasting.spells.map((spell) => spell.spellLevel)).toEqual([0, 9, 0]);
    expect(character.spellcasting.spells[0].name).toBe('Light');
    expect(character.spellcasting.slots.length).toBe(9);
    expect(character.spellcasting.slots[0]).toEqual({ max: 4, used: 1 });
    expect(character.magicItems[0]).toEqual({
      name: 'Wand',
      attuned: false,
      chargesMax: 7,
      chargesUsed: null,
      recharge: '',
      description: '',
    });
  });

  it('checks social values and gives every connection a unique id', () => {
    const character = normalizeCharacter({
      social: {
        connections: [
          { id: 'a1', name: 'Mira', attitude: 'smitten', status: 'dead' },
          { id: 'a1', name: 'Copy' },
          { name: 'No id' },
        ],
        partyBonds: [{ id: '', name: 'Jory' }],
        secrets: [{ text: 'I stole the bell', knownBy: ['a1', 7] }],
        hooks: ['My sister is alive'],
      },
    });
    const { connections, partyBonds, secrets, hooks } = character.social;
    const ids = [...connections, ...partyBonds].map((entry) => entry.id);

    expect(connections[0]).toMatchObject({ id: 'a1', attitude: 'neutral', status: 'dead' });
    expect(new Set(ids).size).toBe(4);
    expect(ids.every((id) => id.length > 0)).toBe(true);
    expect(secrets[0].knownBy).toEqual(['a1', '']);
    expect(hooks).toEqual(['My sister is alive', '', '']);
  });

  it('repairs multiclass data: dice, caster types, sources and the spells that use them', () => {
    const character = normalizeCharacter({
      classes: [{ name: 'Odd', hitDie: 7, casterType: 'quarter' }],
      combat: { hitDiceSpent: 3 },
      spellcasting: {
        sources: [
          { id: 's1', name: 'Cleric', ability: 'wis' },
          { id: 's1', name: 'Sorcerer', ability: 'luck' },
        ],
        spells: [
          { name: 'Bless', sourceId: 's1' },
          { name: 'Lost', sourceId: 'gone' },
        ],
      },
    });
    const [cleric, sorcerer] = character.spellcasting.sources;

    expect(character.classes[0]).toMatchObject({ hitDie: 8, casterType: 'none' });
    expect(character.combat.hitDiceSpent).toEqual({ d6: null, d8: null, d10: null, d12: null });
    expect(cleric).toMatchObject({ id: 's1', ability: 'wis' });
    expect(sorcerer.id).not.toBe('s1');
    expect(sorcerer.ability).toBe('');
    expect(character.spellcasting.spells.map((spell) => spell.sourceId)).toEqual(['s1', '']);
  });

  it('turns anything that is not an object into a blank sheet', () => {
    expect(normalizeCharacter(null)).toEqual(newCharacter());
    expect(normalizeCharacter([1, 2])).toEqual(newCharacter());
    expect(normalizeCharacter('Wren')).toEqual(newCharacter());
  });
});
