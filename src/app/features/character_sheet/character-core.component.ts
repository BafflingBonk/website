import { Component, computed, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Character, SkillId, SkillProficiency } from '../../core/models/character';
import { AbilityHelperComponent } from './ability-helper.component';
import { newCharacterClass } from './character-draft';
import {
  ABILITIES,
  PASSIVE_SKILLS,
  SKILLS,
  abilityModifier,
  calculatedInitiative,
  calculatedSavingThrow,
  calculatedSkill,
  formatModifier,
  averageHitPoints,
  hitDiceByDie,
  passiveScore,
  proficiencyBonus,
  proficiencyBonusForLevel,
  totalLevel,
  unmetPrerequisites,
} from './character-sheet.rules';
import {
  ALIGNMENTS,
  HIT_DICE,
  SRD_BACKGROUNDS,
  SRD_CLASSES,
  SRD_SPECIES,
  findSrdClass,
} from './srd-options';

const NEXT_PROFICIENCY: Record<SkillProficiency, SkillProficiency> = {
  none: 'proficient',
  proficient: 'expertise',
  expertise: 'none',
};

const PROFICIENCY_LABELS: Record<SkillProficiency, string> = {
  none: 'not proficient',
  proficient: 'proficient',
  expertise: 'expertise',
};

/** Identity, abilities, saves, skills and combat: the first page of the sheet. */
@Component({
  selector: 'app-character-core',
  imports: [AbilityHelperComponent, FormField],
  templateUrl: './character-core.component.html',
  styleUrl: './character-core.component.scss',
})
export class CharacterCoreComponent {
  readonly sheet = input.required<FieldTree<Character>>();

  readonly speciesOptions = SRD_SPECIES;
  readonly backgroundOptions = SRD_BACKGROUNDS;
  readonly alignmentOptions = ALIGNMENTS;
  readonly classOptions = SRD_CLASSES;
  readonly hitDice = HIT_DICE;
  readonly deathSaveSlots = [0, 1, 2];

  private readonly character = computed(() => this.sheet()().value());

  readonly level = computed(() => totalLevel(this.character().classes));
  readonly proficiencyBonus = computed(() => formatModifier(proficiencyBonus(this.character())));
  readonly levelProficiencyBonus = computed(() =>
    formatModifier(proficiencyBonusForLevel(this.level())),
  );

  readonly abilities = computed(() => {
    const character = this.character();
    return ABILITIES.map((ability) => ({
      ...ability,
      modifier: formatModifier(abilityModifier(character.abilityScores[ability.id])),
      save: formatModifier(calculatedSavingThrow(character, ability.id)),
      saveOverridden: character.savingThrows[ability.id].override !== null,
    }));
  });

  readonly skills = computed(() => {
    const character = this.character();
    return SKILLS.map((skill) => {
      const proficiency = character.skills[skill.id].proficiency;
      return {
        ...skill,
        short: ABILITIES.find((ability) => ability.id === skill.ability)!.short,
        proficiency,
        proficiencyLabel: PROFICIENCY_LABELS[proficiency],
        calculated: formatModifier(calculatedSkill(character, skill)),
        overridden: character.skills[skill.id].override !== null,
      };
    });
  });

  readonly passives = computed(() => {
    const character = this.character();
    return PASSIVE_SKILLS.map((id) => ({
      id,
      label: SKILLS.find((skill) => skill.id === id)!.label,
      value: passiveScore(character, id),
    }));
  });

  readonly initiative = computed(() => formatModifier(calculatedInitiative(this.character())));
  readonly hitDicePools = computed(() => hitDiceByDie(this.character().classes));
  readonly averageHitPoints = computed(() => averageHitPoints(this.character()));
  readonly prerequisites = computed(() => unmetPrerequisites(this.character()));

  useAverageHitPoints(value: number): void {
    this.sheet().combat.hitPointsMax().value.set(value);
  }

  cycleProficiency(id: SkillId): void {
    this.sheet()
      .skills[id].proficiency()
      .value.update((current) => NEXT_PROFICIENCY[current]);
  }

  addClass(): void {
    this.sheet()
      .classes()
      .value.update((classes) => [...classes, newCharacterClass()]);
  }

  removeClass(index: number): void {
    this.sheet()
      .classes()
      .value.update((classes) => classes.filter((_, i) => i !== index));
  }

  // Bound by hand: a <select> bound with [formField] would store the option's text, not a number.
  setHitDie(index: number, event: Event): void {
    const sides = Number((event.target as HTMLSelectElement).value);
    this.sheet().classes[index].hitDie().value.set(sides);
  }

  /** Picking an SRD class fills in its Hit Die and caster type, which the player can still change. */
  onClassNameChange(index: number): void {
    const entry = this.sheet().classes[index];
    const srdClass = findSrdClass(entry.name().value());
    if (srdClass) {
      entry.hitDie().value.set(srdClass.hitDie);
      entry.casterType().value.set(srdClass.casterType);
    }
  }
}
