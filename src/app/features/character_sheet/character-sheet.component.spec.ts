import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CharacterSheetComponent } from './character-sheet.component';

describe('CharacterSheetComponent', () => {
  let fixture: ComponentFixture<CharacterSheetComponent>;
  let element: HTMLElement;

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(CharacterSheetComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function modifier(ability: string): string {
    const box = element.querySelector(`#cs-score-${ability}`)!.closest('.ability')!;
    return box
      .querySelector('.ability__modifier')!
      .textContent!.replace(/.*modifier/, '')
      .trim();
  }

  // Loading pdf-lib and building a PDF can take a few seconds on a busy machine.
  const PDF_WAIT = { timeout: 5000 };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CharacterSheetComponent],
    }).compileComponents();
    await create();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('updates the modifier when an ability score is typed', async () => {
    type(element.querySelector<HTMLInputElement>('#cs-score-dex')!, '17');
    await fixture.whenStable();

    expect(modifier('dex')).toBe('+3');
    expect(element.querySelector<HTMLInputElement>('[aria-label="Stealth"]')!.placeholder).toBe(
      '+3',
    );
  });

  it('cycles a skill through proficient and expertise', async () => {
    const toggle = element.querySelector<HTMLButtonElement>('.prof-toggle[aria-label^="Stealth"]')!;
    const stealth = element.querySelector<HTMLInputElement>('[aria-label="Stealth"]')!;

    toggle.click();
    await fixture.whenStable();
    expect(stealth.placeholder).toBe('+2');

    toggle.click();
    await fixture.whenStable();
    expect(stealth.placeholder).toBe('+4');
    expect(toggle.dataset['proficiency']).toBe('expertise');
  });

  it('keeps the draft when the page is opened again', async () => {
    type(element.querySelector<HTMLInputElement>('#cs-score-str')!, '8');
    await fixture.whenStable();
    fixture.destroy();

    await create();

    expect(element.querySelector<HTMLInputElement>('#cs-score-str')!.value).toBe('8');
    expect(modifier('str')).toBe('-1');
  });

  it('clears the sheet only after confirming', async () => {
    const name = () => element.querySelector<HTMLInputElement>('.identity__name input')!;
    type(name(), 'Wren');
    await fixture.whenStable();
    const newSheet = [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === 'New sheet',
    )!;

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    newSheet.click();
    await fixture.whenStable();
    expect(name().value).toBe('Wren');

    newSheet.click();
    await fixture.whenStable();
    expect(name().value).toBe('');
  });

  function openTab(label: string): Promise<void> {
    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      .find((tab) => tab.textContent?.trim() === label)!
      .click();
    return fixture.whenStable();
  }

  function clickButton(label: string): Promise<void> {
    [...element.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === label)!
      .click();
    return fixture.whenStable();
  }

  it('switches sections with the tabs and the arrow keys', async () => {
    await openTab('Features & gear');
    expect(element.querySelector('#attacks-heading')).not.toBeNull();
    expect(element.querySelector('#abilities-heading')).toBeNull();

    const gearTab = element.querySelector<HTMLButtonElement>('#cs-tab-gear')!;
    gearTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();

    const spellsTab = element.querySelector<HTMLButtonElement>('#cs-tab-spells')!;
    expect(spellsTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(spellsTab);
  });

  it('counts attuned magic items against the limit', async () => {
    await openTab('Features & gear');
    for (let i = 0; i < 4; i++) {
      await clickButton('Add magic item');
    }
    const boxes = element.querySelectorAll<HTMLInputElement>('.gear__magic input[type="checkbox"]');
    boxes.forEach((box) => box.click());
    await fixture.whenStable();

    const summary = element.querySelector('.gear__magic .weight')!;
    expect(summary.textContent).toContain('Attuned to 4 of 3');
    expect(summary.classList).toContain('weight--over');
  });

  it('shows spell levels once they have slots', async () => {
    await openTab('Spells');
    expect(element.querySelector('.slots')).toBeNull();

    element.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    await fixture.whenStable();
    const headings = () =>
      [...element.querySelectorAll('.spell-group .sheet-heading')].map((h) =>
        h.textContent?.trim(),
      );
    expect(headings()).toEqual(['Cantrips']);

    type(element.querySelector<HTMLInputElement>('[aria-label="Level 2 slots"]')!, '2');
    await fixture.whenStable();
    expect(headings()).toEqual(['Cantrips', '2nd level']);

    await clickButton('Add spell');
    expect(element.querySelectorAll('.spell-group .entry-card').length).toBe(1);
  });

  function chooseFile(file: File): void {
    const input = element.querySelector<HTMLInputElement>('.file-button input')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
  }

  it('downloads the sheet as a PDF named after the character', async () => {
    type(element.querySelector<HTMLInputElement>('.identity__name input')!, 'Wren');
    await fixture.whenStable();
    let saved: Blob | undefined;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      saved = blob;
      return 'blob:sheet';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await clickButton('Download PDF');

    await vi.waitFor(() => expect(click).toHaveBeenCalled(), PDF_WAIT);
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('wren-sheet.pdf');
    expect(saved?.type).toBe('application/pdf');
  });

  it('opens a downloaded PDF and refuses other files', async () => {
    const { createCharacterPdf } = await import('./character-sheet.pdf');
    const { newCharacter } = await import('./character-draft');
    const original = newCharacter();
    original.name = 'Mira';
    original.abilityScores.cha = 18;
    const pdf = await createCharacterPdf(original, 'a4');

    chooseFile(new File(['hello'], 'notes.pdf', { type: 'application/pdf' }));
    await vi.waitFor(
      () => expect(element.querySelector('.status--error')).not.toBeNull(),
      PDF_WAIT,
    );
    expect(element.querySelector('.status')!.textContent).toContain('"notes.pdf" has no sheet');

    chooseFile(new File([pdf as Uint8Array<ArrayBuffer>], 'mira-sheet.pdf'));
    await vi.waitFor(
      () =>
        expect(element.querySelector<HTMLInputElement>('.identity__name input')!.value).toBe(
          'Mira',
        ),
      PDF_WAIT,
    );
    expect(modifier('cha')).toBe('+4');
    expect(element.querySelector('.status')!.textContent).toContain('Opened Mira.');
  });

  it('asks before an opened PDF replaces a sheet in progress', async () => {
    const { createCharacterPdf } = await import('./character-sheet.pdf');
    const { newCharacter } = await import('./character-draft');
    const pdf = await createCharacterPdf({ ...newCharacter(), name: 'Mira' }, 'a4');
    type(element.querySelector<HTMLInputElement>('.identity__name input')!, 'Wren');
    await fixture.whenStable();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    chooseFile(new File([pdf as Uint8Array<ArrayBuffer>], 'mira-sheet.pdf'));

    await vi.waitFor(
      () => expect(confirm).toHaveBeenCalledWith('Replace the current sheet with Mira?'),
      PDF_WAIT,
    );
    expect(element.querySelector<HTMLInputElement>('.identity__name input')!.value).toBe('Wren');
  });

  it('helps with multiclassing on the Basics tab', async () => {
    const classInput = (index: number) =>
      element.querySelectorAll<HTMLInputElement>('.class-row')[index].querySelector('input')!;
    const level = (index: number) =>
      element.querySelectorAll<HTMLElement>('.class-row')[index].querySelectorAll('input')[2];
    type(classInput(0), 'Fighter');
    classInput(0).dispatchEvent(new Event('change'));
    await clickButton('Add class');
    type(classInput(1), 'Wizard');
    classInput(1).dispatchEvent(new Event('change'));
    type(level(1), '2');
    await fixture.whenStable();

    expect(element.querySelector('.prerequisites')!.textContent).toContain(
      'Wizard: Intelligence 13',
    );
    const spent = [...element.querySelectorAll('.combat .stat span')].map((span) =>
      span.textContent?.trim(),
    );
    expect(spent).toContain('1d10 · spent');
    expect(spent).toContain('2d6 · spent');

    await clickButton('Use average maximum: 18');
    expect(
      element.querySelector<HTMLInputElement>('.combat .stat-row:nth-of-type(2) input')!.value,
    ).toBe('18');
  });

  it('fills in the Hit Die of an SRD class and adds a second class', async () => {
    const className = element.querySelector<HTMLInputElement>('.class-row input')!;
    type(className, 'Barbarian');
    className.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.querySelector<HTMLSelectElement>('.class-row select')!.value).toBe('12');

    element.querySelector<HTMLButtonElement>('.button--small')!.click();
    await fixture.whenStable();
    expect(element.querySelectorAll('.class-row').length).toBe(2);
  });
});
