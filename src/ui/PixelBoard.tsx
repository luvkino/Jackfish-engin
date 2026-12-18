import { type KeyboardEvent } from 'react';
import { PLAYER_COLORS, PLAYER_LABELS, type GameState, type Move, type Player, type StoneLocation } from '../engine/types';
import { sameLocation } from '../engine/types';

type Point = { x: number; y: number };
type PixelBoardProps = {
  state: GameState;
  selectedStone: string;
  legalMoves: Move[];
  lastMove?: Move;
  winner?: 0 | 1;
  onPositionClick: (location: StoneLocation) => void;
};

const CENTER = 320;
const TRACK_EDGE = 246;
const SEATS = [0, 1, 2, 3] as Player[];
const squarePoint = (angle: number, scale = 1): Point => {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const radius = TRACK_EDGE * scale / Math.max(Math.abs(dx), Math.abs(dy));
  return { x: CENTER + dx * radius, y: CENTER + dy * radius };
};
/** Each engine section owns 19 cells: its safe/start square at 0 and track cells 1–18. */
export const boardTrackPoint = (section: Player, position: number): Point => {
  const angle = -Math.PI / 2 + (section + position / 19) * Math.PI / 2;
  return squarePoint(angle);
};
const finishPoint = (owner: Player, slot: number): Point => {
  const start = boardTrackPoint(owner, 17);
  const angle = -Math.PI / 4 + owner * Math.PI / 2;
  const end = { x: CENTER + Math.cos(angle) * 78, y: CENTER + Math.sin(angle) * 78 };
  const t = 0.19 + slot * 0.18;
  return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
};
const yardPoint = (owner: Player, index: number): Point => {
  const angle = -Math.PI / 4 + owner * Math.PI / 2;
  const center = { x: CENTER + Math.cos(angle) * 132, y: CENTER + Math.sin(angle) * 132 };
  const offsets = [{ x: -11, y: -11 }, { x: 11, y: -11 }, { x: -11, y: 11 }, { x: 11, y: 11 }];
  const offset = offsets[index];
  return { x: center.x + offset.x, y: center.y + offset.y };
};
const cellKey = (location: StoneLocation): string => {
  if (location.kind === 'yard') return 'yard';
  if (location.kind === 'safe') return `track:${location.owner}:0`;
  if (location.kind === 'track') return `track:${location.section}:${location.position}`;
  return `finish:${location.owner}:${location.slot}`;
};
const pixelStone = (color: string) => (
  <g className="pixel-stone-shape" shapeRendering="crispEdges">
    <rect x="-9" y="-7" width="19" height="17" fill="#070b11" transform="translate(3 3)" />
    <path d="M-8 -8h15v3h4v14H7v3H-8v-3h-4V-5h4z" fill={color} stroke="#111820" strokeWidth="2" />
    <path d="M-5 -5h8v3h-8zM-5 -2h3v6h-3z" fill="#fff" opacity=".72" />
    <path d="M4 4h7v4H4z" fill="#101720" opacity=".68" />
  </g>
);

