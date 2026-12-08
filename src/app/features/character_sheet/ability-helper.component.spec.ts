import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { AbilityHelperComponent } from './ability-helper.component';
import { newCharacter } from './character-draft';

describe('AbilityHelperComponent', () => {
  let fixture: ComponentFixture<AbilityHelperComponent>;
  let element: HTMLElement;
  let character: ReturnType<typeof signal<Character>>;

  function button(label: string): HTMLButtonElement {
    return element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  }

  function buttonWithText(text: string): HTMLButtonElement | undefined {
    return [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (candidate) => candidate.textContent?.trim() === text,
    );
  }

  async function click(target: HTMLElement, times = 1): Promise<void> {
    for (let i = 0; i < times; i++) {
      target.click();
      await fixture.whenStable();
    }
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AbilityHelperComponent] }).compileComponents();
    character = signal(newCharacter());
    fixture = TestBed.createComponent(AbilityHelperComponent);
    fixture.componentRef.setInput(
      'sheet',
      TestBed.runInInjectionContext(() => form(character)),
    );
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('writes point-buy scores into the sheet and stops at the budget', async () => {
    await click(button('Raise Strength'), 7);
    expect(character().abilityScores.str).toBe(15);
    expect(button('Raise Strength').disabled).toBe(true);

    await click(button('Raise Dexterity'), 7);
    await click(button('Raise Constitution'), 7);
    expect(element.querySelector('.points strong')!.textContent).toBe('0');
    expect(button('Raise Wisdom').disabled).toBe(true);
    expect(character().abilityScores.wis).toBe(10);
  });

  it('fills in the SRD species bonuses', async () => {
    character.update((value) => ({ ...value, species: 'Hill Dwarf' }));
    await fixture.whenStable();

    await click(buttonWithText('Use Hill Dwarf bonuses')!);

    expect(character().abilityHelper.speciesBonus.con).toBe(2);
    expect(character().abilityHelper.speciesBonus.wis).toBe(1);
    expect(character().abilityScores.con).toBe(10);
    expect(character().abilityScores.wis).toBe(9);
  });

  it('offers no species button for species outside the SRD', async () => {
    character.update((value) => ({ ...value, species: 'Moth Folk' }));
    await fixture.whenStable();
    expect(buttonWithText('Use Moth Folk bonuses')).toBeUndefined();
  });

  it('lets each standard-array value be used once', async () => {
    await click(element.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]);
    const strength = element.querySelector<HTMLSelectElement>(
      'select[aria-label="Strength base score"]',
    )!;
    strength.value = '15';
    strength.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(character().abilityScores.str).toBe(15);
    const dexterityFifteen = element.querySelector<HTMLOptionElement>(
      'select[aria-label="Dexterity base score"] option[value="15"]',
    )!;
    expect(dexterityFifteen.disabled).toBe(true);
  });

  it('leaves scores typed on the sheet alone until their ability changes here', async () => {
    character.update((value) => ({
      ...value,
      abilityScores: { ...value.abilityScores, int: 17 },
    }));
    await fixture.whenStable();

    await click(button('Raise Strength'));
    expect(character().abilityScores.int).toBe(17);
    expect(element.textContent).toContain('sheet: 17');

    await click(buttonWithText('Apply all totals')!);
    expect(character().abilityScores.int).toBe(8);
  });
});
