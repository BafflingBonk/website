import { Component, ElementRef, effect, signal, viewChildren } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { Character } from '../../core/models/character';
import { CharacterCoreComponent } from './character-core.component';
import { loadDraft, newCharacter, saveDraft } from './character-draft';
import { CharacterGearComponent } from './character-gear.component';
import { CharacterSocialComponent } from './character-social.component';
import type { PaperSize } from './character-sheet.pdf';
import { CharacterSpellsComponent } from './character-spells.component';

const TABS = [
  { id: 'basics', label: 'Basics' },
  { id: 'gear', label: 'Features & gear' },
  { id: 'spells', label: 'Spells' },
  { id: 'social', label: 'Social' },
  { id: 'notes', label: 'Notes' },
] as const;

type SheetTab = (typeof TABS)[number]['id'];

/** Light for printing, dark for reading on a screen. */
type PdfStyle = 'print' | 'screen';

interface StatusMessage {
  text: string;
  error: boolean;
}

@Component({
  selector: 'app-character-sheet',
  imports: [
    CharacterCoreComponent,
    CharacterGearComponent,
    CharacterSpellsComponent,
    CharacterSocialComponent,
    FormField,
  ],
  templateUrl: './character-sheet.component.html',
  styleUrl: './character-sheet.component.scss',
})
export class CharacterSheetComponent {
  readonly character = signal<Character>(loadDraft());
  readonly sheet = form(this.character);

  readonly paper = signal<PaperSize>('a4');
  readonly pdfStyle = signal<PdfStyle>('print');
  readonly busy = signal(false);
  readonly message = signal<StatusMessage | null>(null);

  readonly tabs = TABS;
  readonly activeTab = signal<SheetTab>('basics');
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  constructor() {
    // The draft protects against a reload or a closed tab; it never leaves the browser.
    effect(() => saveDraft(this.character()));
  }

  newSheet(): void {
    if (confirm('Start a new, empty sheet? The current one will be lost.')) {
      this.character.set(newCharacter());
      this.activeTab.set('basics');
    }
  }

  // The PDF code and pdf-lib load on first use, so the sheet itself stays small.
  async downloadPdf(): Promise<void> {
    this.busy.set(true);
    this.message.set(null);
    try {
      const { createCharacterPdf, pdfFileName } = await import('./character-sheet.pdf');
      const bytes = await createCharacterPdf(this.character(), this.paper(), this.pdfStyle());
      saveFile(bytes, pdfFileName(this.character()));
    } catch {
      this.message.set({ text: 'The PDF could not be created. Please try again.', error: true });
    } finally {
      this.busy.set(false);
    }
  }

  async openPdf(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Cleared so that choosing the same file again still fires a change.
    input.value = '';
    if (!file) {
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    try {
      const { readCharacterFromPdf } = await import('./character-sheet.pdf');
      const character = await readCharacterFromPdf(await file.arrayBuffer());
      if (!character) {
        this.message.set({
          text: `"${file.name}" has no sheet in it. Only PDFs downloaded from this page can be opened.`,
          error: true,
        });
        return;
      }
      const name = character.name.trim() || 'this character';
      if (!isBlank(this.character()) && !confirm(`Replace the current sheet with ${name}?`)) {
        return;
      }
      this.character.set(character);
      this.activeTab.set('basics');
      this.message.set({ text: `Opened ${name}.`, error: false });
    } catch {
      this.message.set({ text: 'That file could not be read.', error: true });
    } finally {
      this.busy.set(false);
    }
  }

  setPaper(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.paper.set(value === 'a5' || value === 'letter' ? value : 'a4');
  }

  setPdfStyle(event: Event): void {
    this.pdfStyle.set((event.target as HTMLSelectElement).value === 'screen' ? 'screen' : 'print');
  }

  /** Arrow keys, Home and End move between tabs, as screen reader users expect from a tab list. */
  onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = TABS.length - 1;
    const target =
      event.key === 'ArrowRight'
        ? (index + 1) % TABS.length
        : event.key === 'ArrowLeft'
          ? (index + last) % TABS.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (target === null) {
      return;
    }
    event.preventDefault();
    this.activeTab.set(TABS[target].id);
    this.tabButtons()[target]?.nativeElement.focus();
  }
}

function isBlank(character: Character): boolean {
  return JSON.stringify(character) === JSON.stringify(newCharacter());
}

function saveFile(bytes: Uint8Array, fileName: string): void {
  const file = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoked a moment later: some browsers cancel a download whose URL is revoked at once.
  setTimeout(() => URL.revokeObjectURL(url));
}
