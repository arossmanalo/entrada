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

/** QR code rendered to an <img>. Colours default to black on white, which every scanner reads. */
export function QrImage({ value, size, label, dark = '#000000', light = '#ffffff', onReady }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M', color: { dark, light } })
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
