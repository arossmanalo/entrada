import type { CertificateData } from '../../api/extras';
import { assetUrl } from '../../api/storage';
import { buildCertificates, type CertificateInput } from '../../lib/certificate';
import { downloadBlob } from '../../lib/download';
import { parseEventTheme } from '../../lib/theme/eventTheme';

/** "Sunday, December 27, 2026" in the event's own time zone; the day of the event or of check-in. */
function certificateDate(data: CertificateData): string {
  return new Intl.DateTimeFormat('en-PH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: data.timezone,
  }).format(new Date(data.startsAt ?? data.checkedInAt));
}

export function certificateInput(data: CertificateData): CertificateInput {
  const theme = parseEventTheme(data.theme);
  return {
    fullName: data.fullName,
    eventName: data.eventName,
    dateText: certificateDate(data),
    venue: data.venue,
    primary: theme.primary,
    accent: theme.accent,
  };
}

/** The event logo as PNG or JPEG bytes; other formats (SVG) and failures mean no logo. */
async function fetchLogo(logoPath: string | null): Promise<{ bytes: ArrayBuffer; type: 'png' | 'jpg' } | null> {
  const url = assetUrl(logoPath);
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('png')) return { bytes: await response.arrayBuffer(), type: 'png' };
    if (type.includes('jpeg') || type.includes('jpg')) return { bytes: await response.arrayBuffer(), type: 'jpg' };
    return null;
  } catch {
    // The certificate is complete without the logo; a network hiccup shouldn't block it.
    return null;
  }
}

function fileSafe(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'certificate';
}

/** Builds and downloads one PDF holding every certificate given (one page each). */
export async function downloadCertificates(people: readonly CertificateData[], fileLabel: string): Promise<void> {
  const first = people[0];
  if (!first) return;
  const bytes = await buildCertificates(people.map(certificateInput), await fetchLogo(first.logoPath));
  downloadBlob(new Blob([bytes.slice().buffer], { type: 'application/pdf' }), `${fileSafe(fileLabel)}-certificate.pdf`);
}
