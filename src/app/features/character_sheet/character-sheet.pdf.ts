import {
  Color,
  PDFDocument,
  PDFFont,
  PDFName,
  PDFPage,
  PDFRawStream,
  PDFStream,
  PageSizes,
  StandardFonts,
  decodePDFRawStream,
  rgb,
} from 'pdf-lib';
import { Character, SkillProficiency } from '../../core/models/character';
import { normalizeCharacter } from './character-draft';
import {
  ABILITIES,
  ATTUNEMENT_LIMIT,
  PASSIVE_SKILLS,
  SKILLS,
  abilityModifier,
  carriedWeight,
  carryingCapacity,
  formatModifier,
  hitDiceByDie,
  hitDiceSummary,
  initiative,
  passiveScore,
  proficiencyBonus,
  savingThrow,
  skillModifier,
  spellAttackBonus,
  spellLevelLabel,
  spellSaveDc,
  totalLevel,
} from './character-sheet.rules';
import { ATTITUDES, CONNECTION_STATUSES } from './social-options';

// Builds the downloadable PDF and reads the character back out of it. The page layout is
// drawn here by hand (pdf-lib has no layout engine); the character's JSON rides along in a
// custom entry of the PDF catalog, invisible in PDF readers.

export type PaperSize = 'a4' | 'a5' | 'letter';

const PAGE_SIZES: Record<PaperSize, [number, number]> = {
  a4: PageSizes.A4,
  a5: PageSizes.A5,
  letter: PageSizes.Letter,
};

/** Catalog entry holding the character as compressed JSON. */
const DATA_KEY = 'CharacterSheetData';

const ATTRIBUTION =
  'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by ' +
  'Wizards of the Coast LLC and available at ' +
  'https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed ' +
  'under the Creative Commons Attribution 4.0 International License available at ' +
  'https://creativecommons.org/licenses/by/4.0/legalcode.';

const MARGIN = 40;
// A5 is two thirds as wide as A4; a slimmer margin keeps the columns from getting cramped.
const MARGIN_A5 = 28;
/** Below this, a stat box's label no longer fits and `statRow` wraps onto a second row. */
const MIN_STAT_WIDTH = 60;
const FOOTER_SPACE = 18;
const BODY_SIZE = 9.5;
const LINE = 1.3;

export type PdfStyle = 'print' | 'screen';

interface PdfPalette {
  /** Page colour; none for print, so the paper stays white. */
  background?: Color;
  /** Fill of boxes; none for print. */
  surface?: Color;
  ink: Color;
  muted: Color;
  rule: Color;
  accent: Color;
}

const PALETTES: Record<PdfStyle, PdfPalette> = {
  // The site's violet, dark enough to print well in black and white.
  print: {
    ink: rgb(0.1, 0.1, 0.12),
    muted: rgb(0.42, 0.42, 0.46),
    rule: rgb(0.78, 0.78, 0.8),
    accent: rgb(0.33, 0.17, 0.62),
  },
  // Close to the site's dark theme, a little lighter so long reading stays comfortable.
  screen: {
    background: rgb(0.086, 0.075, 0.114),
    surface: rgb(0.125, 0.11, 0.165),
    ink: rgb(0.91, 0.89, 0.95),
    muted: rgb(0.62, 0.59, 0.7),
    rule: rgb(0.27, 0.24, 0.34),
    accent: rgb(0.72, 0.6, 1),
  },
};

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

interface TextOptions {
  font?: PDFFont;
  size?: number;
  color?: Color;
  x?: number;
  width?: number;
}

/** A cursor that flows text down the pages and starts a new page when one is full. */
class PdfWriter {
  readonly pages: PDFPage[] = [];
  page!: PDFPage;
  /** Top of the free space on the current page, in PDF units from the bottom. */
  y = 0;
  private readonly charsets = new Map<PDFFont, Set<number>>();

  constructor(
    private readonly doc: PDFDocument,
    readonly fonts: Fonts,
    private readonly size: [number, number],
    readonly colors: PdfPalette,
    readonly margin: number = MARGIN,
  ) {
    this.newPage();
  }

  get left(): number {
    return this.margin;
  }

  get width(): number {
    return this.size[0] - this.margin * 2;
  }

  private get atTop(): boolean {
    return this.y >= this.size[1] - this.margin;
  }

  newPage(): void {
    this.page = this.doc.addPage(this.size);
    this.pages.push(this.page);
    if (this.colors.background) {
      this.page.drawRectangle({
        x: 0,
        y: 0,
        width: this.size[0],
        height: this.size[1],
        color: this.colors.background,
      });
    }
    this.y = this.size[1] - this.margin;
  }

