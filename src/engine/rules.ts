import { cardInstanceId, cardRank, cloneState, isSafeLocation, sameLocation, type CardRank, type GameState, type Move, type MoveSegment, type Player, type RuleConfig, type Stone, type StoneLocation } from './types';

/** Clockwise route contains all 76 cells: positions 0..18 in each of four sections. Safe cells are stoppable but protected. */
export const nextTrackCell = (section: Player, position: number, direction: 1|-1): Extract<StoneLocation,{kind:'track'}> => {
  let s=section, p=position+direction;
  if(p>18){s=((section+1)%4) as Player;p=0;}
  if(p<0){s=((section+3)%4) as Player;p=18;}
  return {kind:'track',section:s,position:p};
};
const locationKey = (l:StoneLocation) => l.kind==='track'?`t${l.section}:${l.position}`:l.kind==='safe'?`t${l.owner}:0`:l.kind==='finish'?`f:${l.slot}`:'yard';
const movePath = (from:StoneLocation,distance:number,direction:1|-1,owner:Player):StoneLocation[] => {
  if(from.kind==='yard')return [];
  if(from.kind==='finish'&&from.owner!==owner)return [];
  const out:StoneLocation[]=[];let at:StoneLocation=from.kind==='safe'?{kind:'track',section:from.owner,position:0}:from;
  for(let i=0;i<distance;i++){
    if(at.kind==='finish'){
      // Finish occupants may be jumped over, but every destination must be a legal lane slot.
      if(direction!==1||at.slot>=3)return [];
      at={kind:'finish',owner,slot:at.slot+1};
    }else if(direction===1&&at.section===owner&&at.position===17){
      at={kind:'finish',owner,slot:0};
    }else at=nextTrackCell(at.section,at.position,direction);
    out.push(at);
  }
  return out;
};
const occupancy = (stones:Stone[],loc:StoneLocation) => stones.filter(s=>s.location.kind!=='yard'&&sameLocation(s.location,loc));
const canOccupy = (state:GameState,destination:StoneLocation,stone:Stone) => {
  if(destination.kind==='track'&&destination.position===0){
    // Any player may stop on an empty safe square; occupied safe squares cannot be entered by movement.
    return occupancy(state.stones,destination).filter(s=>s.id!==stone.id).length===0;
  }
  if(destination.kind==='finish')return destination.owner===stone.owner&&destination.slot>=0&&destination.slot<4&&occupancy(state.stones,destination).every(s=>s.id===stone.id); // Private finish slots must be empty to land.
  const occupants=occupancy(state.stones,destination).filter(s=>s.id!==stone.id);
  if(isSafeLocation(destination))return occupants.length===0;
  return true; // Landing on any occupied ordinary cell captures that stone, even a partner or self-stone.
};
const movementSegment=(state:GameState,stone:Stone,distance:number):MoveSegment|undefined=>{
  if(stone.location.kind!=='track'&&stone.location.kind!=='finish'&&stone.location.kind!=='safe')return undefined;
  const path=movePath(stone.location,distance,1,stone.owner);if(path.length!==distance)return undefined;
  if(stone.location.kind!=='finish'&&path.slice(0,-1).some(loc=>loc.kind==='finish'&&occupancy(state.stones,loc).some(s=>s.id!==stone.id)))return undefined;
  const to=path[path.length-1];if(!canOccupy(state,to,stone))return undefined;
  const captured=to.kind==='finish'?[]:occupancy(state.stones,to).filter(s=>s.id!==stone.id&&!isSafeLocation(to)).map(s=>s.id);
  return {stoneId:stone.id,from:stone.location,to,path,distance,captured};
};
const applySegment=(state:GameState,segment:MoveSegment):void=>{
  for(const victim of state.stones.filter(s=>segment.captured.includes(s.id)))victim.location={kind:'yard'};
  const moving=state.stones.find(s=>s.id===segment.stoneId);if(moving)moving.location={...segment.to};
};
const makeId=(card:CardRank,kind:string,stone:string|undefined,to:StoneLocation|undefined,d:number,extra='',cardId?:string)=>`${card}:${kind}:${stone??''}:${to?locationKey(to):''}:${d}:${extra}:card=${cardId??'legacy'}`;

