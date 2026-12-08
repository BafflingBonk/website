import { Project } from '../models/project';

export const PROJECTS: Project[] = [
  {
    id: 'mutant-odyssey',
    title: 'Mutant Odyssey',
    summary:
      'A pixel-art roguelike creature collector. Between runs players return to a hub in the style of classic console RPGs.',
    status: 'in-development',
    tags: ['Godot 4', 'C#', 'Pixel art', 'Roguelike'],
    links: [
      { label: 'Follow me!', url: 'https://www.reddit.com/user/BafflingBonk' },
      { label: 'Colour palette', url: '/mutant-odyssey/palette' },
    ],
  },
  {
    id: 'block-game',
    title: 'Block Game',
    summary:
      'A falling-block puzzle game that runs in the browser, with a piece preview, a landing ghost, levels that speed up and a saved best score.',
    status: 'released',
    tags: ['TypeScript', 'Angular'],
    links: [{ label: 'Play it', url: '/block-game' }],
  },
  {
    id: 'character-sheet',
    title: 'Character Sheet',
    summary:
      'A fillable character sheet for fifth-edition fantasy roleplaying. It works out the numbers, has a real page for connections and backstory, and downloads as a PDF that opens here again for editing.',
    status: 'released',
    tags: ['Angular', 'Signal forms', 'pdf-lib'],
    links: [{ label: 'Open the sheet', url: '/character-sheet' }],
  },
  {
    id: 'website',
    title: 'This website',
    summary:'Playground and portfolio, built with Angular and SCSS as a lazy-loaded single-page application.',
    status: 'in-development',
    tags: ['Angular', 'TypeScript', 'SCSS', 'GitHub Actions'],
    links: [],
  },
];
