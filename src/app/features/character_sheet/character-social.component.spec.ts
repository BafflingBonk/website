import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { CharacterSocialComponent } from './character-social.component';
import { newCharacter } from './character-draft';

describe('CharacterSocialComponent', () => {
  let fixture: ComponentFixture<CharacterSocialComponent>;
  let element: HTMLElement;
  let character: ReturnType<typeof signal<Character>>;

  async function clickButton(label: string): Promise<void> {
    [...element.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === label)!
      .click();
    await fixture.whenStable();
  }

  async function type(input: HTMLInputElement, value: string): Promise<void> {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CharacterSocialComponent],
    }).compileComponents();
    character = signal(newCharacter());
    fixture = TestBed.createComponent(CharacterSocialComponent);
    fixture.componentRef.setInput(
      'sheet',
      TestBed.runInInjectionContext(() => form(character)),
    );
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('sets how a connection feels about the character', async () => {
    await clickButton('Add connection');
    const card = element.querySelector<HTMLElement>('.connection')!;
    expect(card.dataset['attitude']).toBe('neutral');

    card.querySelector<HTMLInputElement>('[data-attitude="hostile"] input')!.click();
    await fixture.whenStable();

    expect(character().social.connections[0].attitude).toBe('hostile');
    expect(card.dataset['attitude']).toBe('hostile');
  });

  it('marks who knows a secret and forgets people who are removed', async () => {
    await clickButton('Add connection');
    await type(element.querySelector<HTMLInputElement>('.connection input')!, 'Mira');
    await clickButton('Add secret');

    const mira = [...element.querySelectorAll<HTMLLabelElement>('.known-by label')].find(
      (label) => label.textContent?.trim() === 'Mira',
    )!;
    mira.querySelector('input')!.click();
    await fixture.whenStable();
    expect(character().social.secrets[0].knownBy).toEqual([character().social.connections[0].id]);

    element.querySelector<HTMLButtonElement>('[aria-label="Remove connection Mira"]')!.click();
    await fixture.whenStable();
    expect(character().social.secrets[0].knownBy).toEqual([]);
    expect(element.querySelector('.known-by')!.textContent).toContain('Add party members');
  });

  it('crosses out goals that are done', async () => {
    await clickButton('Add goal');
    const row = element.querySelector('.goal-row')!;

    row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    await fixture.whenStable();

    expect(character().social.goals[0].done).toBe(true);
    expect(row.classList).toContain('goal-row--done');
  });

  it('keeps answers to the backstory prompts', async () => {
    const origin = element.querySelector<HTMLTextAreaElement>(
      'textarea[placeholder^="The place, the people"]',
    )!;
    origin.value = 'A salt-mining town';
    origin.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(character().social.origin).toBe('A salt-mining town');
  });
});