export const seatImmediatelyRight = (player:Player):Player => ((player+3)%4) as Player;

export function legalMoves(state:GameState, actor:Player=state.currentPlayer, config:RuleConfig={}):Move[] {
  const moves:Move[]=[];const hand=state.hands[actor];
  const addPlant=(card:CardRank,cardId?:string)=>{
    for(const stone of state.stones.filter(s=>s.owner===actor&&s.location.kind==='yard')){
      const to:StoneLocation={kind:'track',section:actor,position:0};
      // Owner planting is the confirmed exception: it removes any existing occupant of their safe square.
      const captured=occupancy(state.stones,to).filter(s=>s.id!==stone.id).map(s=>s.id);
      moves.push({id:makeId(card,'plant',stone.id,to,0,'',cardId),card,cardId,kind:'plant',actor,stoneId:stone.id,from:stone.location,to,path:[],captured,cleared:[],distance:0,note:captured.length?'زرع حجر على مربع الأمان وإخراج شاغله.':'زرع حجر على مربع الأمان.'});
    }
  };
  const jackEligible=(stone:Stone)=>{
    if(stone.location.kind==='safe')return stone.owner===actor&&stone.location.owner===actor;
    if(stone.location.kind==='track'&&stone.location.position===0)return stone.owner===actor&&stone.location.section===actor;
    return true;
  };
  for(const cardEntry of hand){
    const card=cardRank(cardEntry),cardId=cardInstanceId(cardEntry);
    let blockedSafeEntry=false;
    if(card==='A'||card==='K')addPlant(card,cardId);
    if(card==='J'){
      const eligible=state.stones.filter(jackEligible);
      for(let i=0;i<eligible.length;i++)for(let j=i+1;j<eligible.length;j++){
        const first=eligible[i],second=eligible[j];if(sameLocation(first.location,second.location))continue;
        // Exchanging positions cannot place either stone in another owner's private finish lane.
        if(first.location.kind==='finish'&&first.location.owner!==second.owner)continue;
        if(second.location.kind==='finish'&&second.location.owner!==first.owner)continue;
        const detail=`${second.id}:${locationKey(second.location)}`;
        moves.push({id:makeId(card,'swap',first.id,second.location,0,detail,cardId),card,cardId,kind:'swap',actor,stoneId:first.id,from:first.location,to:second.location,swapStoneId:second.id,swapFrom:second.location,swapTo:first.location,path:[],captured:[],cleared:[],distance:0,note:`تبديل موضعي الحجرين ${first.id} و${second.id} دون إخراج أيٍّ منهما.`});
      }
    }
    if(card==='7'){
      const available=state.stones.filter(s=>s.owner===actor&&(s.location.kind==='track'||s.location.kind==='finish'||s.location.kind==='safe'));
      for(const first of available)for(const second of available){if(first.id===second.id)continue;
        for(let firstDistance=1;firstDistance<=6;firstDistance++){
          const firstSegment=movementSegment(state,first,firstDistance);if(!firstSegment)continue;
          const afterFirst=cloneState(state);applySegment(afterFirst,firstSegment);
          const secondStone=afterFirst.stones.find(s=>s.id===second.id);if(!secondStone)continue;
          const secondSegment=movementSegment(afterFirst,secondStone,7-firstDistance);if(!secondSegment)continue;
          const segments=[firstSegment,secondSegment];const captured=Array.from(new Set(segments.flatMap(x=>x.captured)));
          const detail=`${first.id}:${firstDistance}:${locationKey(firstSegment.to)}:${second.id}:${7-firstDistance}:${locationKey(secondSegment.to)}`;
          moves.push({id:makeId(card,'split7',first.id,firstSegment.to,7,detail,cardId),card,cardId,kind:'split7',actor,path:segments.flatMap(x=>x.path),captured,cleared:[],distance:7,segments,note:`تقسيم ٧ بين حجرين: ${firstDistance} و${7-firstDistance}؛ كل حركة قانونية.`});
        }
      }
    }
    if(card==='10'){
      const target=seatImmediatelyRight(actor);
      if(config.hiddenHands){if(state.playedBy[target].length+state.unknownPlayedBy[target]<13)moves.push({id:makeId(card,'burn',undefined,undefined,0,`${target}:random-hidden`,cardId),card,cardId,kind:'burn',actor,path:[],captured:[],cleared:[],distance:0,burnTarget:target,hiddenBurn:true,note:`يحرق لاعب ١٠ بطاقة عشوائية من يد اللاعب ${target}؛ رتبتها مخفية.`});}
      else if(state.hands[target].length>0)moves.push({id:makeId(card,'burn',undefined,undefined,0,`${target}:random`,cardId),card,cardId,kind:'burn',actor,path:[],captured:[],cleared:[],distance:0,burnTarget:target,note:`يحرق لاعب ١٠ بطاقة عشوائية من يد اللاعب ${target}.`});
    }
    const distances: Array<{d:number;kind:'move'|'clear13';dir:1|-1}> = card==='A'?[{d:1,kind:'move',dir:1},{d:11,kind:'move',dir:1}]:card==='K'?[{d:13,kind:'clear13',dir:1}]:card==='4'?[{d:4,kind:'move',dir:-1}]:card==='5'?[{d:5,kind:'move',dir:1}]:card==='6'?[{d:6,kind:'move',dir:1}]:card==='7'?[{d:7,kind:'move',dir:1}]:card==='8'?[{d:8,kind:'move',dir:1}]:card==='9'?[{d:9,kind:'move',dir:1}]:card==='10'?[{d:10,kind:'move',dir:1}]:card==='J'?[]:card==='Q'?[{d:12,kind:'move',dir:1}]:card==='2'?[{d:2,kind:'move',dir:1}]:card==='3'?[{d:3,kind:'move',dir:1}]:[];
    const owners:Player[]=card==='5'?[0,1,2,3]:[actor];
    for(const {d,kind,dir} of distances)for(const owner of owners)for(const stone of state.stones.filter(s=>s.owner===owner&&(s.location.kind==='finish'||s.location.kind==='safe'&&card!=='5'||s.location.kind==='track'&&(card!=='5'||s.location.position>0)))){
      const path=movePath(stone.location,d,dir,stone.owner);if(path.length!==d)continue;
      if(stone.location.kind!=='finish'&&path.slice(0,-1).some(loc=>loc.kind==='finish'&&occupancy(state.stones,loc).some(s=>s.id!==stone.id)))continue;
      const to=path[path.length-1];
      // A 13 move clears ordinary path occupants, but never safe-square or finish-lane stones.
      const cleared=kind==='clear13'?Array.from(new Set(path.flatMap(loc=>loc.kind==='finish'?[]:occupancy(state.stones,loc).filter(s=>s.id!==stone.id&&!isSafeLocation(loc)).map(s=>s.id)))):[];
      if(!canOccupy(state,to,stone)){if(to.kind==='track'&&to.position===0&&occupancy(state.stones,to).some(s=>s.id!==stone.id))blockedSafeEntry=true;continue;}
      const captured=kind==='clear13'?cleared:to.kind==='finish'?[]:occupancy(state.stones,to).filter(s=>s.id!==stone.id&&!isSafeLocation(to)).map(s=>s.id);
      moves.push({id:makeId(card,kind,stone.id,to,d,'',cardId),card,cardId,kind,actor,stoneId:stone.id,from:stone.location,to,path,captured,cleared,distance:d,note:kind==='clear13'?`تحريك ١٣ مع إزالة كل الأحجار على المسار عدا مربعات الأمان (${cleared.length} إزالة).`:`تحريك ${d} خطوة${captured.length?` مع إخراج حجر (${captured.length})`:''}.`});
    }
    if(blockedSafeEntry)moves.push({id:makeId(card,'burnBlocked',undefined,undefined,0,'',cardId),card,cardId,kind:'burnBlocked',actor,path:[],captured:[],cleared:[],distance:0,note:'حرق البطاقة لأن خانة الأمان المقصودة مشغولة.'});
    // Split-7 is handled above; Jack swaps are generated from the confirmed pair eligibility rules.
  }
  return moves;
}

