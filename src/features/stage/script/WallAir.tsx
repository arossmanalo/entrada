import { useContext, useEffect, useRef, type CSSProperties } from 'react';
import type { LinearRgb } from '../../../lib/theme/metal';
import { StageMetalContext } from '../stageLight';
import type { StageView } from '../sunburst/views';
import { DUST_MARGIN, DUST_WIDTH, paintDust, type DustName } from './dust';
import { GoldPiece } from './GoldPiece';
import { findPiece } from './pieces';
import './WallAir.css';

/** The trails keep to the lower half of the picture, so only that half is painted. */
const LOWER_HALF = 540;
const TRAILS: readonly DustName[] = ['rise', 'low', 'valley'];

function Dust({ name, metal }: { name: DustName; metal: LinearRgb }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const top = name === 'haze' ? 0 : LOWER_HALF;
  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext('2d');
    if (!canvas || !pen) return;
    // Setting the size also wipes what was painted in the last colour.
    canvas.width = DUST_WIDTH;
    canvas.height = 1080 - top;
    pen.translate(0, -top);
    paintDust(pen, name, metal);
  }, [name, metal, top]);
  return <canvas ref={ref} />;
}

/** x, y and radius on a 1920 by 1080 picture. */
type Ball = readonly [number, number, number];

/** Where the beads lie in each view. They glide from one to the next as the scene changes. */
const BEADS: Record<StageView, readonly Ball[]> = {
  title: [
    [640, 985, 15], [712, 1012, 10], [1010, 968, 12], [1190, 905, 18], [1246, 932, 8], [1420, 860, 11], [1566, 806, 20],
    [1632, 830, 10], [1790, 742, 13], [1874, 716, 9], [290, 1022, 18], [504, 1060, 14], [1086, 1036, 26],
  ],
  side: [
    [600, 1066, 11], [712, 1086, 8], [1120, 1062, 15], [1190, 1034, 12], [1290, 1016, 9], [1494, 1008, 21], [1592, 886, 10],
    [1540, 846, 12], [1626, 1000, 20], [1884, 752, 11], [1140, 1078, 17], [180, 1052, 9], [1908, 1030, 15],
  ],
  show: [
    [80, 900, 17], [190, 944, 12], [300, 1034, 22], [420, 1010, 9], [560, 1048, 14], [1350, 1012, 19], [1420, 905, 11],
    [1560, 850, 13], [1690, 800, 24], [1790, 745, 10], [1870, 700, 15], [1180, 1020, 13], [760, 1046, 10],
  ],
  triumph: [
    [322, 1044, 17], [407, 156, 12], [518, 298, 9], [590, 32, 10], [750, 1043, 14], [1246, 1003, 20], [1436, 967, 10],
    [1607, 882, 18], [1451, 156, 13], [1502, 358, 8], [1413, 40, 8], [560, 1010, 11], [1080, 1052, 9],
  ],
  // Clear of the code and the words, which guests read up close.
  sign: [
    [60, 1036, 15], [166, 980, 10], [262, 1052, 20], [372, 1012, 9], [540, 1062, 13], [702, 1056, 8], [868, 1048, 16],
    [1012, 1054, 9], [1052, 962, 12], [1066, 852, 8], [1884, 770, 14], [1898, 664, 9], [1886, 930, 20],
  ],
  'sign-tall': [
    [70, 1030, 20], [150, 1058, 11], [48, 900, 13], [104, 800, 9], [1860, 1010, 24], [1768, 1056, 13], [1880, 860, 12],
    [1836, 740, 17], [1890, 640, 9], [520, 1064, 10], [900, 1058, 14], [1240, 1066, 9], [1500, 1052, 16],
  ],
};
/** Every fourth bead is a pearl. */
const PEARL_EVERY = 4;

interface Balloon {
  ball: Ball;
  gold: boolean;
  /** Close enough to the middle that a wide name would run into it. */
  inner?: boolean;
}

const BALLOONS: readonly Balloon[] = [
  { ball: [118, 316, 138], gold: false },
  { ball: [278, 560, 80], gold: true, inner: true },
  { ball: [10, 636, 124], gold: true },
  { ball: [1783, 286, 132], gold: true },
  { ball: [1652, 542, 78], gold: false, inner: true },
  { ball: [1914, 594, 122], gold: false },
];

type BallStyle = CSSProperties & Record<`--${string}`, string | number>;

function ballStyle([x, y, radius]: Ball, order: number): BallStyle {
  return { '--x': x / 19.2, '--y': (1080 - y) / 19.2, '--r': radius / 19.2, '--order': order };
}

function BallPicture({ name }: { name: 'gold-bead' | 'pearl' | 'gold-balloon' | 'balloon' }) {
  const piece = findPiece(`ball-${name}`);
  if (!piece) return null;
  if (name.startsWith('gold')) return <GoldPiece piece={piece} className="ball__picture" />;
  return <img className="ball__picture" src={piece.url} alt="" draggable={false} />;
}

/**
 * What hangs in the air before the charcoal wall: gold dust and beads that settle differently for
 * each view, and balloons that rise for a winner. The styles read the view off the set.
 */
export function WallAir({ view, flares }: { view: StageView; flares: number }) {
  const metal = useContext(StageMetalContext);
  const gustRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (flares === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gustRef.current?.animate(
      [
        { opacity: 0, transform: 'translateX(-45%)' },
        { opacity: 1, offset: 0.35 },
        { opacity: 0, transform: 'translateX(38%)' },
      ],
      { duration: 1900, easing: 'cubic-bezier(0.3, 0.2, 0.3, 1)' },
    );
  }, [flares]);

  return (
    <div className="wall-air" aria-hidden="true">
      {TRAILS.map((name) => (
        <div key={name} className={`dust dust--${name}`} style={dustBox}>
          <Dust name={name} metal={metal} />
        </div>
      ))}
      <div ref={gustRef} className="dust dust--haze" style={dustBox}>
        <Dust name="haze" metal={metal} />
      </div>
      {BALLOONS.map(({ ball, gold, inner }, index) => (
        <span key={index} className={inner ? 'ball balloon balloon--inner' : 'ball balloon'} style={ballStyle(ball, index)}>
          <BallPicture name={gold ? 'gold-balloon' : 'balloon'} />
        </span>
      ))}
      {BEADS[view].map((ball, index) => (
        <span key={index} className="ball bead" style={ballStyle(ball, index)}>
          <BallPicture name={index % PEARL_EVERY === 1 ? 'pearl' : 'gold-bead'} />
        </span>
      ))}
    </div>
  );
}

const dustBox: CSSProperties = {
  left: `calc(${-DUST_MARGIN / 19.2} * var(--u))`,
  width: `calc(${DUST_WIDTH / 19.2} * var(--u))`,
};