  /** Starts a new page unless `height` still fits on this one. */
  ensure(height: number): void {
    if (this.y - height < this.margin + FOOTER_SPACE) {
      this.newPage();
    }
  }

  space(height: number): void {
    if (!this.atTop) {
      this.y -= height;
    }
  }

  /**
   * The built-in PDF fonts only know Western European characters. Others fall back to their
   * base letter (é → e) or a question mark, instead of making the export fail.
   */
  clean(text: string, font: PDFFont): string {
    let charset = this.charsets.get(font);
    if (!charset) {
      charset = new Set(font.getCharacterSet());
      this.charsets.set(font, charset);
    }
    const known = charset;
    return [...text.normalize('NFC').replace(/\r/g, '').replace(/\t/g, ' ')]
      .map((char) => {
        if (char === '\n' || known.has(char.codePointAt(0)!)) {
          return char;
        }
        const base = char.normalize('NFD')[0];
        return known.has(base.codePointAt(0)!) ? base : '?';
      })
      .join('');
  }

  measure(text: string, font: PDFFont, size: number): number {
    return font.widthOfTextAtSize(this.clean(text, font), size);
  }

  /** Breaks text into lines of at most `width`; the first line may be shorter. */
  wrap(text: string, font: PDFFont, size: number, width: number, firstWidth = width): string[] {
    const lines: string[] = [];
    const fits = (candidate: string) =>
      font.widthOfTextAtSize(candidate, size) <= (lines.length === 0 ? firstWidth : width);
    for (const paragraph of this.clean(text, font).split('\n')) {
      let line = '';
      for (const word of paragraph.split(' ')) {
        const candidate = line ? `${line} ${word}` : word;
        if (fits(candidate)) {
          line = candidate;
          continue;
        }
        if (line) {
          lines.push(line);
          line = '';
        }
        let rest = word;
        while (rest.length > 1 && !fits(rest)) {
          let cut = rest.length - 1;
          while (cut > 1 && !fits(rest.slice(0, cut))) {
            cut--;
          }
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
      lines.push(line);
    }
    return lines;
  }

  /** Draws one line at a fixed position, without moving the cursor. */
  draw(text: string, x: number, y: number, options: TextOptions = {}): void {
    const font = options.font ?? this.fonts.regular;
    this.page.drawText(this.clean(text, font), {
      x,
      y,
      font,
      size: options.size ?? BODY_SIZE,
      color: options.color ?? this.colors.ink,
    });
  }

  /** Draws one line centred on `centre`. */
  drawCentred(text: string, centre: number, y: number, options: TextOptions = {}): void {
    const font = options.font ?? this.fonts.regular;
    const width = this.measure(text, font, options.size ?? BODY_SIZE);
    this.draw(text, centre - width / 2, y, options);
  }

  paragraph(text: string, options: TextOptions = {}): void {
    const font = options.font ?? this.fonts.regular;
    const size = options.size ?? BODY_SIZE;
    const x = options.x ?? this.left;
    for (const line of this.wrap(text, font, size, options.width ?? this.width - (x - this.left))) {
      this.ensure(size * LINE);
      this.y -= size * LINE;
      this.draw(line, x, this.y + 2, { ...options, font, size });
    }
  }

  /** "Label: value", the label in bold; nothing at all when the value is empty, unless kept. */
  labelled(label: string, value: string, keepEmpty = false): void {
    if (!value.trim() && !keepEmpty) {
      return;
    }
    const x = this.left;
    const prefix = `${label}: `;
    const offset = this.measure(prefix, this.fonts.bold, BODY_SIZE);
    const width = this.width - (x - this.left);
    const lines = this.wrap(value, this.fonts.regular, BODY_SIZE, width, width - offset);
    lines.forEach((line, index) => {
      this.ensure(BODY_SIZE * LINE);
      this.y -= BODY_SIZE * LINE;
      if (index === 0) {
        this.draw(prefix, x, this.y + 2, { font: this.fonts.bold });
      }
      this.draw(line, index === 0 ? x + offset : x, this.y + 2);
    });
  }

  section(title: string): void {
    this.space(16);
    this.ensure(44);
    this.y -= 13;
    this.draw(title.toUpperCase(), this.left, this.y, {
      font: this.fonts.bold,
      size: 10.5,
      color: this.colors.accent,
    });
    this.y -= 5;
    this.rule(this.colors.accent, 1);
    this.y -= 2;
  }

  subsection(title: string): void {
    this.space(6);
    this.ensure(30);
    this.y -= 12;
    this.draw(title, this.left, this.y, {
      font: this.fonts.bold,
      size: 9,
      color: this.colors.muted,
    });
    this.y -= 2;
  }

  /** A bold title with grey details after it, opening one entry of a list. */
  entry(title: string, details: string[] = []): void {
    this.space(5);
    this.ensure(28);
    this.y -= 12;
    const name = title.trim() || 'Untitled';
    this.draw(name, this.left, this.y, { font: this.fonts.bold, size: 10.5 });
    const meta = details.filter((detail) => detail.trim()).join('  ·  ');
    if (meta) {
      const x = this.left + this.measure(name, this.fonts.bold, 10.5) + 8;
      const room = this.left + this.width - x;
      const [line] = this.wrap(meta, this.fonts.regular, 8.5, Math.max(room, 1));
      this.draw(line, x, this.y, { size: 8.5, color: this.colors.muted });
    }
    this.y -= 1;
  }

  table(columns: { label: string; width: number }[], rows: string[][]): void {
    if (rows.length === 0) {
      return;
    }
    const widths = columns.map((column) => column.width * this.width);
    this.ensure(32);
    this.y -= 11;
    let x = this.left;
    columns.forEach((column, index) => {
      this.draw(column.label.toUpperCase(), x, this.y, {
        font: this.fonts.bold,
        size: 7,
        color: this.colors.muted,
      });
      x += widths[index];
    });
    this.y -= 4;
    this.rule();
    for (const row of rows) {
      const cells = row.map((cell, index) =>
        this.wrap(cell, this.fonts.regular, BODY_SIZE, widths[index] - 6),
      );
      const height = Math.max(...cells.map((lines) => lines.length)) * BODY_SIZE * LINE + 4;
      this.ensure(height);
      x = this.left;
      cells.forEach((lines, index) => {
        lines.forEach((line, lineIndex) =>
          this.draw(line, x, this.y - BODY_SIZE * LINE * (lineIndex + 1) + 2),
        );
        x += widths[index];
      });
      this.y -= height;
      this.rule();
    }
  }

  rule(color: Color = this.colors.rule, thickness = 0.5): void {
    this.page.drawLine({
      start: { x: this.left, y: this.y },
      end: { x: this.left + this.width, y: this.y },
      thickness,
      color,
    });
  }

  box(x: number, y: number, width: number, height: number): void {
    this.page.drawRectangle({
      x,
      y,
      width,
      height,
      borderColor: this.colors.rule,
      borderWidth: 0.8,
      color: this.colors.surface,
    });
  }

  /** Small squares to tick at the table, the first `filled` already ticked. */
  tickBoxes(count: number, filled: number, x: number, baseline: number): number {
    const shown = Math.min(Math.max(count, 0), 30);
    for (let i = 0; i < shown; i++) {
      this.page.drawRectangle({
        x: x + i * 10,
        y: baseline - 1,
        width: 7.5,
        height: 7.5,
        borderColor: this.colors.ink,
        borderWidth: 0.7,
        color: i < filled ? this.colors.ink : undefined,
      });
    }
    return shown * 10;
  }

  /** Empty, filled, or filled and ringed: not proficient, proficient, expertise. */
  proficiencyMark(level: SkillProficiency | boolean, x: number, baseline: number): void {
    const proficient = level === true || level === 'proficient' || level === 'expertise';
    const centre = { x: x + 3.5, y: baseline + 3 };
    this.page.drawCircle({
      ...centre,
      size: 3,
      borderColor: this.colors.ink,
      borderWidth: 0.7,
      color: proficient ? this.colors.ink : undefined,
    });
    if (level === 'expertise') {
      this.page.drawCircle({
        ...centre,
        size: 4.8,
        borderColor: this.colors.ink,
        borderWidth: 0.6,
      });
    }
  }
}

export async function createCharacterPdf(
  character: Character,
  paper: PaperSize,
  style: PdfStyle = 'print',
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  const size = PAGE_SIZES[paper];
  const margin = paper === 'a5' ? MARGIN_A5 : MARGIN;
  const writer = new PdfWriter(doc, fonts, size, PALETTES[style], margin);

  drawBasics(writer, character);
  drawGear(writer, character);
  if (character.spellcasting.enabled) {
    writer.newPage();
    drawSpells(writer, character);
  }
  if (hasSocial(character)) {
    writer.newPage();
    drawSocial(writer, character);
  }
  if (character.notes.trim()) {
    writer.section('Notes');
    writer.paragraph(character.notes);
  }
  writer.space(18);
  writer.paragraph(ATTRIBUTION, { size: 7, color: writer.colors.muted });
  drawFooters(writer, character, size);

  const name = character.name.trim() || 'Unnamed character';
  doc.setTitle(`${name} · Character Sheet`);
  doc.setSubject('Character sheet for fifth-edition fantasy roleplaying');
  doc.setCreator('BafflingBonk Character Sheet');
  embedCharacter(doc, character);
  return doc.save();
}

/** Reads the character from a PDF made by `createCharacterPdf`; `null` for any other file. */
export async function readCharacterFromPdf(
  bytes: ArrayBuffer | Uint8Array,
): Promise<Character | null> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const stream = doc.catalog.lookupMaybe(PDFName.of(DATA_KEY), PDFStream);
    if (!(stream instanceof PDFRawStream)) {
      return null;
    }
    const data: unknown = JSON.parse(new TextDecoder().decode(decodePDFRawStream(stream).decode()));
    if (typeof data !== 'object' || data === null || !('schemaVersion' in data)) {
      return null;
    }
    return normalizeCharacter(data);
  } catch {
    // Damaged, encrypted or not a PDF at all: all the same to the player.
    return null;
  }
}