export function applyMove(state:GameState,move:Move,random=Math.random):GameState {
  if(move.actor!==state.currentPlayer)throw new Error('Move actor is not current player');
  const next=cloneState(state);const cardIndex=move.cardId?next.hands[move.actor].findIndex(entry=>cardInstanceId(entry)===move.cardId):next.hands[move.actor].findIndex(entry=>cardRank(entry)===move.card);if(cardIndex<0||cardRank(next.hands[move.actor][cardIndex])!==move.card)throw new Error('Card instance is not in actor hand');
  const playedInstance=next.hands[move.actor].splice(cardIndex,1)[0];
  if(cardInstanceId(playedInstance))next.playedCardIds.push(cardInstanceId(playedInstance)!);
  let burnedRank=move.burnRank;
  if(move.kind==='burn'&&move.burnTarget!==undefined){
    const targetHand=next.hands[move.burnTarget];let removed:typeof targetHand[number]|undefined;
    if(move.hiddenBurn){if(targetHand.length){const index=Math.min(targetHand.length-1,Math.max(0,Math.floor(random()*targetHand.length)));removed=targetHand.splice(index,1)[0];}}
    else if(burnedRank){const index=targetHand.findIndex(entry=>cardRank(entry)===burnedRank);if(index>=0)removed=targetHand.splice(index,1)[0];}
    else if(targetHand.length){const index=Math.min(targetHand.length-1,Math.max(0,Math.floor(random()*targetHand.length)));removed=targetHand.splice(index,1)[0];burnedRank=cardRank(removed);}
    const removedId=removed?cardInstanceId(removed):undefined;if(removedId)next.playedCardIds.push(removedId);
  }
  if(move.kind==='split7'&&move.segments){for(const segment of move.segments)applySegment(next,segment);}
  else if(move.kind==='swap'&&move.stoneId&&move.swapStoneId&&move.from&&move.swapFrom){
    const first=next.stones.find(s=>s.id===move.stoneId),second=next.stones.find(s=>s.id===move.swapStoneId);
    if(!first||!second)throw new Error('Swapped stone no longer exists');
    first.location={...move.swapFrom};second.location={...move.from};
  }
  else if(move.stoneId&&move.to){
    for(const captured of next.stones.filter(s=>move.captured.includes(s.id)))captured.location={kind:'yard'};
    const stone=next.stones.find(s=>s.id===move.stoneId);if(!stone)throw new Error('Moving stone no longer exists');
    stone.location={...move.to};
  }
  next.playedCards.push(move.card);next.playedBy[move.actor].push(move.card);if(move.kind==='burn'&&burnedRank&&move.burnTarget!==undefined){next.playedCards.push(burnedRank);next.playedBy[move.burnTarget].push(burnedRank);}else if(move.kind==='burn'&&move.burnTarget!==undefined)next.unknownPlayedBy[move.burnTarget]+=1;next.currentPlayer=((move.actor+1)%4) as Player;next.turn+=1;return next;
}

export function moveSummary(move:Move):string {return `${move.kind==='plant'?'زرع':move.kind==='clear13'?'تطهير بالملك':move.kind==='split7'?'تقسيم ٧':move.kind==='burn'?'حرق عشوائي':move.kind==='burnBlocked'?'حرق بسبب الأمان':move.kind==='swap'?'تبديل جاك':`تحريك ${move.distance}`} · ${move.stoneId??''}`;}
