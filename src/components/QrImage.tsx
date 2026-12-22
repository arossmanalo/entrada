import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface Props {
  value: string;
  size: number;
  label: string;
  dark?: string;
  light?: string;
  /** Called once the image has loaded, e.g. to print the page then. */
  onReady?: () => void;
}

/** The newest code, kept because the main screen shows the same one again in every scene. */
let newest: { key: string; src: Promise<string> } | null = null;

function drawCode(value: string, width: number, dark: string, light: string): Promise<string> {
  const key = [value, width, dark, light].join(' ');
  if (newest?.key === key) return newest.src;
  const src = QRCode.toDataURL(value, { width, margin: 1, errorCorrectionLevel: 'M', color: { dark, light } });
  newest = { key, src };
  return src;
}

/** QR code rendered to an <img>. Colours default to black on white, which every scanner reads. */
export function QrImage({ value, size, label, dark = '#000000', light = '#ffffff', onReady }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    drawCode(value, size * 2, dark, light)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [value, size, dark, light]);

  if (failed) return <span role="img" aria-label={label}>QR code unavailable</span>;
  if (!src) return <span style={{ display: 'inline-block', width: size, height: size }} aria-hidden="true" />;
  return <img src={src} width={size} height={size} alt={label} onLoad={onReady} />;
}
