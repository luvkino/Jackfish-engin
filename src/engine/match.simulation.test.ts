import { expect, it } from 'vitest';
import { applyMove, legalMoves } from './rules';
import { evaluateTeam } from './analyze';
import { applyMatchMove, advanceDeal, continueAfterKoushWindow, dealOrder, declareMatchKoush, discardUnplayableCard, firstPlayerAfterDealer, newDeck, rotateDealer, startMatch, winningTeam, type MatchState } from './match';
import { TEAMS, cardInstanceId, cardRank, type Move, type Player } from './types';

const players = [0, 1, 2, 3] as Player[];
function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 0x100000000; };
}
function checkCards(match: MatchState) {
  const known = [...match.deck, ...Object.values(match.game.hands).flat(), ...match.game.playedCards];
  const unknown = Object.values(match.game.unknownPlayedBy).reduce((sum, count) => sum + count, 0);
  expect(known.length + unknown).toBe(52);
  for (const rank of new Set(newDeck())) expect(known.filter(card => cardRank(card) === rank).length).toBeLessThanOrEqual(4);
  if (!unknown) for (const rank of new Set(newDeck())) expect(known.filter(card => cardRank(card) === rank)).toHaveLength(4);
  const ids = [...match.deck, ...Object.values(match.game.hands).flat()].map(card => typeof card === 'string' ? undefined : card.id).filter((id): id is string => !!id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(match.game.playedCardIds).size).toBe(match.game.playedCardIds.length);
}
function checkDeal(match: MatchState) {
  const schedule = dealOrder(match.dealer)[match.batch];
  expect(match.lastDealt).toEqual(Array.from({ length: schedule.size }, () => schedule.players).flat());
  expect(players.map(player => match.game.hands[player].length)).toEqual(players.map(() => schedule.size));
  expect(match.game.currentPlayer).toBe(firstPlayerAfterDealer(match.dealer));
}
function nextSeatWithCards(actor: Player, match: MatchState): Player {
  for (let step = 1; step <= 4; step++) {
    const candidate = ((actor + step) % 4) as Player;
    if (match.game.hands[candidate].length) return candidate;
  }
  return firstPlayerAfterDealer(match.dealer);
}

it('completes 30 seeded end-to-end matches while conserving cards and respecting match flow', () => {
  const winners = [0, 0];
  let totalTurns = 0;
  let koushWindows = 0;
  let koushDeclarations = 0;
  for (let gameIndex = 0; gameIndex < 30; gameIndex++) {
    const random = seededRandom(0x5eed + gameIndex * 7919);
    let match = startMatch(random);
    checkDeal(match);
    checkCards(match);
    let turns = 0;
    while (match.phase !== 'complete' && turns < 30000) {
      const previousDealer = match.dealer;
      const previousBatch = match.batch;
      const previousCycle = match.cycle;
      const koushWindow = match.phase === 'koush';
      let handCountBefore = 0;
      let consumedBurn = false;
      let actor: Player | undefined;
      if (koushWindow) {
        koushWindows++;
        expect(match.eligibleToDeclare.length).toBeGreaterThan(0);
        for (const player of match.eligibleToDeclare) {
          expect(match.koush.consecutiveNoFaceCard[player]).toBeGreaterThanOrEqual(3);
          expect(match.koush.noFaceCardBatchesSinceDeclaration[player]).toBeGreaterThanOrEqual(3);
          expect(match.game.stones.some(stone => stone.owner === player && stone.location.kind !== 'yard')).toBe(false);
        }
        if (random() < 0.35) {
          const player = match.eligibleToDeclare[Math.floor(random() * match.eligibleToDeclare.length)];
          match = declareMatchKoush(match, player, random);
          koushDeclarations++;
          expect(match.dealer).toBe(previousDealer);
          expect(match.batch).toBe(previousBatch === 2 ? 0 : previousBatch + 1);
          expect(match.cycle).toBe(previousBatch === 2 ? previousCycle + 1 : previousCycle);
          checkDeal(match);
        } else {
          match = continueAfterKoushWindow(match);
          expect(match.batch).toBe(previousBatch);
        }
      } else {
        actor = match.game.currentPlayer;
        handCountBefore = players.reduce<number>((sum, player) => sum + match.game.hands[player].length, 0);
        const moves = legalMoves(match.game, actor);
        if (moves.length) {
          const scored = moves.map(move => ({ move, value: evaluateTeam(applyMove(match.game, move, random), TEAMS[actor!]) }));
          const bestValue = Math.max(...scored.map(item => item.value));
          const best = scored.filter(item => item.value === bestValue);
          const chosen = best[Math.floor(random() * best.length)].move;
          consumedBurn = chosen.kind === 'burn';
          match = applyMatchMove(match, chosen, random);
        } else {
          match = discardUnplayableCard(match, cardRank(match.game.hands[actor][0]), random, cardInstanceId(match.game.hands[actor][0]));
        }
        turns++;
        totalTurns++;
        if (match.phase !== 'complete') {
          const advanced = match.batch !== previousBatch || match.cycle !== previousCycle;
          expect(match.game.currentPlayer).toBe(advanced ? firstPlayerAfterDealer(match.dealer) : nextSeatWithCards(actor, match));
        }
      }
      checkCards(match);
      if (match.phase !== 'complete' && (match.batch !== previousBatch || match.cycle !== previousCycle)) {
        if (!koushWindow) expect(handCountBefore === 1 || (handCountBefore === 2 && consumedBurn)).toBe(true);
        expect(match.dealer).toBe(previousBatch === 2 && !koushWindow ? rotateDealer(previousDealer) : previousDealer);
        checkDeal(match);
      }
      if (match.phase === 'complete') {
        const team = winningTeam(match.game);
        expect(team).toBeDefined();
        winners[team!]++;
        expect(() => advanceDeal(match, random)).toThrow('Match is complete');
        const rejectedMove: Move = { id: 'post-win', card: 'A', kind: 'discard', actor: match.game.currentPlayer, path: [], captured: [], cleared: [], distance: 0, note: 'test' };
        expect(() => applyMatchMove(match, rejectedMove, random)).toThrow('Match is not accepting a move');
        break;
      }
    }
    expect(match.phase, `seed ${gameIndex} did not terminate`).toBe('complete');
    expect(turns).toBeLessThan(30000);
  }
  expect(winners[0] + winners[1]).toBe(30);
  console.log(`30 seeded matches completed: ${totalTurns} turns, ${koushWindows} Koush windows, ${koushDeclarations} declarations; wins ${winners[0]}–${winners[1]}.`);
}, 180000);
