import { type KeyboardEvent } from 'react';
import { PLAYER_LABELS, type GameState, type Move, type Player, type StoneLocation } from '../engine/types';
import { sameLocation } from '../engine/types';

type Point = { x: number; y: number };
type RingFrame = Point & { tx: number; ty: number };
type PixelBoardProps = {
  state: GameState;
  selectedStone: string;
  legalMoves: Move[];
  lastMove?: Move;
  winner?: 0 | 1;
  onPositionClick: (location: StoneLocation) => void;
};

const CENTER = { x: 360, y: 360 };
const TRACK_POLYGON: Point[] = [
  { x: 260, y: 190 }, { x: 460, y: 190 }, { x: 530, y: 260 }, { x: 530, y: 460 },
  { x: 460, y: 530 }, { x: 260, y: 530 }, { x: 190, y: 460 }, { x: 190, y: 260 },
];
const SEATS = [0, 1, 2, 3] as Player[];
const BOARD_STONES = ['#3973ee', '#e9e4d5', '#161a1c', '#64d5b5'] as const;
const HOME_CENTERS: Record<Player, Point> = {
  0: { x: 360, y: 242 }, 1: { x: 478, y: 360 }, 2: { x: 360, y: 478 }, 3: { x: 242, y: 360 },
};
const HOME_ANGLES: Record<Player, number> = { 0: 0, 1: 90, 2: 0, 3: 90 };
const FINISH_TIPS: Record<Player, Point> = {
  0: { x: 416, y: 304 }, 1: { x: 416, y: 416 }, 2: { x: 304, y: 416 }, 3: { x: 304, y: 304 },
};
const SUITS = ['♡', '♧', '♤', '♢'] as const;

function pointAlongPolygon(points: Point[], distance: number): RingFrame {
  const edges = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const dx = next.x - point.x, dy = next.y - point.y;
    return { start: point, dx, dy, length: Math.hypot(dx, dy) };
  });
  const perimeter = edges.reduce((sum, edge) => sum + edge.length, 0);
  let remaining = ((distance % perimeter) + perimeter) % perimeter;
  for (const edge of edges) {
    if (remaining <= edge.length) {
      const t = remaining / edge.length;
      const x = edge.start.x + edge.dx * t, y = edge.start.y + edge.dy * t;
      const norm = Math.hypot(edge.dx, edge.dy);
      return { x, y, tx: edge.dx / norm, ty: edge.dy / norm };
    }
    remaining -= edge.length;
  }
  return { ...points[0], tx: 1, ty: 0 };
}
const edgeLength = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const trackPerimeter = TRACK_POLYGON.reduce((sum, point, index) => sum + edgeLength(point, TRACK_POLYGON[(index + 1) % TRACK_POLYGON.length]), 0);
// The route begins halfway along the north-west bevel and proceeds clockwise. Each seat owns a 19-cell quarter, including its own safe square.
const routeStart = TRACK_POLYGON.slice(1).reduce((sum, point, index) => sum + edgeLength(TRACK_POLYGON[index], point), 0) + edgeLength(TRACK_POLYGON[7], TRACK_POLYGON[0]) / 2;
const RING_POINTS: RingFrame[] = Array.from({ length: 76 }, (_, index) => pointAlongPolygon(TRACK_POLYGON, routeStart + index * trackPerimeter / 76));
const boardTrackIndex = (section: Player, position: number) => section * 19 + position;
export const boardTrackPoint = (section: Player, position: number): Point => RING_POINTS[boardTrackIndex(section, position)];
const finishPoint = (owner: Player, slot: number): Point => {
  const start = RING_POINTS[boardTrackIndex(owner, 17)];
  const tip = FINISH_TIPS[owner];
  const t = 0.19 + slot * 0.17;
  return { x: start.x + (tip.x - start.x) * t, y: start.y + (tip.y - start.y) * t };
};
const yardPoints = (owner: Player): Point[] => {
  const center = HOME_CENTERS[owner], angle = HOME_ANGLES[owner] * Math.PI / 180;
  const axis = { x: Math.cos(angle), y: Math.sin(angle) };
  return [-1.5, -0.5, 0.5, 1.5].map(offset => ({ x: center.x + axis.x * offset * 15, y: center.y + axis.y * offset * 15 }));
};
const cellKey = (location: StoneLocation): string => {
  if (location.kind === 'yard') return 'yard';
  if (location.kind === 'safe') return `track:${location.owner}:0`;
  if (location.kind === 'track') return `track:${location.section}:${location.position}`;
  return `finish:${location.owner}:${location.slot}`;
};
const stoneColor = (owner: Player): string => BOARD_STONES[owner];
const pixelStone = (owner: Player) => (
  <g className="marble-stone">
    <circle r="9.4" cy="2.5" fill="#080706" opacity=".65" />
    <circle r="8.5" fill={`url(#stone-${owner})`} stroke="#f1dfbc" strokeOpacity=".38" strokeWidth="1" />
    <ellipse cx="-2.5" cy="-3.2" rx="3.2" ry="1.7" fill="#fff" opacity=".7" transform="rotate(-35 -2.5 -3.2)" />
  </g>
);

