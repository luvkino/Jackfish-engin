import { applyMove, legalMoves } from './rules';
import { CARD_RANKS, TEAMS, cardInstanceId, cardRank, cloneState, createCardInstance, initialState, type CardEntry, type CardRank, type GameState, type Move, type Player, type RuleConfig, type Team } from './types';
export interface KoushState {
 consecutiveNoFaceCard:Record<Player,number>;
 /** Fresh qualifying distributions required before the same player may declare again. */
 noFaceCardBatchesSinceDeclaration:Record<Player,number>;
}
export const initialKoush=():KoushState=>({consecutiveNoFaceCard:{0:0,1:0,2:0,3:0},noFaceCardBatchesSinceDeclaration:{0:0,1:0,2:0,3:0}});
export function updateKoush(k:KoushState,state:GameState,player:Player,received:CardRank[]):{state:KoushState;canDeclare:boolean} {
 const next={consecutiveNoFaceCard:{...k.consecutiveNoFaceCard},noFaceCardBatchesSinceDeclaration:{...k.noFaceCardBatchesSinceDeclaration}};const hasAceKing=received.some(c=>c==='A'||c==='K');
 if(hasAceKing){next.consecutiveNoFaceCard[player]=0;next.noFaceCardBatchesSinceDeclaration[player]=0;}
 else{next.consecutiveNoFaceCard[player]+=1;next.noFaceCardBatchesSinceDeclaration[player]+=1;}
 const hasPlantedStone=state.stones.some(s=>s.owner===player&&s.location.kind!=='yard');
 return {state:next,canDeclare:!hasAceKing&&next.consecutiveNoFaceCard[player]>=3&&next.noFaceCardBatchesSinceDeclaration[player]>=3&&!hasPlantedStone};
}
export function resetKoushOnPlant(k:KoushState,player:Player):KoushState {return {consecutiveNoFaceCard:{...k.consecutiveNoFaceCard,[player]:0},noFaceCardBatchesSinceDeclaration:{...k.noFaceCardBatchesSinceDeclaration,[player]:0}};}
export function applyKoushMove(k:KoushState,move:Pick<Move,'kind'|'actor'>):KoushState {return move.kind==='plant'?resetKoushOnPlant(k,move.actor):k;}
export function declareKoush(k:KoushState,state:GameState,player:Player):KoushState {
 if(k.consecutiveNoFaceCard[player]<3||state.stones.some(s=>s.owner===player&&s.location.kind!=='yard'))throw new Error('Player is not eligible to declare Koush');
 return {consecutiveNoFaceCard:{...k.consecutiveNoFaceCard},noFaceCardBatchesSinceDeclaration:{...k.noFaceCardBatchesSinceDeclaration,[player]:0}};
}
export function firstPlayerAfterDealer(dealer:Player):Player{return ((dealer+3)%4) as Player;}
export function dealOrder(dealer:Player):{batch:0|1|2;size:4|5;players:Player[]}[] {
 const first=firstPlayerAfterDealer(dealer);const ccw=[first,((first+3)%4) as Player,((first+2)%4) as Player,((first+1)%4) as Player];
 return ([0,1,2] as const).map(batch=>({batch,size:batch===2?5:4,players:[...ccw]}));
}
export function restartRemainingDeals(dealer:Player,completedBatch:0|1|2):{dealer:Player;startingPlayer:Player;deals:ReturnType<typeof dealOrder>} {
 const firstBatch=completedBatch===2?0:completedBatch+1;
 return {dealer,startingPlayer:firstPlayerAfterDealer(dealer),deals:dealOrder(dealer).slice(firstBatch)};
}
export function declareKoushAndRestart(k:KoushState,state:GameState,player:Player,dealer:Player,completedBatch:0|1|2) {
 return {state:declareKoush(k,state,player),restart:restartRemainingDeals(dealer,completedBatch)};
}
export function rotateDealer(dealer:Player):Player{return ((dealer+3)%4) as Player;}
export function teamHasWon(state:GameState,team:Team):boolean {const members=state.stones.filter(s=>TEAMS[s.owner]===team);return members.length===8&&members.every(s=>s.location.kind==='finish'&&s.location.owner===s.owner);}
export function winningTeam(state:GameState):Team|undefined {if(teamHasWon(state,0))return 0;if(teamHasWon(state,1))return 1;return undefined;}
export function shuffle<T>(items:T[],random=Math.random):T[]{const out=[...items];for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
export function newDeck():CardRank[]{return CARD_RANKS.flatMap(rank=>Array.from({length:4},()=>rank));}
function identifyDeck(ranks:CardRank[],generation:string):CardEntry[]{return ranks.map((rank,index)=>createCardInstance(rank,`${generation}-card-${index}`));}

export type MatchPhase='playing'|'koush'|'complete';
export interface MatchState {
 game:GameState; dealer:Player; batch:0|1|2; deck:CardEntry[]; koush:KoushState;
 phase:MatchPhase; eligibleToDeclare:Player[]; lastDealt:Player[]; cycle:number; dealing:boolean;
}
function completeIfWon(match:MatchState):MatchState {
 return winningTeam(match.game)===undefined?match:{...match,phase:'complete',eligibleToDeclare:[]};
}
/** Starts a match with a uniformly randomized initial dealer and immediately deals batch one. */
export function startMatch(random=Math.random):MatchState {
 const dealer=Math.min(3,Math.floor(random()*4)) as Player;
 const match:MatchState={game:initialState(),dealer,batch:0,deck:shuffle(identifyDeck(newDeck(),'cycle-1-turn-0'),random),koush:initialKoush(),phase:'playing',eligibleToDeclare:[],lastDealt:[],cycle:1,dealing:true};
 return dealBatch(match);
}
function emptyHands(game:GameState):void {game.hands={0:[],1:[],2:[],3:[]};}
function resetDeckHistory(game:GameState):void {game.playedCards=[];game.playedCardIds=[];game.playedBy={0:[],1:[],2:[],3:[]};game.unknownPlayedBy={0:0,1:0,2:0,3:0};}
function skipEmptyHandTurns(game:GameState):void {for(let step=0;step<4&&game.hands[game.currentPlayer].length===0;step++)game.currentPlayer=((game.currentPlayer+1)%4) as Player;}
function dealBatch(source:MatchState):MatchState {
 const match={...source,game:cloneState(source.game),deck:[...source.deck],koush:{consecutiveNoFaceCard:{...source.koush.consecutiveNoFaceCard},noFaceCardBatchesSinceDeclaration:{...source.koush.noFaceCardBatchesSinceDeclaration}},eligibleToDeclare:[] as Player[],lastDealt:[] as Player[],dealing:true};
 // A Koush restart or exhausted schedule begins from a freshly shuffled, full deck.
 emptyHands(match.game);
 const schedule=dealOrder(match.dealer)[match.batch];const received:Record<Player,CardRank[]>={0:[] as CardRank[],1:[] as CardRank[],2:[] as CardRank[],3:[] as CardRank[]};
 for(let n=0;n<schedule.size;n++)for(const player of schedule.players){const card=match.deck.pop();if(!card)throw new Error('Deck exhausted during deal');match.game.hands[player].push(card);received[player].push(cardRank(card));match.lastDealt.push(player);}
 for(const p of [0,1,2,3] as Player[]){const result=updateKoush(match.koush,match.game,p,received[p]);match.koush=result.state;if(result.canDeclare)match.eligibleToDeclare.push(p);}
 match.game.currentPlayer=firstPlayerAfterDealer(match.dealer);match.phase=match.eligibleToDeclare.length?'koush':'playing';match.dealing=false;return match;
}
function startNextCycle(match:MatchState,random=Math.random):MatchState {
 const nextCycle=match.cycle+1;const next={...match,game:cloneState(match.game),dealer:rotateDealer(match.dealer),batch:0 as const,deck:shuffle(identifyDeck(newDeck(),`cycle-${nextCycle}-turn-${match.game.turn}`),random),cycle:nextCycle,eligibleToDeclare:[],lastDealt:[]};
 resetDeckHistory(next.game);return dealBatch(next);
}
/** Complete an entire empty-hand batch before advancing the fixed 4/4/5 schedule. */
export function advanceDeal(match:MatchState,random=Math.random):MatchState {
 if(match.phase==='complete')throw new Error('Match is complete');
 const completed=completeIfWon(match);if(completed.phase==='complete')return completed;
 if(match.phase==='koush')throw new Error('Resolve the Koush declaration window before continuing');
 if(([0,1,2,3] as Player[]).some(p=>match.game.hands[p].length))throw new Error('All hands must be empty before the next deal');
 if(match.batch<2)return dealBatch({...match,batch:(match.batch+1) as 1|2});
 return startNextCycle(match,random);
}
export function applyMatchMove(match:MatchState,move:Move,random=Math.random,config:RuleConfig={}):MatchState {
 if(match.phase!=='playing')throw new Error('Match is not accepting a move');
 if(move.actor!==match.game.currentPlayer)throw new Error('Move actor is not current player');
 const verified=legalMoves(match.game,move.actor,config).find(m=>m.id===move.id);if(!verified)throw new Error('Move is not legal in the current match state');
 const next=completeIfWon({...match,game:applyMove(match.game,verified,random),koush:applyKoushMove(match.koush,verified),lastDealt:[]});
 if(next.phase==='complete')return next;
 if(([0,1,2,3] as Player[]).every(p=>next.game.hands[p].length===0))return advanceDeal(next,random);
 skipEmptyHandTurns(next.game);return next;
}
/** A player may discard a selected card only when the current hand has no legal move. */
export function discardUnplayableCard(match:MatchState,card:CardRank,random=Math.random,cardId?:string):MatchState {
 if(match.phase!=='playing')throw new Error('Match is not accepting a discard');const actor=match.game.currentPlayer;
 const cardIndex=cardId?match.game.hands[actor].findIndex(entry=>cardInstanceId(entry)===cardId):match.game.hands[actor].findIndex(entry=>cardRank(entry)===card);if(cardIndex<0||cardRank(match.game.hands[actor][cardIndex])!==card)throw new Error('Card is not in current player hand');
 if(legalMoves(match.game,actor).length)throw new Error('Current player has a legal move and cannot discard');
 const selectedCardId=cardInstanceId(match.game.hands[actor][cardIndex]);const move:Move={id:`${card}:discard:${actor}:${match.game.turn}:${selectedCardId??'legacy'}`,card,cardId:selectedCardId,kind:'discard',actor,path:[],captured:[],cleared:[],distance:0,note:'لا توجد نقلة قانونية لهذه البطاقة؛ تم التخلص منها.'};
 const next=completeIfWon({...match,game:applyMove(match.game,move,random),lastDealt:[]});
 if(next.phase==='complete')return next;
 if(([0,1,2,3] as Player[]).every(p=>next.game.hands[p].length===0))return advanceDeal(next,random);skipEmptyHandTurns(next.game);return next;
}
/** A single eligible player may declare in each post-deal window; Koush reshuffles a full deck. */
export function declareMatchKoush(match:MatchState,player:Player,random=Math.random):MatchState {
 if(match.phase!=='koush'||!match.eligibleToDeclare.includes(player))throw new Error('Player is not eligible in this Koush window');
 const koush=declareKoush(match.koush,match.game,player);const next={...match,game:cloneState(match.game),koush,deck:[] as CardEntry[],eligibleToDeclare:[] as Player[],lastDealt:[] as Player[],dealing:true};
 emptyHands(next.game);resetDeckHistory(next.game);
 // Restart only later scheduled batches, except after batch three when the same dealer starts a fresh cycle.
 const restart=restartRemainingDeals(next.dealer,match.batch);next.batch=restart.deals[0].batch;
 if(match.batch===2)next.cycle=match.cycle+1;
 next.deck=shuffle(identifyDeck(newDeck(),`cycle-${next.cycle}-turn-${match.game.turn}`),random);
 next.game.currentPlayer=restart.startingPlayer;return dealBatch(next);
}
/** Skip declaration to resume play, if no eligible player chooses Koush. */
export function continueAfterKoushWindow(match:MatchState):MatchState {
 if(match.phase!=='koush')throw new Error('No Koush declaration window is active');return {...match,phase:'playing',eligibleToDeclare:[]};
}
