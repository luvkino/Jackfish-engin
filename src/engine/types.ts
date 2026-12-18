export type Player = 0 | 1 | 2 | 3;
export type Team = 0 | 1;
export type CardRank = 'A' | 'K' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q';
export interface CardInstance { id: string; rank: CardRank }
export type CardEntry = CardRank | CardInstance;
export const cardRank = (card: CardEntry): CardRank => typeof card === 'string' ? card : card.rank;
export const cardInstanceId = (card: CardEntry): string | undefined => typeof card === 'string' ? undefined : card.id;
export const createCardInstance = (rank: CardRank, id: string): CardInstance => ({ id, rank });
export type StoneLocation = { kind: 'yard' } | { kind: 'track'; section: Player; position: number } | { kind: 'safe'; owner: Player } | { kind: 'finish'; owner: Player; slot: number };
export interface Stone { id: string; owner: Player; location: StoneLocation }
export interface GameState { stones: Stone[]; hands: Record<Player, CardEntry[]>; currentPlayer: Player; playedCards: CardRank[]; playedCardIds: string[]; playedBy: Record<Player,CardRank[]>; unknownPlayedBy: Record<Player,number>; turn: number; }
export interface RuleConfig {
  /** True when opponents' arrays are intentionally not populated; records a random burn without revealing its rank. */
  hiddenHands?: boolean;
}
export type MoveKind = 'plant' | 'move' | 'clear13' | 'burn' | 'burnBlocked' | 'split7' | 'swap' | 'discard';
export interface MoveSegment { stoneId:string; from:StoneLocation; to:StoneLocation; path:StoneLocation[]; distance:number; captured:string[]; }
export interface Move {
  id: string; card: CardRank; cardId?: string; kind: MoveKind; actor: Player; stoneId?: string; from?: StoneLocation; to?: StoneLocation;
  path: StoneLocation[]; captured: string[]; cleared: string[]; distance: number; note: string; burnRank?: CardRank; burnTarget?: Player; hiddenBurn?: boolean; swapStoneId?: string; swapFrom?: StoneLocation; swapTo?: StoneLocation; segments?: MoveSegment[];
}
export const TEAMS: Record<Player, Team> = { 0: 0, 1: 1, 2: 0, 3: 1 };
export const PLAYER_LABELS = ['الأحمر', 'الأزرق', 'الأخضر', 'الأسود'] as const;
export const CARD_RANKS: CardRank[] = ['A','K','2','3','4','5','6','7','8','9','10','J','Q'];
export const CARD_LABELS: Record<CardRank,string> = {A:'آس',K:'ملك','2':'٢','3':'٣','4':'٤','5':'٥','6':'٦','7':'٧','8':'٨','9':'٩','10':'١٠',J:'ولد',Q:'بنت'};
export const PLAYER_COLORS = ['#ef5c5c','#54a9ff','#4bd6ad','#c9cdd5'] as const;
export const initialState = (): GameState => ({
  stones: ([0,1,2,3] as Player[]).flatMap(owner => Array.from({length:4},(_,i)=>({id:`${owner}-${i}`,owner,location:{kind:'yard' as const}}))),
  hands: {0:[],1:[],2:[],3:[]}, currentPlayer:0, playedCards:[], playedCardIds:[], playedBy:{0:[],1:[],2:[],3:[]}, unknownPlayedBy:{0:0,1:0,2:0,3:0}, turn:0
});
export const cloneState = (state: GameState): GameState => ({...state, stones:state.stones.map(s=>({...s,location:{...s.location}})),hands:{0:state.hands[0].map(card=>typeof card==='string'?card:{...card}),1:state.hands[1].map(card=>typeof card==='string'?card:{...card}),2:state.hands[2].map(card=>typeof card==='string'?card:{...card}),3:state.hands[3].map(card=>typeof card==='string'?card:{...card})},playedCards:[...state.playedCards],playedCardIds:[...state.playedCardIds],playedBy:{0:[...state.playedBy[0]],1:[...state.playedBy[1]],2:[...state.playedBy[2]],3:[...state.playedBy[3]]},unknownPlayedBy:{...state.unknownPlayedBy}});
export const sameLocation = (a: StoneLocation,b: StoneLocation): boolean => {
 if(a.kind==='yard'||b.kind==='yard')return a.kind==='yard'&&b.kind==='yard';
 const trackCell=(location:StoneLocation):{section:Player;position:number}|undefined=>location.kind==='track'?{section:location.section,position:location.position}:location.kind==='safe'?{section:location.owner,position:0}:undefined;
 const aTrack=trackCell(a),bTrack=trackCell(b);
 if(aTrack||bTrack)return !!aTrack&&!!bTrack&&aTrack.section===bTrack.section&&aTrack.position===bTrack.position;
 return a.kind==='finish'&&b.kind==='finish'&&a.owner===b.owner&&a.slot===b.slot;
};
export const isSafeLocation = (l: StoneLocation): boolean => l.kind==='safe' || (l.kind==='track'&&l.position===0);
