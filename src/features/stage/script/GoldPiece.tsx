import { useContext, useEffect, useRef, type CSSProperties } from 'react';
import type { LinearRgb } from '../../../lib/theme/metal';
import { StageMetalContext } from '../stageLight';
import { gild, glint } from './gild';
import { loadPiece, type Piece } from './pieces';

interface Gilded {
  picture: HTMLCanvasElement;
  /** Where a passing light shows on it, as a picture for CSS to mask with. */
  glintUrl: string;
}

/** Colouring a word takes a moment, and the same few words come back all evening. */
const gilded = new Map<string, Promise<Gilded>>();

function penFor(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('This browser can’t paint pictures.');
  return pen;
}

async function paintGold(piece: Piece, metal: LinearRgb): Promise<Gilded> {
  const image = await loadPiece(piece);
  const { naturalWidth: width, naturalHeight } = image;
  const pen = penFor(width, naturalHeight);
  pen.drawImage(image, 0, 0);
  const grey = pen.getImageData(0, 0, width, naturalHeight).data;
  const paint = (pixels: Uint8ClampedArray<ArrayBuffer>) => {
    const out = penFor(width, naturalHeight / 3);
    out.putImageData(new ImageData(pixels, width), 0, 0);
    return out.canvas;
  };
  return { picture: paint(gild(grey, metal)), glintUrl: paint(glint(grey)).toDataURL() };
}

function gildedPiece(piece: Piece, metal: LinearRgb): Promise<Gilded> {
  const key = `${piece.name} ${metal.join(' ')}`;
  const known = gilded.get(key);
  if (known) return known;
  const painting = paintGold(piece, metal);
  gilded.set(key, painting);
  painting.catch(() => gilded.delete(key));
  return painting;
}

/**
 * One gold picture in the event's own gold, as large as its box. `data-painted` marks when it is
 * there, so something plainer can stand in till then.
 */
export function GoldPiece({
  piece,
  shine = false,
  className,
  style,
}: {
  piece: Piece;
  /** Lets a light pass over it now and then. */
  shine?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const metal = useContext(StageMetalContext);

  useEffect(() => {
    let gone = false;
    gildedPiece(piece, metal).then(
      ({ picture, glintUrl }) => {
        const box = ref.current;
        const canvas = box?.querySelector('canvas');
        if (gone || !box || !canvas) return;
        canvas.width = picture.width;
        canvas.height = picture.height;
        canvas.getContext('2d')?.drawImage(picture, 0, 0);
        box.style.setProperty('--glint', `url(${glintUrl})`);
        box.dataset.painted = '';
      },
      (error: unknown) => console.error(`The gold “${piece.name}” did not load, so it stays flat.`, error),
    );
    return () => {
      gone = true;
    };
  }, [piece, metal]);

  return (
    <span ref={ref} className={['gold', className].filter(Boolean).join(' ')} style={style} aria-hidden="true">
      <canvas />
      {shine ? <span className="gold__glint" /> : null}
    </span>
  );
}
