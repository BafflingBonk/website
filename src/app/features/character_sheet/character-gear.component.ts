import { Component, computed, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { newAttack, newFeature, newItem, newMagicItem } from './character-draft';
import { ATTUNEMENT_LIMIT, carriedWeight, carryingCapacity } from './character-sheet.rules';

type ListName = 'attacks' | 'features' | 'equipment' | 'magicItems';

const NEW_ENTRY = {
  attacks: newAttack,
  features: newFeature,
  equipment: newItem,
  magicItems: newMagicItem,
};

/** Attacks, features, proficiencies and equipment: the second page of the sheet. */
@Component({
  selector: 'app-character-gear',
  imports: [FormField],
  templateUrl: './character-gear.component.html',
  styleUrl: './character-gear.component.scss',
})
export class CharacterGearComponent {
  readonly sheet = input.required<FieldTree<Character>>();

  readonly coinTypes = [
    { id: 'cp', label: 'Copper' },
    { id: 'sp', label: 'Silver' },
    { id: 'ep', label: 'Electrum' },
    { id: 'gp', label: 'Gold' },
    { id: 'pp', label: 'Platinum' },
  ] as const;
  readonly rechargeOptions = ['Short rest', 'Long rest', 'Dawn'];
  readonly attunementLimit = ATTUNEMENT_LIMIT;

  private readonly character = computed(() => this.sheet()().value());
  readonly carried = computed(() => carriedWeight(this.character().equipment));
  readonly capacity = computed(() => carryingCapacity(this.character()));
  readonly attuned = computed(
    () => this.character().magicItems.filter((item) => item.attuned).length,
  );

  add(list: ListName): void {
    this.sheet()().value.update((character) => ({
      ...character,
      [list]: [...character[list], NEW_ENTRY[list]()],
    }));
  }

  remove(list: ListName, index: number): void {
    this.sheet()().value.update((character) => ({
      ...character,
      [list]: character[list].filter((_, i) => i !== index),
    }));
  }
}