/** "wren-sheet.pdf", or "character-sheet.pdf" without a usable name. */
export function pdfFileName(character: Character): string {
  const slug = character.name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug ? `${slug}-sheet.pdf` : 'character-sheet.pdf';
}

function embedCharacter(doc: PDFDocument, character: Character): void {
  // UTF-8 bytes passed as a byte string: pdf-lib checks `instanceof Uint8Array`, which fails
  // for arrays made in another JavaScript realm (as in test environments).
  let bytes = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(character))) {
    bytes += String.fromCharCode(byte);
  }
  const ref = doc.context.register(doc.context.flateStream(bytes));
  doc.catalog.set(PDFName.of(DATA_KEY), ref);
}

function drawBasics(writer: PdfWriter, character: Character): void {
  const { fonts } = writer;
  const left = writer.left;
  const right = left + writer.width;
  const level = totalLevel(character.classes);

  writer.y -= 20;
  writer.draw(character.name.trim() || 'Unnamed character', left, writer.y, {
    font: fonts.bold,
    size: 20,
  });
  if (character.playerName.trim()) {
    const player = `Player: ${character.playerName.trim()}`;
    writer.draw(player, right - writer.measure(player, fonts.regular, 9), writer.y + 6, {
      size: 9,
      color: writer.colors.muted,
    });
  }
  const classes = character.classes
    .filter((entry) => entry.name.trim() || entry.subclass.trim())
    .map((entry) => {
      const subclass = entry.subclass.trim() ? ` (${entry.subclass.trim()})` : '';
      return `${entry.name.trim() || 'Class'} ${entry.level ?? ''}`.trim() + subclass;
    })
    .join(' / ');
  const identity = [
    classes,
    `Level ${Math.max(level, 1)}`,
    character.species,
    character.background,
    character.alignment,
    character.experience !== null ? `${character.experience} XP` : '',
  ].filter((part) => part.trim());
  writer.paragraph(identity.join('  ·  '), { color: writer.colors.muted });
  writer.y -= 8;

  // Stat strip: the numbers needed every round.
  const combat = character.combat;
  const stats: [string, string][] = [
    ['Armor Class', combat.armorClass?.toString() ?? ''],
    ['Initiative', formatModifier(initiative(character))],
    ['Speed', combat.speed],
    ['Proficiency', formatModifier(proficiencyBonus(character))],
    ['Max HP', combat.hitPointsMax?.toString() ?? ''],
    ['Hit Dice', hitDiceSummary(character.classes)],
    ['Inspiration', character.inspiration ? 'Yes' : ''],
  ];
  statRow(writer, stats, 40);
  writer.y -= 6;

  // Second row: things that change during play, roomy enough to write in by hand.
  const boxTop = writer.y;
  // Seven columns with six gaps, like the stat strip; a wide box spans the gaps it covers.
  const unit = (writer.width - 6 * 6) / 7;
  const boxes: [string, number][] = [
    ['Current HP', 2],
    ['Temporary HP', 1.5],
    ['Hit Dice spent', 1.5],
    ['Death saves', 2],
  ];
  let x = left;
  for (const [label, span] of boxes) {
    const width = unit * span + 6 * (span - 1);
    writer.box(x, boxTop - 40, width, 40);
    writer.draw(label.toUpperCase(), x + 5, boxTop - 10, {
      font: fonts.bold,
      size: 6.5,
      color: writer.colors.muted,
    });
    const value =
      label === 'Current HP'
        ? combat.hitPointsCurrent
        : label === 'Temporary HP'
          ? combat.hitPointsTemporary
          : label === 'Hit Dice spent'
            ? spentHitDice(character)
            : null;
    if (value !== null && value !== '') {
      const text = String(value);
      const size = writer.measure(text, fonts.bold, 15) > width - 8 ? 10 : 15;
      writer.drawCentred(text, x + width / 2, boxTop - 32, { font: fonts.bold, size });
    }
    if (label === 'Death saves') {
      const successes = combat.deathSaveSuccesses.filter(Boolean).length;
      const failures = combat.deathSaveFailures.filter(Boolean).length;
      writer.draw('Successes', x + 5, boxTop - 23, { size: 7.5 });
      writer.tickBoxes(3, successes, x + 50, boxTop - 23);
      writer.draw('Failures', x + 5, boxTop - 34, { size: 7.5 });
      writer.tickBoxes(3, failures, x + 50, boxTop - 34);
    }
    x += width + 6;
  }
  writer.y = boxTop - 40 - 14;

  // Two columns: abilities and saves on the left, skills on the right.
  const top = writer.y;
  const gap = 18;
  const leftWidth = writer.width * 0.44;
  const rightX = left + leftWidth + gap;

  const abilityWidth = (leftWidth - 8) / 2;
  ABILITIES.forEach((ability, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const boxX = left + column * (abilityWidth + 8);
    const boxY = top - (row + 1) * 56 + 4;
    writer.box(boxX, boxY, abilityWidth, 50);
    const centre = boxX + abilityWidth / 2;
    writer.drawCentred(ability.label.toUpperCase(), centre, boxY + 39, {
      font: fonts.bold,
      size: 6.5,
      color: writer.colors.muted,
    });
    const score = character.abilityScores[ability.id];
    writer.drawCentred(formatModifier(abilityModifier(score)), centre, boxY + 18, {
      font: fonts.bold,
      size: 17,
    });
    writer.drawCentred(score === null ? '—' : String(score), centre, boxY + 6, {
      size: 8,
      color: writer.colors.muted,
    });
  });

  let leftY = top - 3 * 56 - 6;
  writer.draw('SAVING THROWS', left, leftY, {
    font: fonts.bold,
    size: 7,
    color: writer.colors.muted,
  });
  leftY -= 4;
  for (const ability of ABILITIES) {
    leftY -= 13;
    writer.proficiencyMark(character.savingThrows[ability.id].proficient, left, leftY);
    writer.draw(formatModifier(savingThrow(character, ability.id)), left + 14, leftY, {
      font: fonts.bold,
    });
    writer.draw(ability.label, left + 40, leftY);
  }

  let rightY = top - 8;
  writer.draw('SKILLS', rightX, rightY, { font: fonts.bold, size: 7, color: writer.colors.muted });
  rightY -= 2;
  for (const skill of SKILLS) {
    rightY -= 12.5;
    writer.proficiencyMark(character.skills[skill.id].proficiency, rightX, rightY);
    writer.draw(formatModifier(skillModifier(character, skill)), rightX + 14, rightY, {
      font: fonts.bold,
    });
    writer.draw(skill.label, rightX + 40, rightY);
    const ability = ABILITIES.find((entry) => entry.id === skill.ability)!.short;
    writer.draw(ability, rightX + 140, rightY, { size: 7, color: writer.colors.muted });
  }
  if (character.jackOfAllTrades) {
    rightY -= 12;
    writer.draw('Jack of All Trades applied', rightX + 14, rightY, {
      font: fonts.italic,
      size: 7.5,
      color: writer.colors.muted,
    });
  }
  rightY -= 18;
  writer.draw('PASSIVE SCORES', rightX, rightY, {
    font: fonts.bold,
    size: 7,
    color: writer.colors.muted,
  });
  rightY -= 2;
  for (const id of PASSIVE_SKILLS) {
    rightY -= 12.5;
    writer.draw(String(passiveScore(character, id)), rightX + 14, rightY, { font: fonts.bold });
    writer.draw(SKILLS.find((skill) => skill.id === id)!.label, rightX + 40, rightY);
  }

  writer.y = Math.min(leftY, rightY) - 4;
}

