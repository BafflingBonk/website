import { Component, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Attitude, Character } from '../../core/models/character';
import { newConnection, newFaction, newPartyBond } from './character-draft';
import { ATTITUDES, CONNECTION_KINDS, CONNECTION_STATUSES } from './social-options';

type ListName = 'connections' | 'partyBonds' | 'factions';

const NEW_ENTRY = { connections: newConnection, partyBonds: newPartyBond, factions: newFaction };

/** The people and groups in the character's life: NPCs, fellow characters and factions. */
@Component({
  selector: 'app-character-connections',
  imports: [FormField],
  templateUrl: './character-connections.component.html',
  styleUrl: './character-connections.component.scss',
})
export class CharacterConnectionsComponent {
  readonly sheet = input.required<FieldTree<Character>>();

  readonly attitudes = ATTITUDES;
  readonly statuses = CONNECTION_STATUSES;
  readonly kinds = CONNECTION_KINDS;

  add(list: ListName): void {
    this.sheet()
      .social()
      .value.update((social) => ({ ...social, [list]: [...social[list], NEW_ENTRY[list]()] }));
  }

  remove(list: ListName, index: number): void {
    this.sheet()
      .social()
      .value.update((social) => {
        const removed = social[list][index];
        const removedId = 'id' in removed ? removed.id : null;
        return {
          ...social,
          [list]: social[list].filter((_, i) => i !== index),
          // Nobody who is gone can still know a secret.
          secrets: social.secrets.map((secret) => ({
            ...secret,
            knownBy: secret.knownBy.filter((id) => id !== removedId),
          })),
        };
      });
  }

  // Bound by hand: radio buttons of a list entry need a unique name and a fixed value each.
  setAttitude(index: number, attitude: Attitude): void {
    this.sheet().social.connections[index].attitude().value.set(attitude);
  }
}
