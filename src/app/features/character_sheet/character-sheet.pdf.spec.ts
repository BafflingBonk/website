import { PDFDocument } from 'pdf-lib';
import { Character } from '../../core/models/character';
import {
  newAttack,
  newCharacter,
  newConnection,
  newFeature,
  newItem,
  newMagicItem,
  newPartyBond,
  newSpell,
  newSpellcastingSource,
} from './character-draft';
import { createCharacterPdf, pdfFileName, readCharacterFromPdf } from './character-sheet.pdf';

/** A character with something in every section, so every part of the layout gets drawn. */
function fullCharacter(): Character {
  const character = newCharacter();
  character.name = 'Wren Ashdown';
  character.playerName = 'Sam';
  character.species = 'Lightfoot Halfling';
  character.classes = [
    { name: 'Rogue', subclass: 'Thief', level: 3, hitDie: 8, casterType: 'none' },
    { name: 'Fighter', subclass: '', level: 2, hitDie: 10, casterType: 'none' },
  ];
  character.skills.stealth.proficiency = 'expertise';
  character.savingThrows.dex.proficient = true;
  character.combat.deathSaveFailures = [true, false, false];
  character.attacks = [{ ...newAttack(), name: 'Shortsword', bonus: '+6', damage: '1d6+4' }];
  character.features = [
    {
      ...newFeature(),
      name: 'Second Wind',
      usesMax: 1,
      recharge: 'Short rest',
      description: 'Heal.',
    },
  ];
  character.proficiencies.languages = 'Common, Halfling';
  character.equipment = [{ ...newItem(), name: 'Rope', weight: 10 }];
  character.coins.gp = 12;
  character.magicItems = [{ ...newMagicItem(), name: 'Wand', chargesMax: 7, chargesUsed: 2 }];
  character.spellcasting.enabled = true;
  character.spellcasting.sources = [
    newSpellcastingSource('Wizard', 'int'),
    newSpellcastingSource('Warlock', 'cha'),
  ];
  character.spellcasting.pactSlots = { count: 2, slotLevel: 1, used: 1 };
  character.combat.hitDiceSpent.d10 = 1;
  character.spellcasting.slots[0] = { max: 2, used: 1 };
  character.spellcasting.spells = [
    { ...newSpell(0), name: 'Mage Hand' },
    { ...newSpell(1), name: 'Sleep', prepared: true, notes: 'Bad idea near the party.' },
  ];
  const mira = { ...newConnection(), name: 'Mira', attitude: 'wary' as const, wants: 'Her bell' };
  character.social.connections = [mira];
  character.social.partyBonds = [{ ...newPartyBond(), name: 'Jory', bond: 'Saved my life' }];
  character.social.secrets = [{ text: 'I took the bell', knownBy: [mira.id] }];
  character.social.want = 'To be left alone';
  character.social.origin = 'A salt-mining town';
  character.social.goals = [{ text: 'Return the bell', longTerm: true, done: false }];
  character.notes = 'Owes the innkeeper a song.';
  return character;
}

describe('character sheet PDF', () => {
  it('carries the character and reads it back unchanged', async () => {
    const character = fullCharacter();

    const bytes = await createCharacterPdf(character, 'a4');

    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(await readCharacterFromPdf(bytes)).toEqual(character);
  });

  it('makes a dark version for screens with the same pages and data', async () => {
    const character = fullCharacter();

    const print = await PDFDocument.load(await createCharacterPdf(character, 'a4', 'print'));
    const screenBytes = await createCharacterPdf(character, 'a4', 'screen');
    const screen = await PDFDocument.load(screenBytes);

    expect(screen.getPageCount()).toBe(print.getPageCount());
    expect(await readCharacterFromPdf(screenBytes)).toEqual(character);
  });

  it('uses the chosen paper size', async () => {
    const a4 = await PDFDocument.load(await createCharacterPdf(newCharacter(), 'a4'));
    const a5 = await PDFDocument.load(await createCharacterPdf(newCharacter(), 'a5'));
    const letter = await PDFDocument.load(await createCharacterPdf(newCharacter(), 'letter'));

    expect(Math.round(a4.getPage(0).getHeight())).toBe(842);
    expect(Math.round(a5.getPage(0).getWidth())).toBe(420);
    expect(Math.round(a5.getPage(0).getHeight())).toBe(595);
    expect(Math.round(letter.getPage(0).getHeight())).toBe(792);
  });

  it('adds pages for spells and the social side only when they have content', async () => {
    const blank = await PDFDocument.load(await createCharacterPdf(newCharacter(), 'a4'));
    const full = await PDFDocument.load(await createCharacterPdf(fullCharacter(), 'a4'));

    expect(blank.getPageCount()).toBe(1);
    expect(full.getPageCount()).toBeGreaterThanOrEqual(3);
  });

  it('flows long text onto more pages instead of cutting it off', async () => {
    const character = newCharacter();
    character.notes = 'A very long story. '.repeat(1500);

    const doc = await PDFDocument.load(await createCharacterPdf(character, 'a4'));

    expect(doc.getPageCount()).toBeGreaterThan(3);
  });

  it('copes with characters the PDF fonts do not have', async () => {
    const character = newCharacter();
    character.name = 'Łucja Ørnsdóttir 🐉';
    character.notes = 'Привет, 你好 — “quotes” … and a\ttab';

    const bytes = await createCharacterPdf(character, 'a4');

    expect((await readCharacterFromPdf(bytes))?.name).toBe('Łucja Ørnsdóttir 🐉');
  });

  it('returns null for PDFs from elsewhere and for files that are not PDFs', async () => {
    const other = await PDFDocument.create();
    other.addPage();

    expect(await readCharacterFromPdf(await other.save())).toBeNull();
    expect(await readCharacterFromPdf(new TextEncoder().encode('not a pdf'))).toBeNull();
  });

  it('names the file after the character', () => {
    const character = newCharacter();
    expect(pdfFileName(character)).toBe('character-sheet.pdf');

    character.name = '  Wren Ashdown, the Bold! ';
    expect(pdfFileName(character)).toBe('wren-ashdown-the-bold-sheet.pdf');

    character.name = 'Éowyn';
    expect(pdfFileName(character)).toBe('eowyn-sheet.pdf');
  });
});