/**
 * A row of equal boxes, each with a small label on top and a big value below. On narrow paper
 * the boxes split over two rows rather than squeeze their labels.
 */
function statRow(writer: PdfWriter, stats: [string, string][], height: number): void {
  const gap = 6;
  const fits = (count: number) => (writer.width - gap * (count - 1)) / count >= MIN_STAT_WIDTH;
  if (stats.length > 1 && !fits(stats.length)) {
    const half = Math.ceil(stats.length / 2);
    statRow(writer, stats.slice(0, half), height);
    writer.y -= gap;
    statRow(writer, stats.slice(half), height);
    return;
  }
  const width = (writer.width - gap * (stats.length - 1)) / stats.length;
  stats.forEach(([label, value], index) => {
    const x = writer.left + index * (width + gap);
    writer.box(x, writer.y - height, width, height);
    writer.drawCentred(label.toUpperCase(), x + width / 2, writer.y - 10, {
      font: writer.fonts.bold,
      size: 6.5,
      color: writer.colors.muted,
    });
    // Long values ("2d10 + 4d8") shrink to fit the box instead of being cut off.
    let size = 13;
    while (size > 7 && writer.measure(value, writer.fonts.bold, size) > width - 6) {
      size -= 0.5;
    }
    const [line] = writer.wrap(value, writer.fonts.bold, size, width - 6);
    writer.drawCentred(line ?? '', x + width / 2, writer.y - height + 9, {
      font: writer.fonts.bold,
      size,
    });
  });
  writer.y -= height;
}

