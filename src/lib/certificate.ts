import type { PDFDocument as PdfDocument, PDFFont, PDFImage } from 'pdf-lib';
import { contrastRatio, parseHex } from './theme/color';

export interface CertificateInput {
  fullName: string;
  eventName: string;
  /** Already formatted in the event's time zone, e.g. "Sun, Dec 27, 2026". */
  dateText: string;
  venue: string | null;
  primary: string;
  accent: string;
}

const A4_LANDSCAPE: [number, number] = [841.89, 595.28];
const INK = '#1f2421';

/**
 * The PDF standard fonts only cover Windows-1252. Accented Latin names (José, Peña) pass
 * through; anything else is reduced to its base letter, or "?" as a last resort.
 */
export function toPdfText(text: string): string {
  return [...text.normalize('NFC')]
    .map((char) => {
      if (isWinAnsi(char)) return char;
      const base = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return [...base].every(isWinAnsi) ? base : '?';
    })
    .join('');
}

function isWinAnsi(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x20 && code <= 0x7e) return true;
  if (code >= 0xa0 && code <= 0xff) return true;
  return '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'.includes(char);
}

/** Dark enough to read on white, or the plain ink colour. */
export function readableOnWhite(hex: string): string {
  return parseHex(hex) && contrastRatio(hex, '#ffffff') >= 4.5 ? hex : INK;
}

/** Shrinks the font until the text fits the width. */
export function fitSize(font: { widthOfTextAtSize: (text: string, size: number) => number }, text: string, size: number, maxWidth: number): number {
  let current = size;
  while (current > 10 && font.widthOfTextAtSize(text, current) > maxWidth) current -= 1;
  return current;
}

/** One A4 landscape page per person. `logo` is PNG or JPEG bytes, or null. */
export async function buildCertificates(people: readonly CertificateInput[], logo: { bytes: ArrayBuffer; type: 'png' | 'jpg' } | null): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc: PdfDocument = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let logoImage: PDFImage | null = null;
  if (logo) {
    try {
      logoImage = logo.type === 'png' ? await doc.embedPng(logo.bytes) : await doc.embedJpg(logo.bytes);
    } catch {
      // A logo that won't embed is left off; the certificate is still valid without it.
      logoImage = null;
    }
  }

  const color = (hex: string) => {
    const parsed = parseHex(hex) ?? { r: 31, g: 36, b: 33 };
    return rgb(parsed.r / 255, parsed.g / 255, parsed.b / 255);
  };
  const [width, height] = A4_LANDSCAPE;
  const centred = (page: ReturnType<PdfDocument['addPage']>, text: string, font: PDFFont, size: number, y: number, hex: string) => {
    const safe = toPdfText(text);
    const fitted = fitSize(font, safe, size, width - 160);
    page.drawText(safe, { x: (width - font.widthOfTextAtSize(safe, fitted)) / 2, y, size: fitted, font, color: color(hex) });
  };

  for (const person of people) {
    const page = doc.addPage(A4_LANDSCAPE);
    const strong = readableOnWhite(person.primary);
    page.drawRectangle({ x: 28, y: 28, width: width - 56, height: height - 56, borderColor: color(person.primary), borderWidth: 3 });
    page.drawRectangle({ x: 40, y: 40, width: width - 80, height: height - 80, borderColor: color(person.accent), borderWidth: 1 });

    // Centre the whole block (logo, if any, plus about 290pt of text) on the page.
    const logoScale = logoImage ? Math.min(72 / logoImage.height, 160 / logoImage.width) : 0;
    const logoHeight = logoImage ? logoImage.height * logoScale + 16 : 0;
    let top = (height + 290 + logoHeight) / 2;
    if (logoImage) {
      const w = logoImage.width * logoScale;
      const h = logoImage.height * logoScale;
      page.drawImage(logoImage, { x: (width - w) / 2, y: top - h, width: w, height: h });
      top -= logoHeight;
    }
    centred(page, 'CERTIFICATE OF ATTENDANCE', bold, 15, top - 20, strong);
    centred(page, 'This certifies that', regular, 15, top - 78, INK);
    centred(page, person.fullName, bold, 44, top - 140, strong);
    const name = toPdfText(person.fullName);
    const nameWidth = bold.widthOfTextAtSize(name, fitSize(bold, name, 44, width - 160));
    const half = Math.max(180, nameWidth / 2 + 20);
    page.drawLine({
      start: { x: width / 2 - half, y: top - 156 },
      end: { x: width / 2 + half, y: top - 156 },
      thickness: 1,
      color: color(person.accent),
    });
    centred(page, 'attended', regular, 15, top - 196, INK);
    centred(page, person.eventName, bold, 26, top - 236, INK);
    const details = [person.dateText, person.venue].filter((part) => part && part.trim()).join(' · ');
    if (details) centred(page, details, regular, 14, top - 270, INK);
  }
  return doc.save();
}
