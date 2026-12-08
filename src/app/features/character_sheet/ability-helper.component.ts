import { Component, computed, input } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';
import { Ability, AbilityHelper, AbilityMethod, Character } from '../../core/models/character';
import {
  ABILITIES,
  POINT_BUY_BUDGET,
  POINT_BUY_MAX,
  POINT_BUY_MIN,
  STANDARD_ARRAY,
  helperTotal,
  pointBuyCost,
  pointsSpent,
} from './character-sheet.rules';
import { findSpeciesBonuses } from './srd-options';

type BonusPart = 'speciesBonus' | 'increases';

const ALL_ABILITIES = ABILITIES.map((ability) => ability.id);

/**
 * Builds the ability scores from point buy, the standard array or rolled numbers, plus species
 * bonuses and increases. Bound by hand rather than with [formField], because every change also
 * writes the changed ability's total into the sheet in the same update.
 */
@Component({
  selector: 'app-ability-helper',
  templateUrl: './ability-helper.component.html',
  styleUrl: './ability-helper.component.scss',
})
export class AbilityHelperComponent {
  readonly sheet = input.required<FieldTree<Character>>();

  readonly methods: { id: AbilityMethod; label: string }[] = [
    { id: 'pointBuy', label: 'Point buy' },
    { id: 'standardArray', label: 'Standard array' },
    { id: 'manual', label: 'Rolled or other' },
  ];
  readonly standardArray = STANDARD_ARRAY;
  readonly budget = POINT_BUY_BUDGET;

  private readonly character = computed(() => this.sheet()().value());
  private readonly helper = computed(() => this.character().abilityHelper);

  readonly method = computed(() => this.helper().method);
  readonly remainingPoints = computed(() => POINT_BUY_BUDGET - pointsSpent(this.helper().base));
  readonly species = computed(() => this.character().species.trim());
  readonly speciesKnown = computed(() => findSpeciesBonuses(this.species()) !== undefined);

  readonly rows = computed(() => {
    const helper = this.helper();
    const scores = this.character().abilityScores;
    const remaining = this.remainingPoints();
    const usedValues = ALL_ABILITIES.map((id) => helper.base[id]);
    return ABILITIES.map((ability) => {
      const base = helper.base[ability.id];
      const cost = pointBuyCost(base);
      const nextCost = base === null ? null : pointBuyCost(base + 1);
      const total = helperTotal(helper, ability.id);
      return {
        ...ability,
        base,
        speciesBonus: helper.speciesBonus[ability.id],
        increases: helper.increases[ability.id],
        total,
        sheetScore: scores[ability.id],
        differs: total !== null && total !== scores[ability.id],
        canLower: base !== null && base > POINT_BUY_MIN && cost !== null,
        canRaise:
          base !== null &&
          base < POINT_BUY_MAX &&
          cost !== null &&
          nextCost !== null &&
          nextCost - cost <= remaining,
        // Each standard-array value once: values another ability took are greyed out.
        takenValues: STANDARD_ARRAY.filter((value) => value !== base && usedValues.includes(value)),
      };
    });
  });

  setMethod(method: AbilityMethod): void {
    this.update((helper) => {
      const base =
        method === 'pointBuy'
          ? byAbility(() => POINT_BUY_MIN)
          : method === 'standardArray'
            ? byAbility(() => null)
            : helper.base;
      return { ...helper, method, base };
    }, ALL_ABILITIES);
  }

  step(ability: Ability, delta: number): void {
    this.update(
      (helper) => ({
        ...helper,
        base: { ...helper.base, [ability]: (helper.base[ability] ?? POINT_BUY_MIN) + delta },
      }),
      [ability],
    );
  }

  setBase(ability: Ability, event: Event): void {
    const value = readNumber(event);
    this.update((helper) => ({ ...helper, base: { ...helper.base, [ability]: value } }), [ability]);
  }

  setBonus(part: BonusPart, ability: Ability, event: Event): void {
    const value = readNumber(event);
    this.update(
      (helper) => ({ ...helper, [part]: { ...helper[part], [ability]: value } }),
      [ability],
    );
  }

  fillSpeciesBonuses(): void {
    const bonuses = findSpeciesBonuses(this.species()) ?? {};
    this.update(
      (helper) => ({ ...helper, speciesBonus: byAbility((ability) => bonuses[ability] ?? null) }),
      ALL_ABILITIES,
    );
  }

  applyAll(): void {
    this.update((helper) => helper, ALL_ABILITIES);
  }

  /** Changes the helper and copies the new totals of `abilities` into the sheet's scores. */
  private update(change: (helper: AbilityHelper) => AbilityHelper, abilities: Ability[]): void {
    this.sheet()().value.update((character) => {
      const abilityHelper = change(character.abilityHelper);
      const abilityScores = { ...character.abilityScores };
      for (const ability of abilities) {
        const total = helperTotal(abilityHelper, ability);
        if (total !== null) {
          abilityScores[ability] = total;
        }
      }
      return { ...character, abilityHelper, abilityScores };
    });
  }
}

function byAbility<T>(create: (ability: Ability) => T): Record<Ability, T> {
  return Object.fromEntries(ALL_ABILITIES.map((ability) => [ability, create(ability)])) as Record<
    Ability,
    T
  >;
}

function readNumber(event: Event): number | null {
  const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
  const number = Number(value);
  return value.trim() === '' || !Number.isFinite(number) ? null : number;
}