function drawGear(writer: PdfWriter, character: Character): void {
  if (character.attacks.length > 0) {
    writer.section('Attacks');
    writer.table(
      [
        { label: 'Name', width: 0.28 },
        { label: 'Bonus / DC', width: 0.14 },
        { label: 'Damage & type', width: 0.26 },
        { label: 'Notes', width: 0.32 },
      ],
      character.attacks.map((attack) => [attack.name, attack.bonus, attack.damage, attack.notes]),
    );
  }

  if (character.features.length > 0) {
    writer.section('Features & traits');
    for (const feature of character.features) {
      writer.entry(feature.name, [feature.source, usesText(feature.usesMax, feature.recharge)]);
      if (feature.usesMax) {
        ticksLine(writer, feature.usesMax, feature.usesSpent ?? 0);
      }
      if (feature.description.trim()) {
        writer.paragraph(feature.description);
      }
    }
  }

  const proficiencies = character.proficiencies;
  if (Object.values(proficiencies).some((value) => value.trim())) {
    writer.section('Proficiencies & languages');
    writer.labelled('Armor', proficiencies.armor);
    writer.labelled('Weapons', proficiencies.weapons);
    writer.labelled('Tools', proficiencies.tools);
    writer.labelled('Languages', proficiencies.languages);
  }

  const coins = character.coins;
  const coinText = (['pp', 'gp', 'ep', 'sp', 'cp'] as const)
    .filter((coin) => coins[coin])
    .map((coin) => `${coins[coin]} ${coin}`)
    .join('   ');
  if (character.equipment.length > 0 || coinText) {
    writer.section('Equipment');
    writer.labelled('Coins', coinText);
    writer.table(
      [
        { label: 'Qty', width: 0.08 },
        { label: 'Item', width: 0.42 },
        { label: 'lb each', width: 0.12 },
        { label: 'Notes', width: 0.38 },
      ],
      character.equipment.map((item) => [
        item.quantity?.toString() ?? '',
        item.name,
        item.weight?.toString() ?? '',
        item.notes,
      ]),
    );
    writer.space(4);
    writer.paragraph(
      `Carrying ${carriedWeight(character.equipment)} lb of ${carryingCapacity(character)} lb.`,
      { color: writer.colors.muted, size: 8.5 },
    );
  }

  if (character.magicItems.length > 0) {
    writer.section('Magic items');
    const attuned = character.magicItems.filter((item) => item.attuned).length;
    writer.paragraph(`Attuned to ${attuned} of ${ATTUNEMENT_LIMIT}.`, {
      color: writer.colors.muted,
      size: 8.5,
    });
    for (const item of character.magicItems) {
      const charges = item.chargesMax ? `${item.chargesMax} charges` : '';
      writer.entry(item.name, [item.attuned ? 'Attuned' : '', charges, item.recharge]);
      if (item.chargesMax) {
        ticksLine(writer, item.chargesMax, item.chargesUsed ?? 0);
      }
      if (item.description.trim()) {
        writer.paragraph(item.description);
      }
    }
  }
}

