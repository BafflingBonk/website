import { Component, computed, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { newSpell } from './character-draft';
import { SRD_SPELLCASTING_CLASSES } from './srd-options';
import {
  ABILITIES,
  calculatedSpellAttackBonus,
  calculatedSpellSaveDc,
  formatModifier,
  spellLevelLabel,
} from './character-sheet.rules';

const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Spellcasting stats, slots and the spells themselves, typed in by the player. */
@Component({
  selector: 'app-character-spells',
  imports: [FormField],
  templateUrl: './character-spells.component.html',
  styleUrl: './character-spells.component.scss',
})
export class CharacterSpellsComponent {
  readonly sheet = input.required<FieldTree<Character>>();

  readonly abilities = ABILITIES;
  readonly casterClasses = SRD_SPELLCASTING_CLASSES;
  readonly spellLevels = SPELL_LEVELS.map((level) => ({ level, label: spellLevelLabel(level) }));
  readonly slotLevels = SPELL_LEVELS.slice(1);

  private readonly spellcasting = computed(() => this.sheet()().value().spellcasting);

  readonly saveDc = computed(() => {
    const value = calculatedSpellSaveDc(this.sheet()().value());
    return value === null ? '—' : String(value);
  });
  readonly attackBonus = computed(() => {
    const value = calculatedSpellAttackBonus(this.sheet()().value());
    return value === null ? '—' : formatModifier(value);
  });

  /** Cantrips, and every level that has slots or spells, with the indexes of its spells. */
  readonly groups = computed(() => {
    const { slots, spells } = this.spellcasting();
    return SPELL_LEVELS.map((level) => ({
      level,
      label: spellLevelLabel(level),
      spellIndexes: spells.flatMap((spell, index) => (spell.spellLevel === level ? [index] : [])),
      hasSlots: level > 0 && (slots[level - 1].max ?? 0) > 0,
    })).filter((group) => group.level === 0 || group.hasSlots || group.spellIndexes.length > 0);
  });

  addSpell(level: number): void {
    this.sheet()
      .spellcasting.spells()
      .value.update((spells) => [...spells, newSpell(level)]);
  }

  removeSpell(index: number): void {
    this.sheet()
      .spellcasting.spells()
      .value.update((spells) => spells.filter((_, i) => i !== index));
  }

  // Bound by hand: a <select> bound with [formField] would store the option's text, not a number.
  setSpellLevel(index: number, event: Event): void {
    const level = Number((event.target as HTMLSelectElement).value);
    this.sheet().spellcasting.spells[index].spellLevel().value.set(level);
  }
}
