import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { CharacterSpellsComponent } from './character-spells.component';
import { newCharacter } from './character-draft';

describe('CharacterSpellsComponent', () => {
  let fixture: ComponentFixture<CharacterSpellsComponent>;
  let element: HTMLElement;
  let character: ReturnType<typeof signal<Character>>;

  async function clickButton(text: string): Promise<void> {
    [...element.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === text)!
      .click();
    await fixture.whenStable();
  }

  async function enableSpellcasting(): Promise<void> {
    element.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CharacterSpellsComponent],
    }).compileComponents();
    const start = newCharacter();
    start.abilityScores.wis = 16;
    start.abilityScores.cha = 14;
    start.classes = [
      { name: 'Cleric', subclass: '', level: 3, hitDie: 8, casterType: 'full' },
      { name: 'Sorcerer', subclass: '', level: 2, hitDie: 6, casterType: 'full' },
    ];
    character = signal(start);
    fixture = TestBed.createComponent(CharacterSpellsComponent);
    fixture.componentRef.setInput(
      'sheet',
      TestBed.runInInjectionContext(() => form(character)),
    );
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('sets up one spellcasting entry per casting class, each with its own DC', async () => {
    await enableSpellcasting();

    const sources = character().spellcasting.sources;
    expect(sources.map((source) => [source.name, source.ability])).toEqual([
      ['Cleric', 'wis'],
      ['Sorcerer', 'cha'],
    ]);
    const dcs = [...element.querySelectorAll<HTMLInputElement>('.source-row .stat input')]
      .filter((_, index) => index % 2 === 0)
      .map((input) => input.placeholder);
    expect(dcs).toEqual(['14', '13']);
  });

  it('calculates multiclass slots from the classes', async () => {
    await enableSpellcasting();
    await clickButton('Calculate slots');

    expect(character().spellcasting.slots.map((slots) => slots.max)).toEqual([
      4,
      3,
      2,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(element.textContent).toContain('Caster level 5');
    const headings = [...element.querySelectorAll('.spell-group .sheet-heading')].map((heading) =>
      heading.textContent?.trim(),
    );
    expect(headings).toEqual(['Cantrips', '1st level', '2nd level', '3rd level']);
  });

  it('shows Pact Magic slots for a Warlock and their levels for spells', async () => {
    character.update((value) => ({
      ...value,
      classes: [{ name: 'Warlock', subclass: '', level: 5, hitDie: 8, casterType: 'pact' }],
    }));
    await enableSpellcasting();
    await clickButton('Calculate slots');

    expect(character().spellcasting.pactSlots).toEqual({ count: 2, slotLevel: 3, used: null });
    expect(element.querySelector('.pact')).not.toBeNull();
    expect(element.querySelectorAll('.spell-group').length).toBe(4);
  });

  it('asks which class casts a spell once there are several', async () => {
    await enableSpellcasting();
    await clickButton('Add cantrip');

    const select = element.querySelector<HTMLSelectElement>('.spell-row--sources select')!;
    const [, sorcerer] = character().spellcasting.sources;
    expect(character().spellcasting.spells[0].sourceId).toBe(
      character().spellcasting.sources[0].id,
    );

    select.value = sorcerer.id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(character().spellcasting.spells[0].sourceId).toBe(sorcerer.id);

    element
      .querySelector<HTMLButtonElement>('[aria-label="Remove spellcasting Sorcerer"]')!
      .click();
    await fixture.whenStable();
    expect(character().spellcasting.spells[0].sourceId).toBe('');
    expect(element.querySelector('.spell-row--sources')).toBeNull();
  });
});
