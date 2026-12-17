import { applyMove, legalMoves, nextTrackCell } from './rules';
import { estimateHiddenCards } from './probability';
import { CARD_RANKS, type CardRank } from './types';
import { PLAYER_LABELS, TEAMS, type GameState, type Move, type Player, type RuleConfig, type StoneLocation } from './types';
export interface Candidate {move:Move;score:number;reply?:Move;partnerFollowUp?:Move;possibleResponses?:string[];explanation:string;consequences:string[];}
const distFromHome=(owner:Player,l:StoneLocation):number=>l.kind==='track'&&l.position>0?((l.section-owner+4)%4)*18+l.position:l.kind==='finish'?80:l.kind==='safe'?1:0;
export function evaluateTeam(state:GameState,team:0|1):number {
 let score=0;for(const stone of state.stones){const sign=TEAMS[stone.owner]===team?1:-1;const p=distFromHome(stone.owner,stone.location);
  if(stone.location.kind==='finish')score+=sign*100;
  else if(stone.location.kind==='safe')score+=sign*8;
  else if(stone.location.kind==='track'&&stone.location.position>0){score+=sign*(12+p*.48);if(nearThreat(state,stone.owner,stone.location))score-=sign*7;}
 }
 return Math.round(score*10)/10;
}
function nearThreat(state:GameState,owner:Player,loc:StoneLocation):boolean {
 if(loc.kind!=='track')return false;
 return state.stones.some(s=>{const start=s.location;if(TEAMS[s.owner]===TEAMS[owner]||start.kind!=='track'||start.position===0)return false;return [1,2,3,4,5,6,7,8,9,10,11,12,13].some(d=>{let at=start;for(let i=0;i<d;i++)at=nextTrackCell(at.section,at.position,1);return at.section===loc.section&&at.position===loc.position;});});
}
function consequence(state:GameState,m:Move):string[] {
 const out:string[]=[];if(m.kind==='plant')out.push('تأمين حجر على مربع الأمان، مع إمكانية بدء تقدمه لاحقاً.');
 if(m.captured.length)out.push(`إخراج ${m.captured.length} حجر من المسار؛ يشمل الحليف أو الحجر الذاتي إن وُجد.`);
 if(m.kind==='clear13')out.push(`مسح ${m.cleared.length} حجر على مسار الملك؛ مربعات الأمان مستثناة.`);
 if(m.kind==='burn')out.push(`يُختار عشوائياً ويحرق من يد اللاعب ${PLAYER_LABELS[m.burnTarget??0]} بطاقة واحدة${m.hiddenBurn?' دون كشف رتبتها':''}، من دون تحريك حجر.`);
 if(m.kind==='swap')out.push(`جاك يبدّل موقع الحجرين ${m.stoneId} و${m.swapStoneId} دون إخراج أيٍّ منهما.`);
 if(m.kind==='burnBlocked')out.push('حرق البطاقة لأن خانة الأمان التي تنتهي عندها الحركة مشغولة.');
 if(m.to?.kind==='track'&&m.to.position>0){const target=state.stones.find(s=>s.owner===m.actor&&s.id===m.stoneId);if(target){const threat=nearThreat(state,target.owner,m.to);out.push(threat?'الوصول إلى مسار مكشوف لردود الخصم؛ تقدير التهديد تقريبي.':'تحريك الحجر إلى الأمام وفق المسار المرقّم.');}}
 if(m.kind==='split7')out.push(`تقسيم السبعة بين حجرين بمسافتين ${m.segments?.[0].distance} و${m.segments?.[1].distance}، وكل جزء قانوني.`);
 return out;
}
const threatMoves:Partial<Record<CardRank,{distance:number;direction:1|-1;clear?:boolean}[]>>={A:[{distance:1,direction:1},{distance:11,direction:1}],K:[{distance:13,direction:1,clear:true}],'2':[{distance:2,direction:1}],'3':[{distance:3,direction:1}],'4':[{distance:4,direction:-1}],'5':[{distance:5,direction:1}],'6':[{distance:6,direction:1}],'7':[{distance:7,direction:1}],'8':[{distance:8,direction:1}],'9':[{distance:9,direction:1}],'10':[{distance:10,direction:1}],Q:[{distance:12,direction:1}]};
export function hiddenRisk(source:GameState,after:GameState,team:0|1):{percent:number;responses:string[]} {
 const sizes=([0,1,2,3] as Player[]).reduce((a,p)=>({...a,[p]:Math.max(0,13-source.playedBy[p].length-source.unknownPlayedBy[p])}),{0:13,1:13,2:13,3:13} as Record<Player,number>);
 const estimate=estimateHiddenCards(source.hands[source.currentPlayer],source.playedCards,sizes,source.currentPlayer,Object.values(source.unknownPlayedBy).reduce((a,b)=>a+b,0));let survival=1;const victims=after.stones.filter(s=>TEAMS[s.owner]===team&&s.location.kind==='track'&&s.location.position>0);const responses:{text:string;probability:number}[]=[];
 for(const opponent of [0,1,2,3] as Player[]){if(TEAMS[opponent]===team)continue;
   for(const rank of CARD_RANKS){const patterns=threatMoves[rank]??[];if(!patterns.length)continue;let canHit=false;
    for(const attacker of after.stones.filter(s=>(rank==='5'||TEAMS[s.owner]===TEAMS[opponent])&&s.location.kind==='track'&&s.location.position>0))for(const pattern of patterns){let at=attacker.location as Extract<StoneLocation,{kind:'track'}>;for(let i=0;i<pattern.distance;i++){at=nextTrackCell(at.section,at.position,pattern.direction);if(victims.some(v=>v.id!==attacker.id&&v.location.kind==='track'&&v.location.section===at.section&&v.location.position===at.position)&&(pattern.clear||i===pattern.distance-1)){canHit=true;break;}}if(canHit)break;}
    if(canHit){const probability=estimate.byRank[rank].probabilityBySeat[opponent];survival*=1-probability;if(probability>0)responses.push({text:`${PLAYER_LABELS[opponent]} قد يملك ${rank}`,probability});}
   }
 }
 return {percent:Math.round((1-survival)*100),responses:responses.sort((a,b)=>b.probability-a.probability).slice(0,3).map(r=>`${r.text} · ${Math.round(r.probability*100)}٪`)};
}
function scoreOne(state:GameState,m:Move,rootTeam:0|1,config:RuleConfig,search:boolean,mode:'visible'|'private'):Candidate {
 const after=applyMove(state,m);let score=evaluateTeam(after,rootTeam);const risk=mode==='private'?hiddenRisk(state,after,rootTeam):{percent:0,responses:[]};if(mode==='private')score-=risk.percent*.12;let reply:Move|undefined;
 if(search&&m.kind!=='burn'){const responses=legalMoves(after,after.currentPlayer,config);if(responses.length){const maximizing=TEAMS[after.currentPlayer]===rootTeam;let worst=maximizing?-Infinity:Infinity;
  for(const r of responses){const value=evaluateTeam(applyMove(after,r),rootTeam);if((maximizing&&value>worst)||(!maximizing&&value<worst)){worst=value;reply=r;}}
  score=worst;
 }}
 let partnerFollowUp:Move|undefined;
 if(reply&&search){if(TEAMS[after.currentPlayer]===rootTeam)partnerFollowUp=reply;else{const afterReply=applyMove(after,reply);const teammateMoves=legalMoves(afterReply,afterReply.currentPlayer,config);for(const option of teammateMoves){if(!partnerFollowUp||evaluateTeam(applyMove(afterReply,option),rootTeam)>evaluateTeam(applyMove(afterReply,partnerFollowUp),rootTeam))partnerFollowUp=option;}}}
 const changes=consequence(state,m);if(partnerFollowUp)changes.push(`فرصة متابعة للشريك: ${partnerFollowUp.card} ${partnerFollowUp.distance?`تحريك ${partnerFollowUp.distance}`:partnerFollowUp.kind==='plant'?'زرع':'حركة خاصة'}.`);if(mode==='private'&&risk.percent>0)changes.push(`احتمال ردّ يخرج حجراً للفريق: نحو ${risk.percent}٪ (تقريب احتمالي، وليس معرفة بيد الخصم).`);const explanations=[m.kind==='burnBlocked'?'تُحرق البطاقة بسبب امتلاء مربع الأمان المقصود.':m.kind==='plant'?'الزرع يبقي الحجر محمياً في المربع الآمن.':m.captured.length?`الحركة تحقق إخراجاً فورياً وتؤثر على تقييم الفريق.`:'الحركة تزيد التقدم أو تتيح مناورة استراتيجية.'];
 if(reply)explanations.push(`بعد رد اللاعب ${PLAYER_LABELS[after.currentPlayer]} المتوقع (${reply.card}) يصبح التقييم ${score.toFixed(1)}.`);
 else if(search)explanations.push('لا توجد استجابة قانونية معروفة في اليد المدخلة.');
 if(partnerFollowUp)explanations.push(`أفضل فرصة متابعة متاحة للشريك: ${partnerFollowUp.card} ${partnerFollowUp.distance?`لمسافة ${partnerFollowUp.distance}`:'بإجراء خاص'}.`);
 return {move:m,score,reply,partnerFollowUp,possibleResponses:mode==='private'?risk.responses:undefined,explanation:explanations.join(' '),consequences:changes};
}
export function analyze(state:GameState,config:RuleConfig={},mode:'visible'|'private'='visible'):Candidate[] {
 const rootTeam=TEAMS[state.currentPlayer];const candidates=legalMoves(state,state.currentPlayer,config).map(m=>scoreOne(state,m,rootTeam,config,mode==='visible',mode));
 return candidates.sort((a,b)=>b.score-a.score).slice(0,2);
}
export function evaluationLabel(state:GameState):string {const e=evaluateTeam(state,TEAMS[state.currentPlayer]);return e>=0?`+${e.toFixed(1)}`:e.toFixed(1);}