export default function PixelBoard({ state, selectedStone, legalMoves, lastMove, winner, onPositionClick }: PixelBoardProps) {
  const locations: { key: string; location: StoneLocation; point: Point; owner?: Player; position?: number; slot?: number }[] = [];
  for (const section of SEATS) {
    for (let position = 0; position <= 18; position++) {
      const location: StoneLocation = { kind: 'track', section, position };
      locations.push({ key: `track:${section}:${position}`, location, point: boardTrackPoint(section, position), owner: section, position });
    }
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
  const route = SEATS.flatMap(section => Array.from({ length: 19 }, (_, position) => boardTrackPoint(section, position)));
  const routePath = `${route.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ')} Z`;
  const current = state.currentPlayer;
  const activateCell = (event: KeyboardEvent<SVGGElement>, location: StoneLocation) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPositionClick(location);
    }
  };

  return (
    <div className="pixel-board-frame">
      <div className="board-stamp board-stamp-nw">76 TRACK CELLS</div>
      <div className="board-stamp board-stamp-se">2 × 2 · 4 SEATS</div>
      <svg className="pixel-board" viewBox="0 0 640 640" role="img" aria-label="لوحة جاكارو بكسلية، 76 خانة ومسارات نهاية خاصة">
        <defs>
          <pattern id="pixel-felt" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill="#142720" />
            <rect width="8" height="8" fill="#192f28" />
            <rect x="8" y="8" width="8" height="8" fill="#192f28" />
            <rect x="7" y="7" width="2" height="2" fill="#284338" />
          </pattern>
          <pattern id="pixel-track" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="#d8cfad" />
            <rect width="4" height="4" fill="#f1e8c8" />
            <rect x="4" y="4" width="4" height="4" fill="#c5b991" />
          </pattern>
          <clipPath id="pixel-board-clip"><path d="M126 27h388l99 99v388l-99 99H126l-99-99V126z" /></clipPath>
        </defs>
        <path d="M126 27h388l99 99v388l-99 99H126l-99-99V126z" fill="#080d13" stroke="#05080d" strokeWidth="12" shapeRendering="crispEdges" />
        <path d="M126 33h388l93 93v388l-93 93H126l-93-93V126z" fill="url(#pixel-felt)" stroke="#53604c" strokeWidth="5" shapeRendering="crispEdges" />
        <g clipPath="url(#pixel-board-clip)" opacity=".52">
          {Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${82 + i * 28} 55v530`} stroke={i % 2 ? '#263b31' : '#20352c'} strokeWidth="2" />)}
        </g>
        <path d={routePath} fill="none" stroke="#0a1215" strokeWidth="42" strokeLinejoin="miter" />
        <path d={routePath} fill="none" stroke="#697258" strokeWidth="34" strokeLinejoin="miter" />
        <path d={routePath} fill="none" stroke="#b0a786" strokeWidth="26" strokeLinejoin="miter" strokeDasharray="3 2" />
        {SEATS.map(owner => {
          const points = Array.from({ length: 4 }, (_, slot) => finishPoint(owner, slot));
          const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
          return <g key={`lane-track-${owner}`}><path d={path} fill="none" stroke="#0b1314" strokeWidth="18" /><path d={path} fill="none" stroke={PLAYER_COLORS[owner]} strokeWidth="12" strokeDasharray="2 2" opacity=".9" /></g>;
        })}

        {locations.filter(item => item.key.startsWith('finish:')).map(item => {
          const point = item.point;
          const owner = item.owner!;
          const highlighted = highlights.has(item.key);
          const occupied = state.stones.some(stone => stone.location.kind === 'finish' && stone.location.owner === owner && stone.location.slot === item.slot);
          return (
            <g key={item.key} className={`board-cell finish-cell ${highlighted ? 'is-legal' : ''}`} onClick={() => onPositionClick(item.location)} onKeyDown={event => activateCell(event, item.location)} role="button" tabIndex={0} aria-label={`مسار نهاية ${PLAYER_LABELS[owner]}، خانة ${(item.slot ?? 0) + 1}`}>
              <rect x={point.x - 11} y={point.y - 11} width="23" height="23" fill="#080d13" transform="translate(3 3)" />
              <rect x={point.x - 11} y={point.y - 11} width="23" height="23" fill={occupied ? PLAYER_COLORS[owner] : '#20352e'} stroke={highlighted ? '#fff3b0' : PLAYER_COLORS[owner]} strokeWidth="3" shapeRendering="crispEdges" />
              <rect x={point.x - 6} y={point.y - 6} width="11" height="11" fill={occupied ? '#fff0b3' : '#95a18c'} opacity=".75" shapeRendering="crispEdges" />
              <text x={point.x} y={point.y + 4} textAnchor="middle" fontSize="10" fontWeight="900" fill="#10151a">{(item.slot ?? 0) + 1}</text>
              {highlighted && <rect className="legal-pulse" x={point.x - 15} y={point.y - 15} width="31" height="31" fill="none" stroke="#fff2a1" strokeWidth="3" shapeRendering="crispEdges" />}
            </g>
          );
        })}

        {locations.filter(item => item.key.startsWith('track:')).map(item => {
          const point = item.point;
          const owner = item.owner!;
          const position = item.position!;
          const highlighted = highlights.has(item.key);
          const occupant = state.stones.find(stone => sameLocation(stone.location, item.location));
          const safe = position === 0;
          const playerTurn = current === owner;
          return (
            <g key={item.key} className={`board-cell track-cell ${safe ? 'safe-cell' : ''} ${highlighted ? 'is-legal' : ''}`} onClick={() => onPositionClick(item.location)} onKeyDown={event => activateCell(event, item.location)} role="button" tabIndex={0} aria-label={`${PLAYER_LABELS[owner]}، موقع ${position}`}>
              <rect x={point.x - 10} y={point.y - 10} width="21" height="21" fill="#071014" transform="translate(3 3)" />
              <rect x={point.x - 10} y={point.y - 10} width="21" height="21" fill={safe ? '#dfc56d' : 'url(#pixel-track)'} stroke={highlighted ? '#fff4b6' : safe ? PLAYER_COLORS[owner] : '#28302a'} strokeWidth={safe || highlighted ? 3 : 2} shapeRendering="crispEdges" />
              {safe && <path d={`M${point.x - 5} ${point.y}h10M${point.x} ${point.y - 5}v10`} stroke="#463817" strokeWidth="2" shapeRendering="crispEdges" />}
              {!safe && <text x={point.x} y={point.y + 3} textAnchor="middle" fontSize="7" fontWeight="800" fill="#424437">{position}</text>}
              {playerTurn && position === 0 && <rect x={point.x - 14} y={point.y - 14} width="29" height="29" fill="none" stroke={PLAYER_COLORS[owner]} strokeWidth="2" shapeRendering="crispEdges" />}
              {highlighted && <rect className="legal-pulse" x={point.x - 15} y={point.y - 15} width="31" height="31" fill="none" stroke="#fff2a1" strokeWidth="3" shapeRendering="crispEdges" />}
              {occupant && <g className={`moving-stone ${lastMove && (lastMove.stoneId === occupant.id || lastMove.captured.includes(occupant.id) || lastMove.cleared.includes(occupant.id)) ? 'stone-event' : ''}`} style={{ transform: `translate(${point.x}px, ${point.y}px)` }} aria-label={`حجر ${PLAYER_LABELS[occupant.owner]}`}>
                <g className="stone-pixel" transform="translate(0 -1)">{pixelStone(PLAYER_COLORS[occupant.owner])}<text x="0" y="3" textAnchor="middle" fontSize="6" fontWeight="900" fill="#121820">{Number(occupant.id.split('-')[1]) + 1}</text></g>
                {occupant.id === selectedStone && <rect x="-13" y="-13" width="27" height="27" fill="none" stroke="#fff5c0" strokeWidth="2" shapeRendering="crispEdges" />}
              </g>}
            </g>
          );
        })}

        {SEATS.map(owner => {
          const angle = -Math.PI / 4 + owner * Math.PI / 2;
          const center = { x: CENTER + Math.cos(angle) * 132, y: CENTER + Math.sin(angle) * 132 };
          const yardStones = state.stones.filter(stone => stone.owner === owner && stone.location.kind === 'yard');
          return (
            <g key={`player-base-${owner}`} className={`home-area home-${owner}`}>
              <path d={`M${center.x - 35} ${center.y - 28}h70v56h-70z`} fill="#0b1214" stroke={PLAYER_COLORS[owner]} strokeWidth="3" shapeRendering="crispEdges" />
              <path d={`M${center.x - 29} ${center.y - 22}h58v44h-58z`} fill="#182421" stroke="#68725a" strokeWidth="2" shapeRendering="crispEdges" />
              <text x={center.x} y={center.y - 7} textAnchor="middle" fontSize="8" fontWeight="900" fill={PLAYER_COLORS[owner]}>{['RED', 'BLUE', 'GREEN', 'BLACK'][owner]}</text>
              {Array.from({ length: 4 }, (_, index) => {
                const point = yardPoint(owner, index);
                const stone = yardStones[index];
                return <g key={`${owner}-yard-${index}`} transform={`translate(${point.x} ${point.y})`} className="yard-slot" aria-label={`قاعدة ${PLAYER_LABELS[owner]}، حجر ${index + 1}`}>
                  <rect x="-7" y="-7" width="15" height="15" fill="#080d10" stroke="#69715d" strokeWidth="2" shapeRendering="crispEdges" />
                  {stone && <g className="yard-stone">{pixelStone(PLAYER_COLORS[owner])}<text x="0" y="3" textAnchor="middle" fontSize="6" fontWeight="900" fill="#121820">{index + 1}</text></g>}
                </g>;
              })}
            </g>
          );
        })}

        <path d="M281 288h78v5h5v64h-5v5h-78v-5h-5v-64h5z" fill="#070c11" stroke="#080d10" strokeWidth="4" shapeRendering="crispEdges" />
        <path d="M289 296h62v5h5v48h-5v5h-62v-5h-5v-48h5z" fill="#dfc66e" stroke="#fff0ae" strokeWidth="2" shapeRendering="crispEdges" />
        <text x="320" y="320" textAnchor="middle" fontSize={winner === undefined ? 13 : 9} fontWeight="900" fill="#17211b">{winner === undefined ? '2 × 2' : `فاز الفريق ${winner + 1}`}</text>
        <text x="320" y="337" textAnchor="middle" fontSize="7" fontWeight="900" fill="#27372b">{winner === undefined ? 'TEAM PLAY' : 'MATCH COMPLETE'}</text>
      </svg>
      <div className="board-legend"><span><i className="legend-track"/>مسار الحركة</span><span><i className="legend-safe"/>أمان اللاعب</span><span><i className="legend-legal"/>نقلة قانونية</span></div>
    </div>
  );
}
