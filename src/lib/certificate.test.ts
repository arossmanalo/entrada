import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildCertificates, readableOnWhite, toPdfText } from './certificate';

const person = {
  fullName: 'José Peña',
  eventName: 'Rosalie’s 50th Birthday',
  dateText: 'Sun, Dec 27, 2026',
  venue: 'Dagat Cusina Gubat',
  primary: '#1f5c4a',
  accent: '#d98e2b',
};

describe('certificates', () => {
  it('keeps Latin accents and reduces other characters safely', () => {
    expect(toPdfText('José Peña')).toBe('José Peña');
    expect(toPdfText('Łukasz Đoković')).toBe('?ukasz ?okovic');
    expect(toPdfText('陈伟')).toBe('??');
  });

  it('uses the theme colour only when it is readable on white', () => {
    expect(readableOnWhite('#1f5c4a')).toBe('#1f5c4a');
    expect(readableOnWhite('#ffe066')).toBe('#1f2421');
  });

  it('makes one page per person, even with names the fonts cannot show', async () => {
    const bytes = await buildCertificates([person, { ...person, fullName: '陈伟 Chen' }], null);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
  });
});