function usesText(usesMax: number | null, recharge: string): string {
  const uses = usesMax ? `${usesMax} use${usesMax === 1 ? '' : 's'}` : '';
  return [uses, recharge.trim() ? `per ${recharge.trim().toLowerCase()}` : '']
    .filter(Boolean)
    .join(' ');
}

/** A row of tick boxes for uses or charges, the spent ones already ticked. */
function ticksLine(writer: PdfWriter, count: number, used: number): void {
  writer.ensure(14);
  writer.y -= 12;
  writer.tickBoxes(count, used, writer.left, writer.y + 1);
}

function drawSpells(writer: PdfWriter, character: Character): void {
  const casting = character.spellcasting;
  writer.section('Spellcasting');
  casting.sources.forEach((source, index) => {
    if (index > 0) {
      writer.y -= 6;
    }
    const saveDc = spellSaveDc(character, source);
    const attack = spellAttackBonus(character, source);
    statRow(
      writer,
      [
        ['Casts as', source.name],
        ['Ability', ABILITIES.find((entry) => entry.id === source.ability)?.label ?? ''],
        ['Spell save DC', saveDc === null ? '' : String(saveDc)],
        ['Spell attack', attack === null ? '' : formatModifier(attack)],
      ],
      36,
    );
  });
  const sourceNames = new Map(casting.sources.map((source) => [source.id, source.name.trim()]));
  const showSource = casting.sources.length > 1;

  const slotLevels = casting.slots
    .map((slots, index) => ({ level: index + 1, ...slots }))
    .filter((slots) => (slots.max ?? 0) > 0);
  if (slotLevels.length > 0) {
    writer.subsection('Spell slots');
    for (const slots of slotLevels) {
      writer.ensure(14);
      writer.y -= 13;
      writer.draw(spellLevelLabel(slots.level), writer.left, writer.y, { font: writer.fonts.bold });
      writer.tickBoxes(slots.max ?? 0, slots.used ?? 0, writer.left + 64, writer.y);
    }
  }
  const pact = casting.pactSlots;
  if ((pact.count ?? 0) > 0) {
    writer.subsection(`Pact Magic: level ${pact.slotLevel ?? '?'} slots, back on a short rest`);
    writer.ensure(14);
    writer.y -= 13;
    writer.tickBoxes(pact.count ?? 0, pact.used ?? 0, writer.left, writer.y);
  }

  for (let level = 0; level <= 9; level++) {
    const spells = casting.spells.filter((spell) => spell.spellLevel === level);
    if (spells.length === 0) {
      continue;
    }
    writer.subsection(spellLevelLabel(level));
    for (const spell of spells) {
      const flags = [
        showSource ? (sourceNames.get(spell.sourceId) ?? '') : '',
        level > 0 && spell.prepared ? 'Prepared' : '',
        spell.ritual ? 'Ritual' : '',
        spell.concentration ? 'Concentration' : '',
      ];
      writer.entry(spell.name, flags);
      const details = [spell.castingTime, spell.range, spell.components, spell.duration]
        .map((detail) => detail.trim())
        .filter(Boolean)
        .join('  ·  ');
      if (details) {
        writer.paragraph(details, { color: writer.colors.muted, size: 8.5 });
      }
      if (spell.notes.trim()) {
        writer.paragraph(spell.notes);
      }
    }
  }
}

