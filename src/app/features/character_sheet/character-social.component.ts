import { Component, computed, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Character, Social } from '../../core/models/character';
import { CharacterConnectionsComponent } from './character-connections.component';
import { newArcEntry, newDebt, newGoal, newSecret } from './character-draft';

type ListName = 'secrets' | 'goals' | 'debts' | 'arc';

/** The text fields of `Social`, which the prompt lists below point at. */
type SocialText = { [K in keyof Social]: Social[K] extends string ? K : never }[keyof Social];

interface Prompt {
  key: SocialText;
  label: string;
  placeholder: string;
}

const NEW_ENTRY = { secrets: newSecret, goals: newGoal, debts: newDebt, arc: newArcEntry };

const LOOK: Prompt[] = [
  { key: 'pronouns', label: 'Pronouns', placeholder: '' },
  { key: 'age', label: 'Age', placeholder: '' },
  { key: 'look', label: 'Look', placeholder: 'What people notice first, in one line' },
  { key: 'voice', label: 'Voice & speech', placeholder: 'Slow and formal, a thick accent, …' },
  { key: 'mannerism', label: 'Mannerism or tell', placeholder: 'What they do when nervous' },
  { key: 'catchphrase', label: 'Catchphrase', placeholder: 'Something they always say' },
];

const DRIVES: Prompt[] = [
  { key: 'want', label: 'Want', placeholder: 'What they chase after' },
  {
    key: 'need',
    label: 'Need',
    placeholder: 'What they lack even if they don’t know it',
  },
  { key: 'fear', label: 'Fear', placeholder: 'What they would do almost anything to avoid' },
  { key: 'line', label: 'A line they won’t cross', placeholder: 'Whatever it costs' },
  {
    key: 'contradiction',
    label: 'Contradiction',
    placeholder: 'The part of them that doesn’t add up',
  },
];

const CLASSIC: Prompt[] = [
  { key: 'traits', label: 'Personality traits', placeholder: '' },
  { key: 'ideals', label: 'Ideals', placeholder: '' },
  { key: 'bonds', label: 'Bonds', placeholder: '' },
  { key: 'flaws', label: 'Flaws', placeholder: '' },
];

const BACKSTORY: Prompt[] = [
  {
    key: 'origin',
    label: 'Where I come from',
    placeholder: 'The place, the people, and what home means to me',
  },
  {
    key: 'turningPoint',
    label: 'The turning point',
    placeholder: 'What happened that made me leave and take up this life',
  },
  {
    key: 'runningFromOrToward',
    label: 'Running from, or running toward',
    placeholder: 'What I am trying to get away from, or get to',
  },
  {
    key: 'unfinishedBusiness',
    label: 'Unfinished business',
    placeholder: 'What is still waiting to be resolved and what to do about it',
  },
  { key: 'backstory', label: 'Anything else', placeholder: '' },
];

/** The social page: who the character is, who they know, and where their story is going. */
@Component({
  selector: 'app-character-social',
  imports: [CharacterConnectionsComponent, FormField],
  templateUrl: './character-social.component.html',
  styleUrl: './character-social.component.scss',
})
export class CharacterSocialComponent {
  readonly sheet = input.required<FieldTree<Character>>();

  readonly look = LOOK;
  readonly drives = DRIVES;
  readonly classic = CLASSIC;
  readonly backstory = BACKSTORY;
  readonly hookSlots = [0, 1, 2];

  /** Everyone who can know a secret: the party first, then the connections. */
  readonly people = computed(() => {
    const social = this.sheet().social().value();
    return [
      ...social.partyBonds.map((bond) => ({
        id: bond.id,
        name: bond.name.trim() || 'Party member',
      })),
      ...social.connections.map((person) => ({
        id: person.id,
        name: person.name.trim() || 'Connection',
      })),
    ];
  });

  add(list: ListName): void {
    this.sheet()
      .social()
      .value.update((social) => ({ ...social, [list]: [...social[list], NEW_ENTRY[list]()] }));
  }

  remove(list: ListName, index: number): void {
    this.sheet()
      .social()
      .value.update((social) => ({
        ...social,
        [list]: social[list].filter((_, i) => i !== index),
      }));
  }

  toggleKnownBy(secretIndex: number, personId: string): void {
    this.sheet()
      .social.secrets[secretIndex].knownBy()
      .value.update((ids) =>
        ids.includes(personId) ? ids.filter((id) => id !== personId) : [...ids, personId],
      );
  }
}
