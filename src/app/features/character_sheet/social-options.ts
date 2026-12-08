import { Attitude, ConnectionStatus } from '../../core/models/character';

export const ATTITUDES: readonly { id: Attitude; label: string }[] = [
  { id: 'hostile', label: 'Hostile' },
  { id: 'wary', label: 'Wary' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'friendly', label: 'Friendly' },
  { id: 'devoted', label: 'Devoted' },
];

export const CONNECTION_STATUSES: readonly { id: ConnectionStatus; label: string }[] = [
  { id: 'alive', label: 'Alive' },
  { id: 'missing', label: 'Missing' },
  { id: 'dead', label: 'Dead' },
  { id: 'unknown', label: 'Unknown' },
];

export const CONNECTION_KINDS: readonly string[] = [
  'Family',
  'Mentor',
  'Friend',
  'Ally',
  'Rival',
  'Enemy',
  'Patron',
  'Contact',
  'Love',
  'Creditor',
];