/** Spent Hit Dice such as "1d10 + 2d8", or empty when none are spent. */
function spentHitDice(character: Character): string {
  return hitDiceByDie(character.classes)
    .map(({ die }) => ({ die, spent: character.combat.hitDiceSpent[die] ?? 0 }))
    .filter(({ spent }) => spent > 0)
    .map(({ die, spent }) => `${spent}${die}`)
    .join(' + ');
}

function hasSocial(character: Character): boolean {
  return Object.values(character.social).some((value) =>
    Array.isArray(value)
      ? value.some((entry) => (typeof entry === 'string' ? entry.trim() : true))
      : value.trim() !== '',
  );
}

function drawSocial(writer: PdfWriter, character: Character): void {
  const social = character.social;
  const attitude = (id: string) => ATTITUDES.find((entry) => entry.id === id)?.label ?? '';

  const playing: [string, string][] = [
    ['Pronouns', social.pronouns],
    ['Age', social.age],
    ['Look', social.look],
    ['Voice & speech', social.voice],
    ['Mannerism', social.mannerism],
    ['Catchphrase', social.catchphrase],
    ['Want', social.want],
    ['Need', social.need],
    ['Fear', social.fear],
    ['A line they won’t cross', social.line],
    ['Contradiction', social.contradiction],
    ['Personality traits', social.traits],
    ['Ideals', social.ideals],
    ['Bonds', social.bonds],
    ['Flaws', social.flaws],
  ];
  if (playing.some(([, value]) => value.trim())) {
    writer.section('Playing them');
    playing.forEach(([label, value]) => writer.labelled(label, value));
  }

  if (social.connections.length > 0) {
    writer.section('Connections');
    for (const person of social.connections) {
      const status = CONNECTION_STATUSES.find((entry) => entry.id === person.status)?.label ?? '';
      writer.entry(person.name, [
        person.role,
        person.kind,
        `${attitude(person.attitude)} toward me`,
        person.status === 'alive' ? '' : status,
      ]);
      writer.labelled('Wants from me', person.wants);
      writer.labelled('Owed', person.owed);
      writer.labelled('Last seen', person.lastSeen);
      if (person.notes.trim()) {
        writer.paragraph(person.notes);
      }
    }
  }

  if (social.partyBonds.length > 0) {
    writer.section('The party');
    social.partyBonds.forEach((bond) =>
      writer.labelled(bond.name.trim() || 'Party member', bond.bond, true),
    );
  }

  if (social.factions.length > 0) {
    writer.section('Factions & reputation');
    for (const faction of social.factions) {
      writer.entry(faction.name, [faction.rank, `Standing: ${attitude(faction.attitude)}`]);
      if (faction.opinion.trim()) {
        writer.paragraph(faction.opinion);
      }
    }
  }

  const backstory: [string, string][] = [
    ['Where I come from', social.origin],
    ['The turning point', social.turningPoint],
    ['Running from, or toward', social.runningFromOrToward],
    ['Unfinished business', social.unfinishedBusiness],
    ['More', social.backstory],
  ];
  if (backstory.some(([, value]) => value.trim())) {
    writer.section('Backstory');
    backstory.forEach(([label, value]) => writer.labelled(label, value));
  }

  const hooks = social.hooks.filter((hook) => hook.trim());
  if (hooks.length > 0 || social.secrets.length > 0 || social.avoid.trim()) {
    writer.section('For the DM');
    hooks.forEach((hook, index) => writer.labelled(`Hook ${index + 1}`, hook));
    const names = new Map(
      [...social.partyBonds, ...social.connections].map((person) => [person.id, person.name]),
    );
    social.secrets.forEach((secret, index) => {
      writer.labelled(`Secret ${index + 1}`, secret.text, true);
      const knownBy = secret.knownBy
        .map((id) => names.get(id)?.trim())
        .filter(Boolean)
        .join(', ');
      if (knownBy) {
        writer.paragraph(`Known by: ${knownBy}`, { color: writer.colors.muted, size: 8.5 });
      }
    });
    writer.labelled('Please avoid', social.avoid);
  }

  if (social.goals.length > 0) {
    writer.section('Goals');
    for (const goal of social.goals) {
      writer.ensure(BODY_SIZE * LINE);
      writer.tickBoxes(1, goal.done ? 1 : 0, writer.left, writer.y - BODY_SIZE * LINE + 2);
      const label = goal.longTerm ? `${goal.text} (long-term)` : goal.text;
      writer.paragraph(label, {
        x: writer.left + 14,
        color: goal.done ? writer.colors.muted : writer.colors.ink,
      });
    }
  }

  if (social.debts.length > 0) {
    writer.section('Debts & favours');
    writer.table(
      [
        { label: 'Direction', width: 0.16 },
        { label: 'Who', width: 0.24 },
        { label: 'What', width: 0.48 },
        { label: 'Settled', width: 0.12 },
      ],
      social.debts.map((debt) => [
        debt.direction === 'iOwe' ? 'I owe' : 'Owed to me',
        debt.who,
        debt.what,
        debt.settled ? 'Yes' : '',
      ]),
    );
  }

  if (social.arc.length > 0) {
    writer.section('How they’ve changed');
    writer.table(
      [
        { label: 'When', width: 0.22 },
        { label: 'What changed', width: 0.78 },
      ],
      social.arc.map((entry) => [entry.when, entry.change]),
    );
  }
}

function drawFooters(writer: PdfWriter, character: Character, size: [number, number]): void {
  const name = character.name.trim() || 'Character sheet';
  const total = writer.pages.length;
  writer.pages.forEach((page, index) => {
    writer.page = page;
    const y = writer.margin - 18;
    writer.draw(name, writer.left, y, { size: 7.5, color: writer.colors.muted });
    const number = `${index + 1} / ${total}`;
    const width = writer.measure(number, writer.fonts.regular, 7.5);
    writer.draw(number, size[0] - writer.margin - width, y, { size: 7.5, color: writer.colors.muted });
  });
}
