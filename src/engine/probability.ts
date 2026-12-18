import { CARD_RANKS, cardRank, type CardEntry, type CardRank, type Player } from './types';
export interface HiddenCardEstimate { unseen:number; byRank:Record<CardRank,{count:number;probabilityBySeat:Record<Player,number>}>; }
/** Hypergeometric probability based only on the player's hand, explicitly revealed discards and hand sizes. */
export function estimateHiddenCards(myHand:CardEntry[],revealed:CardRank[],opponentHandSizes:Record<Player,number>,myPlayer:Player,unknownRemoved=0):HiddenCardEstimate {
 const counts=Object.fromEntries(CARD_RANKS.map(r=>[r,4])) as Record<CardRank,number>;
 for(const card of [...myHand.map(cardRank),...revealed])counts[card]=Math.max(0,counts[card]-1);
 const knownUnseen=Object.values(counts).reduce((a,b)=>a+b,0);const unseen=Math.max(0,knownUnseen-unknownRemoved);
 if(unknownRemoved>0&&knownUnseen>0)for(const rank of CARD_RANKS)counts[rank]*=unseen/knownUnseen;
 const byRank={} as HiddenCardEstimate['byRank'];
 for(const rank of CARD_RANKS){const count=counts[rank];const probabilityBySeat={} as Record<Player,number>;
  for(const player of [0,1,2,3] as Player[]){if(player===myPlayer){probabilityBySeat[player]=0;continue;}const n=Math.max(0,opponentHandSizes[player]);
   probabilityBySeat[player]=unseen===0||n===0?0:1-noRankProbability(unseen,count,n);
  }
  byRank[rank]={count,probabilityBySeat};
 }
 return {unseen,byRank};
}
function noRankProbability(unseen:number,count:number,handSize:number):number {if(handSize<=0||count<=0)return 1;if(handSize>unseen||count>=unseen)return 0;if(Number.isInteger(count))return choose(unseen-count,handSize)/choose(unseen,handSize);let no=1;for(let i=0;i<Math.min(handSize,unseen);i++)no*=Math.max(0,(unseen-count-i)/(unseen-i));return no;}
function choose(n:number,k:number):number {if(k<0||n<k)return 0;if(k===0)return 1;k=Math.min(k,n-k);let v=1;for(let i=1;i<=k;i++)v=v*(n-k+i)/i;return v;}