export default function PixelBoard({ state, selectedStone, legalMoves, lastMove, onPositionClick }: PixelBoardProps) {
  const locations: { key: string; location: StoneLocation; point: Point; owner: Player; position?: number; slot?: number }[] = [];
  for (const section of SEATS) for (let position = 0; position < 19; position++) {
    locations.push({ key: `track:${section}:${position}`, location: { kind: 'track', section, position }, point: boardTrackPoint(section, position), owner: section, position });
  }
  for (const owner of SEATS) for (let slot = 0; slot < 4; slot++) {
    const location: StoneLocation = { kind: 'finish', owner, slot };
    locations.push({ key: `finish:${owner}:${slot}`, location, point: finishPoint(owner, slot), owner, slot });
  }
  const highlights = new Set<string>();
  for (const move of legalMoves) {
    if (move.to) highlights.add(cellKey(move.to));
    if (move.swapTo) highlights.add(cellKey(move.swapTo));
    for (const segment of move.segments ?? []) highlights.add(cellKey(segment.to));
  }
  const current = state.currentPlayer;
  const activateCell = (event: KeyboardEvent<SVGGElement>, location: StoneLocation) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPositionClick(location); }
  };
  const yardStones = (owner: Player) => state.stones.filter(stone => stone.owner === owner && stone.location.kind === 'yard');

  return (
    <div className="pixel-board-frame board-photo-frame">
      <svg className="pixel-board octagon-board" viewBox="0 0 720 720" role="img" aria-label="لوحة جاكارو خشبية مثمنة، 76 خانة حول المسار، أربع مناطق لعب ومسارات نهاية">
        <defs>
          <linearGradient id="wood-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4c3425"/><stop offset=".42" stopColor="#291b13"/><stop offset="1" stopColor="#493022"/></linearGradient>
          <linearGradient id="wood-edge" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#84613b"/><stop offset=".2" stopColor="#3a271b"/><stop offset="1" stopColor="#17120e"/></linearGradient>
          <linearGradient id="ivory" x1="0" y1="0" x2=".9" y2="1"><stop stopColor="#fff0c9"/><stop offset="1" stopColor="#cdb585"/></linearGradient>
          <radialGradient id="stone-0" cx="30%" cy="22%"><stop stopColor="#b9d1ff"/><stop offset=".25" stopColor="#588bff"/><stop offset="1" stopColor="#1645b9"/></radialGradient>
          <radialGradient id="stone-1" cx="30%" cy="22%"><stop stopColor="#fffef3"/><stop offset=".35" stopColor="#e9e5d7"/><stop offset="1" stopColor="#a8a595"/></radialGradient>
          <radialGradient id="stone-2" cx="30%" cy="22%"><stop stopColor="#73736d"/><stop offset=".35" stopColor="#252726"/><stop offset="1" stopColor="#050707"/></radialGradient>
          <radialGradient id="stone-3" cx="30%" cy="22%"><stop stopColor="#d4fff0"/><stop offset=".3" stopColor="#72e5c4"/><stop offset="1" stopColor="#2d9c80"/></radialGradient>
          <pattern id="woodgrain" width="21" height="180" patternUnits="userSpaceOnUse">
            <path d="M3 0v180M5 0v180M15 0v180" stroke="#e0ad70" strokeOpacity=".055" strokeWidth="1"/>
            <path d="M9 12c7 19-7 28 1 44s-4 32 2 47-6 29 1 51-3 16-1 26" fill="none" stroke="#0d0907" strokeOpacity=".18" strokeWidth="2"/>
            <path d="M18 0c-5 24 4 35-1 52s6 31 0 51 4 28 0 45" fill="none" stroke="#d5a16a" strokeOpacity=".045" strokeWidth="1"/>
          </pattern>
          <clipPath id="octagon-clip"><path d="M180 22H540L698 180V540L540 698H180L22 540V180Z"/></clipPath>
          <filter id="hole-shadow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="1.3"/></filter>
        </defs>

        {/* The reference is an eight-sided, dark walnut board, not a square racetrack. */}
        <path d="M180 15H540L705 180V540L540 705H180L15 540V180Z" fill="#0d0a08" stroke="#130f0c" strokeWidth="8"/>
        <path d="M180 22H540L698 180V540L540 698H180L22 540V180Z" fill="url(#wood-edge)" stroke="#9b7951" strokeWidth="3"/>
        <path d="M180 31H540L689 180V540L540 689H180L31 540V180Z" fill="url(#wood-face)" stroke="#21170f" strokeWidth="5"/>
        <g clipPath="url(#octagon-clip)"><rect x="18" y="18" width="684" height="684" fill="url(#woodgrain)" opacity=".84"/><path d="M360 42V678M24 360H696" stroke="#f5d9a5" strokeOpacity=".025" strokeWidth="1"/></g>
        <path d="M78 219H642M78 501H642" stroke="#0b0806" strokeOpacity=".2" strokeWidth="1"/>
        <g aria-hidden="true">
          <rect x="43" y="321" width="18" height="78" rx="9" fill="#100c09" stroke="#9b7951" strokeWidth="2"/>
          <rect x="47" y="327" width="10" height="66" rx="5" fill="#080706" stroke="#2d2117" strokeWidth="1"/>
          <rect x="659" y="321" width="18" height="78" rx="9" fill="#100c09" stroke="#9b7951" strokeWidth="2"/>
          <rect x="663" y="327" width="10" height="66" rx="5" fill="#080706" stroke="#2d2117" strokeWidth="1"/>
        </g>

        {/* A fine inset octagonal route ties every visible hole to section × position in the engine. */}
        <path d={`${RING_POINTS.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')} Z`} fill="none" stroke="#160f0a" strokeOpacity=".48" strokeWidth="19" strokeLinejoin="round"/>
        <path d={`${RING_POINTS.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')} Z`} fill="none" stroke="#b28c5a" strokeOpacity=".2" strokeWidth="1.5" strokeLinejoin="round"/>

        {/* Four diagonal home lanes converge on a pale diamond, as on the supplied board. */}
        {SEATS.map(owner => {
          const start = boardTrackPoint(owner, 17), tip = FINISH_TIPS[owner];
          const angle = Math.atan2(tip.y - start.y, tip.x - start.x) * 180 / Math.PI;
          const center = { x: (start.x + tip.x) / 2, y: (start.y + tip.y) / 2 };
          const path = `M${start.x},${start.y}L${tip.x},${tip.y}`;
          return <g key={`finish-lane-${owner}`} aria-hidden="true">
            <path d={path} fill="none" stroke="#170f09" strokeWidth="39" strokeLinecap="round"/>
            <path d={path} fill="none" stroke="#d1b681" strokeOpacity=".72" strokeWidth="30" strokeLinecap="round"/>
            <rect x={center.x - 49} y={center.y - 17} width="98" height="34" rx="4" fill="#372518" fillOpacity=".78" stroke="#e1c38b" strokeWidth="1.6" transform={`rotate(${angle} ${center.x} ${center.y})`}/>
            <path d={path} fill="none" stroke={stoneColor(owner)} strokeOpacity=".34" strokeWidth="2" strokeDasharray="5 6"/>
          </g>;
        })}

        {/* Four suit emblems frame compact diagonal home trays around the center diamond. */}
        {SEATS.map(owner => {
          const center = HOME_CENTERS[owner];
          const rect = { x: center.x - 47, y: center.y - 14, width: 94, height: 28 };
          const points = yardPoints(owner), stones = yardStones(owner), angle = HOME_ANGLES[owner];
          const suitPoint = owner === 0 ? { x: 360, y: 71 } : owner === 1 ? { x: 650, y: 365 } : owner === 2 ? { x: 360, y: 650 } : { x: 70, y: 365 };
          return <g key={`home-${owner}`} className={`home-area home-${owner}`}>
            <rect {...rect} rx="5" transform={`rotate(${angle} ${center.x} ${center.y})`} fill="#20150f" fillOpacity=".86" stroke="#d0ad77" strokeWidth="2"/>
            <rect x={rect.x + 4} y={rect.y + 4} width={rect.width - 8} height={rect.height - 8} rx="3" transform={`rotate(${angle} ${center.x} ${center.y})`} fill="#4b3525" stroke="#745432" strokeWidth="1"/>
            {points.map((point, index) => <g key={`yard-${owner}-${index}`} transform={`translate(${point.x} ${point.y})`} className="yard-slot" aria-label={`قاعدة ${PLAYER_LABELS[owner]}، حجر ${index + 1}`}>
              <circle r="7.7" fill="#120d09" stroke="#9b7b51" strokeWidth="1.2"/>
              {stones[index] && <g className="yard-stone">{pixelStone(owner)}<text x="0" y="3" textAnchor="middle" fontSize="5" fontWeight="900" fill={owner === 1 ? '#26302d' : '#fff3cf'}>{index + 1}</text></g>}
            </g>)}
            <text x={suitPoint.x} y={suitPoint.y} textAnchor="middle" dominantBaseline="middle" fontFamily="serif" fontSize="39" fill="none" stroke="#e6c891" strokeWidth="1.6" opacity=".9">{SUITS[owner]}</text>
            <text x={suitPoint.x} y={suitPoint.y + 31} textAnchor="middle" fontSize="8" fontWeight="700" letterSpacing="1.2" fill="#d9bd8a" opacity=".8">{['NORTH', 'EAST', 'SOUTH', 'WEST'][owner]}</text>
          </g>;
        })}

        {/* Pale diamond goal disk and subtle join line, matching the wooden reference. */}
        <path d="M360 286L434 360L360 434L286 360Z" fill="#110d09" opacity=".8" transform="translate(2 4)"/>
        <path d="M360 278L442 360L360 442L278 360Z" fill="#d9c397" stroke="#f1dfb9" strokeWidth="3"/>
        <path d="M360 289L431 360L360 431L289 360Z" fill="#e6d3a9" stroke="#ae8d5e" strokeWidth="2"/>
        <path d="M360 290V430" stroke="#b89a6b" strokeOpacity=".35" strokeWidth="1.3"/>
        <text x="360" y="357" textAnchor="middle" fontFamily="serif" fontSize="12" letterSpacing="2" fill="#634a2e">JACKAROO</text>
        <text x="360" y="374" textAnchor="middle" fontSize="8" fontWeight="800" letterSpacing="1.4" fill="#745a38">2 × 2</text>

        {/* Every track point is a real engine coordinate (four 19-cell arcs = 76). */}
        {locations.filter(item => item.location.kind === 'track').map(item => {
          const location = item.location as Extract<StoneLocation, { kind: 'track' }>;
          const point = item.point;
          const index = boardTrackIndex(location.section, location.position);
          const frame = RING_POINTS[index];
          const inward = { x: CENTER.x - point.x, y: CENTER.y - point.y };
          const length = Math.hypot(inward.x, inward.y) || 1;
          const label = { x: point.x + inward.x / length * 18, y: point.y + inward.y / length * 18 };
          const safe = location.position === 0;
          const highlighted = highlights.has(item.key);
          const occupant = state.stones.find(stone => sameLocation(stone.location, item.location));
          const numberRotation = Math.atan2(frame.ty, frame.tx) * 180 / Math.PI;
          const aria = `${PLAYER_LABELS[location.section]}، موقع ${location.position}${safe ? '، خانة أمان' : ''}`;
          return <g key={item.key} data-location={`track:${location.section}:${location.position}`} className={`board-cell track-cell ${safe ? 'safe-cell' : ''} ${highlighted ? 'is-legal' : ''}`} onClick={() => onPositionClick(item.location)} onKeyDown={event => activateCell(event, item.location)} role="button" tabIndex={0} aria-label={aria}>
            <circle cx={point.x + 1.6} cy={point.y + 2.5} r={safe ? 10 : 7.5} fill="#0d0906" opacity=".66" filter="url(#hole-shadow)"/>
            {safe ? <g transform={`translate(${point.x} ${point.y}) rotate(45)`}>
              <rect x="-9" y="-9" width="18" height="18" fill="#25180f" stroke="#e3c58e" strokeWidth="2.2"/>
              <rect x="-5" y="-5" width="10" height="10" fill={stoneColor(location.section)} stroke="#f2dfb8" strokeWidth="1"/>
            </g> : <circle cx={point.x} cy={point.y} r="6.9" fill="url(#ivory)" stroke="#aa895a" strokeWidth="1"/>}
            {!safe && <text x={label.x} y={label.y + 2} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${numberRotation} ${label.x} ${label.y})`} fontSize="9.5" fontFamily="IBM Plex Mono,monospace" fill="#dfc596" stroke="#2a1b10" strokeOpacity=".56" strokeWidth="2" paintOrder="stroke">{location.position}</text>}
            {current === location.section && safe && <rect x={point.x - 13} y={point.y - 13} width="26" height="26" transform={`rotate(45 ${point.x} ${point.y})`} fill="none" stroke="#fff0c5" strokeWidth="1.5"/>}
            {highlighted && <circle className="legal-pulse" cx={point.x} cy={point.y} r="13" fill="none" stroke="#fff3c6" strokeWidth="3"/>}
            {occupant && <g className={`moving-stone ${lastMove && (lastMove.stoneId === occupant.id || lastMove.captured.includes(occupant.id) || lastMove.cleared.includes(occupant.id)) ? 'stone-event' : ''}`} style={{ transform: `translate(${point.x}px, ${point.y}px)` }} aria-label={`حجر ${PLAYER_LABELS[occupant.owner]}`}>
              {pixelStone(occupant.owner)}
              <text x="0" y="3" textAnchor="middle" fontSize="6" fontWeight="900" fill={occupant.owner === 1 ? '#26302d' : '#fff3cf'}>{Number(occupant.id.split('-')[1]) + 1}</text>
              {occupant.id === selectedStone && <circle r="13" fill="none" stroke="#fff2c5" strokeWidth="2"/>}
            </g>}
          </g>;
        })}

        {/* Four exclusive, ordered finish lanes. Occupied and legal targets are engine-derived. */}
        {locations.filter(item => item.location.kind === 'finish').map(item => {
          const point = item.point;
          const owner = item.owner;
          const slot = item.slot!;
          const highlighted = highlights.has(item.key);
          const occupant = state.stones.find(stone => stone.location.kind === 'finish' && stone.location.owner === owner && stone.location.slot === slot);
          const aria = `مسار نهاية ${PLAYER_LABELS[owner]}، خانة ${slot + 1}`;
          return <g key={item.key} data-location={`finish:${owner}:${slot}`} className={`board-cell finish-cell ${highlighted ? 'is-legal' : ''}`} onClick={() => onPositionClick(item.location)} onKeyDown={event => activateCell(event, item.location)} role="button" tabIndex={0} aria-label={aria}>
            <rect x={point.x - 10} y={point.y - 10} width="20" height="20" rx="2" transform={`translate(2 3) rotate(45 ${point.x} ${point.y})`} fill="#140f0b" stroke="#d4b684" strokeWidth="1.3"/>
            <circle cx={point.x} cy={point.y} r="7.2" fill={occupant ? stoneColor(owner) : '#e6d4aa'} stroke="#9d7c4e" strokeWidth="1.2"/>
            {highlighted && <circle className="legal-pulse" cx={point.x} cy={point.y} r="13" fill="none" stroke="#fff0c5" strokeWidth="3"/>}
            {occupant && <g className="marble-on-finish" transform={`translate(${point.x} ${point.y})`}>{pixelStone(occupant.owner)}<text x="0" y="3" textAnchor="middle" fontSize="6" fontWeight="900" fill={occupant.owner === 1 ? '#26302d' : '#fff3cf'}>{Number(occupant.id.split('-')[1]) + 1}</text></g>}
            {selectedStone === occupant?.id && <circle cx={point.x} cy={point.y} r="12" fill="none" stroke="#fff2c5" strokeWidth="2"/>}
          </g>;
        })}

        <text x="357" y="52" textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono,monospace" fill="#ddc292">18  ·  17  ·  16</text>
      </svg>
      <div className="board-legend"><span><i className="legend-track"/>مسار 76 خانة</span><span><i className="legend-safe"/>خانات البداية/الأمان</span><span><i className="legend-legal"/>وجهة قانونية</span><span className="route-hint">الحركة مع عقارب الساعة</span></div>
    </div>
  );
}
