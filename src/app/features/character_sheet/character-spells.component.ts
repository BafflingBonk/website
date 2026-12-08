import { Component, computed, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { newSpell, newSpellcastingSource } from './character-draft';
import {
  ABILITIES,
  calculateSpellSlots,
  calculatedSpellAttackBonus,
  calculatedSpellSaveDc,
  casterLevel,
  formatModifier,
  spellLevelLabel,
} from './character-sheet.rules';
import { CASTER_TYPES, SRD_SPELLCASTING_CLASSES, findSrdClass } from './srd-options';

const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Spellcasting per class, spell slots (with a calculator for multiclassing) and the spells. */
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
  readonly casterTypes = CASTER_TYPES;
  readonly spellLevels = SPELL_LEVELS.map((level) => ({ level, label: spellLevelLabel(level) }));
  readonly slotLevels = SPELL_LEVELS.slice(1);

  private readonly character = computed(() => this.sheet()().value());
  private readonly spellcasting = computed(() => this.character().spellcasting);

  /** Calculated DC and attack bonus per source, shown as placeholders. */
  readonly sourceValues = computed(() => {
    const character = this.character();
    return this.spellcasting().sources.map((source) => {
      const saveDc = calculatedSpellSaveDc(character, source);
      const attack = calculatedSpellAttackBonus(character, source);
      return {
        saveDc: saveDc === null ? '—' : String(saveDc),
        attack: attack === null ? '—' : formatModifier(attack),
        saveOverridden: source.saveDcOverride !== null,
        attackOverridden: source.attackBonusOverride !== null,
      };
    });
  });

  readonly sourceOptions = computed(() =>
    this.spellcasting().sources.map((source, index) => ({
      id: source.id,
      name: source.name.trim() || `Source ${index + 1}`,
    })),
  );

  /** Casting classes from the Basics tab that have no spellcasting entry yet. */
  readonly missingCasterClasses = computed(() => {
    const names = new Set(
      this.spellcasting().sources.map((source) => source.name.trim().toLowerCase()),
    );
    return this.character()
      .classes.filter((entry) => entry.casterType !== 'none' && entry.name.trim())
      .map((entry) => entry.name.trim())
      .filter((name) => !names.has(name.toLowerCase()));
  });

  readonly casterLevel = computed(() => casterLevel(this.character().classes));

  readonly showPactSlots = computed(
    () =>
      this.character().classes.some((entry) => entry.casterType === 'pact') ||
      (this.spellcasting().pactSlots.count ?? 0) > 0,
  );

  /** Cantrips, and every level that has slots or spells, with the indexes of its spells. */
  readonly groups = computed(() => {
    const { slots, pactSlots, spells } = this.spellcasting();
    const pactLevel = (pactSlots.count ?? 0) > 0 ? (pactSlots.slotLevel ?? 0) : 0;
    return SPELL_LEVELS.map((level) => ({
      level,
      label: spellLevelLabel(level),
      spellIndexes: spells.flatMap((spell, index) => (spell.spellLevel === level ? [index] : [])),
      hasSlots: level > 0 && ((slots[level - 1].max ?? 0) > 0 || level <= pactLevel),
    })).filter((group) => group.level === 0 || group.hasSlots || group.spellIndexes.length > 0);
  });

  /** Ticking "casts spells" for the first time sets up the casting classes from Basics. */
  onEnabledChange(event: Event): void {
    if ((event.target as HTMLInputElement).checked && this.spellcasting().sources.length === 0) {
      this.addSourcesFromClasses();
    }
  }

  addSourcesFromClasses(): void {
    const missing = this.missingCasterClasses();
    const added = missing.map((name) =>
      newSpellcastingSource(name, findSrdClass(name)?.spellcastingAbility ?? ''),
    );
    this.sheet()
      .spellcasting.sources()
      .value.update((sources) => {
        const next = [...sources, ...added];
        return next.length > 0 ? next : [newSpellcastingSource()];
      });
  }

  addSource(): void {
    this.sheet()
      .spellcasting.sources()
      .value.update((sources) => [...sources, newSpellcastingSource()]);
  }

  removeSource(index: number): void {
    this.sheet()
      .spellcasting()
      .value.update((spellcasting) => {
        const removedId = spellcasting.sources[index].id;
        return {
          ...spellcasting,
          sources: spellcasting.sources.filter((_, i) => i !== index),
          spells: spellcasting.spells.map((spell) =>
            spell.sourceId === removedId ? { ...spell, sourceId: '' } : spell,
          ),
        };
      });
  }

  /** Naming an SRD class fills in its spellcasting ability, unless one is already chosen. */
  onSourceNameChange(index: number): void {
    const source = this.sheet().spellcasting.sources[index];
    const ability = findSrdClass(source.name().value())?.spellcastingAbility;
    if (ability && !source.ability().value()) {
      source.ability().value.set(ability);
    }
  }

  /** Fills in the slots the classes give; slots already used are kept. */
  calculateSlots(): void {
    const calculated = calculateSpellSlots(this.character().classes);
    this.sheet()
      .spellcasting()
      .value.update((spellcasting) => ({
        ...spellcasting,
        slots: spellcasting.slots.map((slots, index) => ({
          ...slots,
          max: calculated.slots[index] || null,
        })),
        pactSlots: {
          ...spellcasting.pactSlots,
          count: calculated.pact.count || null,
          slotLevel: calculated.pact.slotLevel || null,
        },
      }));
  }

  addSpell(level: number): void {
    const sourceId = this.spellcasting().sources[0]?.id ?? '';
    this.sheet()
      .spellcasting.spells()
      .value.update((spells) => [...spells, newSpell(level, sourceId)]);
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

  // Bound by hand: the options change with the sources, which [formField] doesn't follow.
  setSpellSource(index: number, event: Event): void {
    const sourceId = (event.target as HTMLSelectElement).value;
    this.sheet().spellcasting.spells[index].sourceId().value.set(sourceId);
  }
}
