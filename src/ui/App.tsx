import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { analyze, evaluateTeam, type Candidate } from '../engine/analyze';
import { estimateHiddenCards } from '../engine/probability';
import { applyMove, legalMoves } from '../engine/rules';
import { applyMatchMove, continueAfterKoushWindow, declareMatchKoush, discardUnplayableCard, startMatch, winningTeam, type MatchState } from '../engine/match';
import { cardInstanceId, cardRank, CARD_LABELS, CARD_RANKS, createCardInstance, initialState, PLAYER_COLORS, PLAYER_LABELS, sameLocation, TEAMS, type CardEntry, type CardRank, type GameState, type Move, type Player, type RuleConfig, type StoneLocation } from '../engine/types';
import PixelBoard from './PixelBoard';
import { playGameSound } from './sound';

const RANKS = CARD_RANKS;
const PLAYERS = [0, 1, 2, 3] as Player[];
type GameEvent = { label: string; team: number };
const seatClass: Record<Player, string> = { 0: 'station-top', 1: 'station-right', 2: 'station-bottom', 3: 'station-left' };

function App() {
  const [state, setState] = useState<GameState>(initialState);
  const [match, setMatch] = useState<MatchState | null>(null);
  const [mode, setMode] = useState<'visible' | 'private'>('visible');
  const [privatePlayer, setPrivatePlayer] = useState<Player>(0);
  const [selectedStone, setSelectedStone] = useState('0-0');
  const [selectedCard, setSelectedCard] = useState<CardRank | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const manualCardSerial = useRef(0);
  const [movesLog, setMovesLog] = useState<GameEvent[]>([]);
  const [history, setHistory] = useState<{ state: GameState; log: GameEvent[] }[]>([]);
  const [future, setFuture] = useState<{ state: GameState; log: GameEvent[] }[]>([]);
  const [revealedInput, setRevealedInput] = useState<CardRank | 'no' | 'yes'>('no');
  const [revealedPlayer, setRevealedPlayer] = useState<Player>(0);
  const [probability, setProbability] = useState(true);
  const [allMoveOptions, setAllMoveOptions] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [lastMove, setLastMove] = useState<Move>();
  const [notice, setNotice] = useState('');

  const current = state.currentPlayer;
  const config: RuleConfig = { hiddenHands: mode === 'private' };
  const winner = match ? winningTeam(match.game) : undefined;
  const privateBlind = !!match && mode === 'private' && current !== privatePlayer;
  const candidates = useMemo(() => {
    if (match?.phase === 'complete' || match?.phase === 'koush' || privateBlind) return [];
    return analyze(state, config, mode);
  }, [state, mode, privatePlayer, match?.phase, privateBlind]);
  const currentLegalMoves = useMemo(() => {
    if (match?.phase === 'complete' || match?.phase === 'koush' || privateBlind) return [];
    return legalMoves(state, current, config);
  }, [state, current, mode, privatePlayer, match?.phase, privateBlind]);
  const shownMoves = selectedCardId ? currentLegalMoves.filter(move => move.cardId === selectedCardId) : selectedCard ? currentLegalMoves.filter(move => move.card === selectedCard) : currentLegalMoves;
  const handSizes = PLAYERS.reduce((result, player) => ({
    ...result,
    [player]: match ? match.game.hands[player].length : Math.max(0, 13 - state.playedBy[player].length - state.unknownPlayedBy[player]),
  }), { 0: 13, 1: 13, 2: 13, 3: 13 } as Record<Player, number>);
  const remaining = useMemo(() => estimateHiddenCards(
    state.hands[privatePlayer], state.playedCards, handSizes, privatePlayer,
    Object.values(state.unknownPlayedBy).reduce((sum, count) => sum + count, 0),
  ), [state, privatePlayer, match]);
  const selected = state.stones.find(stone => stone.id === selectedStone);
  const evaluation = evaluateTeam(state, TEAMS[mode === 'visible' ? current : privatePlayer]);
  const allHands = mode === 'visible';

  const appendEvent = (label: string, team = TEAMS[current]) => setMovesLog(events => [{ label, team }, ...events].slice(0, 32));
  const commit = (next: GameState, label?: string) => {
    setHistory(items => [...items.slice(-39), { state, log: movesLog }]);
    setFuture([]);
    setState(next);
    if (label) appendEvent(label);
  };
  const flashMove = (move: Move) => {
    setLastMove(move);
    if (typeof window !== 'undefined') window.setTimeout(() => setLastMove(previous => previous === move ? undefined : previous), 1250);
  };
  const beginMatch = () => {
    const next = startMatch();
    setMatch(next);
    setState(next.game);
    setMovesLog([{ label: `بدء المباراة · التوزيع ${next.batch + 1} · الموزع ${PLAYER_LABELS[next.dealer]}`, team: TEAMS[next.game.currentPlayer] }]);
    setHistory([]); setFuture([]); setSelectedCard(null); setSelectedCardId(null); setLastMove(undefined); setNotice('');
    playGameSound('deal', soundOn);
  };
  const record = (move: Candidate['move'] | Move) => {
    const found = legalMoves(state, current, config).find(candidate => candidate.id === move.id);
    if (!found) return;
    if (match) {
      try {
        const next = applyMatchMove(match, found, Math.random, config);
        setMatch(next); setSelectedCard(null); setSelectedCardId(null); setNotice(''); flashMove(found);
        commit(next.game, `${PLAYER_LABELS[current]} · ${CARD_LABELS[found.card]} · ${found.note}${next.batch !== match.batch ? ' · التوزيع التالي' : ''}`);
        if (next.phase === 'complete') playGameSound('victory', soundOn);
        else if (found.captured.length || found.cleared.length || found.kind === 'swap') playGameSound('capture', soundOn);
        else playGameSound('move', soundOn);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'تعذر تسجيل الحركة.');
      }
    } else {
      const next = applyMove(state, found);
      flashMove(found);
      commit(next, `${PLAYER_LABELS[current]} · ${CARD_LABELS[found.card]} · ${found.note}`);
      playGameSound(found.captured.length || found.cleared.length ? 'capture' : 'move', soundOn);
    }
  };
  const declareKoushFor = (player: Player) => {
    if (!match) return;
    try {
      const next = declareMatchKoush(match, player);
      setMatch(next); setSelectedCard(null); setSelectedCardId(null); setState(next.game);
      setHistory(items => [...items.slice(-39), { state, log: movesLog }]); setFuture([]);
      appendEvent(`إعلان كوش من ${PLAYER_LABELS[player]} · إعادة التوزيع`);
      playGameSound('deal', soundOn);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'تعذر إعلان كوش.');
    }
  };
  const passKoush = () => {
    if (!match) return;
    const next = continueAfterKoushWindow(match);
    setMatch(next); setState(next.game); setSelectedCard(null); setSelectedCardId(null);
    appendEvent('متابعة اللعب بعد نافذة الكوش');
  };
  const discardCard = (card: CardRank, cardId?: string) => {
    if (!match) return;
    try {
      const next = discardUnplayableCard(match, card, Math.random, cardId);
      setMatch(next); setSelectedCard(null); setSelectedCardId(null); setNotice('');
      const discardMove: Move = { id: `${card}:discard:${current}:${state.turn}:${cardId ?? 'legacy'}`, card, cardId, kind: 'discard', actor: current, path: [], captured: [], cleared: [], distance: 0, note: 'تم التخلص من البطاقة لعدم وجود نقلة قانونية.' };
      flashMove(discardMove);
      commit(next.game, `${PLAYER_LABELS[current]} · التخلص من ${CARD_LABELS[card]} لعدم وجود نقلة قانونية`);
      playGameSound('move', soundOn);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'تعذر التخلص من البطاقة.');
    }
  };
  const editLocation = (location: StoneLocation) => {
    if (match || !selected) return;
    if (location.kind === 'finish' && (location.owner !== selected.owner || state.stones.some(stone => stone.id !== selected.id && stone.location.kind === 'finish' && stone.location.owner === location.owner && stone.location.slot === location.slot))) return;
    const next = { ...state, stones: state.stones.map(stone => stone.id === selected.id ? { ...stone, location } : stone) };
    commit(next);
  };
  const onBoardCell = (location: StoneLocation) => {
    if (!match) { editLocation(location); return; }
    if (match.phase !== 'playing' || privateBlind) return;
    const matches = shownMoves.filter(move => (move.to && sameLocation(move.to, location)) || (move.swapTo && sameLocation(move.swapTo, location)) || move.segments?.some(segment => sameLocation(segment.to, location)));
    const distinct = [...new Map(matches.map(move => [move.id, move])).values()];
    if (distinct.length === 1) { record(distinct[0]); return; }
    if (distinct.length > 1) {
      const ranks = new Set(distinct.map(move => move.card));
      if (ranks.size === 1) setSelectedCard(distinct[0].card);
      setNotice(ranks.size === 1 ? 'توجد أكثر من حركة قانونية إلى هذه الخانة؛ اختر الحجر والحركة بدقة من القائمة.' : 'توجد بطاقات مختلفة تصل إلى هذه الخانة؛ اختر الحركة المقصودة من القائمة.');
      return;
    }
    setNotice('هذه الخانة ليست وجهة قانونية للحركة المحددة.');
  };
  const toggleCard = (rank: CardRank, player: Player, instanceId?: string) => {
    if (match) { if (current === player && !privateBlind && instanceId) { setSelectedCard(rank); setSelectedCardId(instanceId); setNotice(''); } return; }
    const hand = state.hands[player];
    const changed = [...hand];
    if (instanceId) {
      const index = changed.findIndex(entry => cardInstanceId(entry) === instanceId);
      if (index >= 0) changed.splice(index, 1);
    } else {
      const entered = mode === 'visible' ? PLAYERS.reduce<number>((count, seat) => count + state.hands[seat].filter(entry => cardRank(entry) === rank).length, 0) : state.hands[privatePlayer].filter(entry => cardRank(entry) === rank).length;
      const copiesLeft = 4 - entered - state.playedCards.filter(card => card === rank).length;
      if (hand.length < 13 && copiesLeft > 0) {
        manualCardSerial.current += 1;
        changed.push(createCardInstance(rank, `manual-${player}-${manualCardSerial.current}`));
      }
    }
    const next = { ...state, hands: { ...state.hands, [player]: changed } };
    commit(next);
  };
  const recordReveal = () => {
    if (match || revealedInput === 'no' || revealedInput === 'yes') return;
    const hands = { ...state.hands };
    const playedCardIds = [...state.playedCardIds];
    const known = mode === 'visible' || revealedPlayer === privatePlayer;
    if (known) {
      hands[revealedPlayer] = [...hands[revealedPlayer]];
      const index = hands[revealedPlayer].findIndex(entry => cardRank(entry) === revealedInput);
      if (index >= 0) { const [removed] = hands[revealedPlayer].splice(index, 1); const id = cardInstanceId(removed); if (id) playedCardIds.push(id); }
    }
    commit({ ...state, hands, playedCardIds, playedCards: [...state.playedCards, revealedInput], playedBy: { ...state.playedBy, [revealedPlayer]: [...state.playedBy[revealedPlayer], revealedInput] } }, `كشف بطاقة ${CARD_LABELS[revealedInput]} · ${PLAYER_LABELS[revealedPlayer]}`);
  };
  const undo = () => {
    if (match || !history.length) return;
    const previous = history[history.length - 1];
    setFuture(items => [{ state, log: movesLog }, ...items]); setState(previous.state); setMovesLog(previous.log); setHistory(items => items.slice(0, -1));
  };
  const redo = () => {
    if (match || !future.length) return;
    const next = future[0];
    setHistory(items => [...items, { state, log: movesLog }]); setState(next.state); setMovesLog(next.log); setFuture(items => items.slice(1));
  };
  const reset = () => {
    if (match?.phase === 'complete') { beginMatch(); return; }
    setHistory([]); setFuture([]); setMatch(null); setState(initialState()); setMovesLog([]); setSelectedStone('0-0'); setSelectedCard(null); setSelectedCardId(null); setLastMove(undefined); setNotice('');
  };
  const addDemo = () => {
    const demo = initialState();
    demo.hands = { 0: [...RANKS], 1: [...RANKS], 2: [...RANKS], 3: [...RANKS] };
    demo.stones = demo.stones.map((stone, index) => index === 0 ? { ...stone, location: { kind: 'track' as const, section: 0, position: 6 } } : index === 4 ? { ...stone, location: { kind: 'track' as const, section: 1, position: 7 } } : index === 8 ? { ...stone, location: { kind: 'track' as const, section: 2, position: 3 } } : index === 12 ? { ...stone, location: { kind: 'track' as const, section: 3, position: 12 } } : stone);
    commit(demo, 'تحميل وضع تجريبي');
  };

  const manualTurn = !match;
  const noLegalMove = !!match && match.phase === 'playing' && currentLegalMoves.length === 0 && match.game.hands[current].length > 0;
  const visibleDiscard = noLegalMove && (allHands || current === privatePlayer);

  return (
    <main className="game-shell">
      <header className="topbar pixel-panel">
        <div className="brand-lockup"><div className="brand-emblem" aria-hidden="true"><span>J</span></div><div><strong>JACKAROO ENGINE</strong><small>محرّك جاكارو · 2 ضد 2</small></div></div>
        <div className="header-right"><span className="local-status"><i />اللعب محلي · لا يوجد اتصال خارجي</span><button className={`sound-toggle ${soundOn ? 'is-on' : ''}`} onClick={() => setSoundOn(value => !value)} aria-pressed={soundOn} title={soundOn ? 'إيقاف الأصوات' : 'تشغيل الأصوات'}>{soundOn ? '♫ الصوت' : '♪ صامت'}</button><button className="pixel-button quiet" onClick={undo} disabled={!!match || !history.length}>↶ تراجع</button><button className="pixel-button quiet" onClick={redo} disabled={!!match || !future.length}>↷ إعادة</button></div>
      </header>

      <section className="command-deck pixel-panel">
        <div className="mode-controls"><span className="eyebrow">لوحة التحكم</span><div className="segmented"><button className={allHands ? 'selected' : ''} onClick={() => setMode('visible')}>كل الأيدي</button><button className={!allHands ? 'selected' : ''} onClick={() => setMode('private')}>يدي فقط</button></div>{!allHands && <label className="compact-select">مقعدي<select value={privatePlayer} onChange={event => { const player = Number(event.target.value) as Player; setPrivatePlayer(player); setSelectedStone(`${player}-0`); setSelectedCard(null); setSelectedCardId(null); }}><option value="0">الأحمر</option><option value="1">الأزرق</option><option value="2">الأخضر</option><option value="3">الأسود</option></select></label>}</div>
        <div className="command-actions toolbar-right"><label className="compact-select turn-select">دور اللعب<select value={current} disabled={!!match} onChange={event => { const player = Number(event.target.value) as Player; setSelectedStone(`${player}-0`); setSelectedCard(null); commit({ ...state, currentPlayer: player }); }}><option value="0">الأحمر</option><option value="1">الأزرق</option><option value="2">الأخضر</option><option value="3">الأسود</option></select></label>{manualTurn ? <><button className="pixel-button secondary" onClick={addDemo}>تحميل وضع تجريبي</button><button className="pixel-button primary" onClick={beginMatch}>▶ ابدأ التوزيع التلقائي</button></> : <span className="match-live-chip"><i />مباراة جارية</span>}<button className="pixel-button danger" onClick={reset}>{match ? match.phase === 'complete' ? 'مباراة جديدة' : 'إنهاء المباراة' : '＋ إعادة الوضع'}</button></div>
      </section>

      {match && <section className={`match-ribbon match-banner pixel-panel ${match.phase === 'complete' ? 'is-complete' : match.phase === 'koush' ? 'is-koush' : ''}`} aria-live="polite">
        <div className="match-state-block"><span className="eyebrow">حالة المباراة</span><strong>{match.phase === 'complete' ? (winner === undefined ? 'انتهت المباراة' : `فاز الفريق ${winner + 1}`) : match.phase === 'koush' ? 'نافذة إعلان كوش' : `الدور للاعب ${PLAYER_LABELS[current]}`}</strong></div>
        <div className="deal-state"><span>الموزع <b style={{ color: PLAYER_COLORS[match.dealer] }}>{PLAYER_LABELS[match.dealer]}</b></span><span>التوزيع <b>{match.batch + 1} من ٣ · {match.batch === 2 ? '٥' : '٤'} بطاقات</b></span><span>الدورة <b>{match.cycle}</b></span><span>الدور <b>{PLAYER_LABELS[match.game.currentPlayer]}</b></span></div>
        <div className="hand-counts">{PLAYERS.map(player => <span key={player} className={match.lastDealt.includes(player) ? 'dealt-now' : ''} style={{ '--seat': PLAYER_COLORS[player] } as CSSProperties}><i />{PLAYER_LABELS[player]} · {match.game.hands[player].length}</span>)}</div>
        {match.phase === 'koush' && <div className="koush-controls"><div><b>من يعلن أولًا؟</b><small>يُقبل إعلان واحد؛ أو تابع دون إعلان.</small></div>{match.eligibleToDeclare.map(player => <button className="pixel-button secondary" key={player} onClick={() => declareKoushFor(player)}>إعلان كوش · {PLAYER_LABELS[player]}</button>)}<button className="pixel-button primary" onClick={passKoush}>متابعة اللعب</button></div>}
        {visibleDiscard && <div className="discard-controls"><div><b>لا توجد حركة قانونية</b><small>اختر بطاقة واحدة للتخلص منها وإنهاء الدور.</small></div>{match.game.hands[current].map((entry, index) => { const card = cardRank(entry), id = cardInstanceId(entry); return <button className="pixel-card discard-card" key={id ?? `${card}-${index}`} data-card-id={id} aria-label={`التخلص من ${CARD_LABELS[card]} · نسخة ${index + 1}`} onClick={() => discardCard(card, id)}>{CARD_LABELS[card]}</button>; })}</div>}
      </section>}

      <section className="play-layout" aria-label="لوحة المباراة ومقاعد اللاعبين">
        {PLAYERS.map(player => <PlayerStation key={player} player={player} state={state} match={match} current={current} mode={mode} privatePlayer={privatePlayer} selectedCard={selectedCard} selectedCardId={selectedCardId} selectedStone={selectedStone} onSelectStone={setSelectedStone} onCard={(rank, id) => toggleCard(rank, player, id)} className={seatClass[player]} />)}
        <section className="board-stage pixel-panel">
          <div className="board-stage-header"><div><span className="eyebrow">ميدان اللعب · 2 × 2</span><h1>{match?.phase === 'complete' ? 'نهاية المباراة' : 'لوحة جاكارو'}</h1></div><div className="board-meta"><span className="eval-meter">تقييم الفريق <b>{evaluation > 0 ? '+' : ''}{evaluation.toFixed(1)}</b></span><span className="engine-depth">ENGINE · 76 CELL ROUTE</span></div></div>
          <PixelBoard state={state} selectedStone={selectedStone} legalMoves={shownMoves} lastMove={lastMove} winner={match?.phase === 'complete' ? winner : undefined} onPositionClick={onBoardCell} />
          {notice && <div className="notice-bar" role="status">{notice}</div>}
          {selected && !match && <div className="manual-stone-bar"><span>الحجر المحدد: <b style={{ color: PLAYER_COLORS[selected.owner] }}>{PLAYER_LABELS[selected.owner]} · {Number(selected.id.split('-')[1]) + 1}</b></span><span>تعديل البورد متاح في الوضع اليدوي فقط.</span></div>}
        </section>
      </section>

      <div className="lower-dashboard">
        <section className="pixel-panel analysis-panel"><PanelHeading index="01" title="النقلات المقترحة" tag="تقييم استرشادي" />
          {match?.phase === 'complete' ? <div className="empty-pixel">انتهت المباراة · الفائز: {winner === undefined ? 'غير محدد' : `الفريق ${winner + 1}`}<small>ابدأ مباراة جديدة من شريط التحكم.</small></div> : match?.phase === 'koush' ? <div className="empty-pixel">اختر إعلان كوش مؤهلًا أو تابع اللعب لإتاحة الحركات.</div> : privateBlind ? <div className="empty-pixel">الدور لمقعد آخر. بدّل وضع الرؤية أو المقعد لتحليل أوراقه.</div> : candidates.length ? <div className="candidate-list">{candidates.map((candidate, index) => <CandidateCard key={candidate.move.id} candidate={candidate} rank={index} onPlay={record} />)}</div> : <div className="empty-pixel">أدخل أوراق اللاعب في الوضع اليدوي لعرض التحليل.</div>}
          <div className="score-footnote">التقييم مؤشر تكتيكي استرشادي، وليس ضمانًا للفوز أو ادعاءً بالأمثلية.</div>
        </section>
        <section className="pixel-panel legal-panel"><PanelHeading index="02" title="الحركات القانونية" tag={`${shownMoves.length} خيار`} />
          <div className="legal-toolbar"><span>بطاقة التصفية</span><button className={`filter-pill ${selectedCard === null ? 'active' : ''}`} onClick={() => { setSelectedCard(null); setSelectedCardId(null); }}>الكل</button>{[...new Set(currentLegalMoves.map(move => move.card))].map(card => <button className={`filter-pill ${selectedCard === card && selectedCardId === null ? 'active' : ''}`} key={card} onClick={() => { setSelectedCard(selectedCard === card && selectedCardId === null ? null : card); setSelectedCardId(null); }}>{CARD_LABELS[card]} <small>{currentLegalMoves.filter(move => move.card === card).length}</small></button>)}</div>
          {privateBlind ? <div className="empty-pixel compact-empty">الحركات مخفية حتى تختار مقعد اللاعب صاحب الدور.</div> : shownMoves.length ? <><div className="legal-move-list">{shownMoves.slice(0, allMoveOptions ? undefined : 10).map((move, index) => <button key={`${move.id}-${index}`} className="legal-move-option" onClick={() => record(move)}><span className="legal-rank">{CARD_LABELS[move.card]}</span><span className="legal-description">{moveTitle(move)}</span><small>{move.to ? describeLocation(move.to) : move.kind === 'burn' ? 'حرق بطاقة' : 'خيار خاص'}</small><b>←</b></button>)}</div>{shownMoves.length > 10 && <button className="show-all" onClick={() => setAllMoveOptions(value => !value)}>{allMoveOptions ? 'عرض أقل' : `عرض كل الحركات (${shownMoves.length})`}</button>}</> : <div className="empty-pixel compact-empty">لا توجد حركات متاحة لهذا الدور.</div>}
        </section>
        <section className="pixel-panel event-panel history-panel"><PanelHeading index="03" title="سجل المباراة" tag={String(movesLog.length)} />
          <div className="reveal-controls"><select value={revealedInput} disabled={!!match} onChange={event => setRevealedInput(event.target.value as CardRank | 'no' | 'yes')}><option value="no">كشف بطاقة...</option>{RANKS.map(rank => <option key={rank} value={rank}>{CARD_LABELS[rank]}</option>)}</select><select value={revealedPlayer} disabled={!!match} onChange={event => setRevealedPlayer(Number(event.target.value) as Player)}>{PLAYERS.map(player => <option key={player} value={player}>{PLAYER_LABELS[player]}</option>)}</select><button className="pixel-button secondary" disabled={!!match} onClick={recordReveal}>＋ تسجيل</button></div>
          <div className="event-list">{movesLog.length ? movesLog.map((item, index) => <div className="event-row" key={`${index}-${item.label}`}><span className="event-number">{String(movesLog.length - index).padStart(2, '0')}</span><i style={{ background: PLAYER_COLORS[item.team === 0 ? 0 : 1] }} /><span>{item.label}</span></div>) : <div className="empty-pixel compact-empty">لا توجد أحداث مسجلة.</div>}</div>
        </section>
        <section className="pixel-panel probability-panel"><PanelHeading index="04" title="الأوراق المخفية" tag="احتمالات" />
          {mode === 'visible' ? <p className="quiet-copy">كل الأيدي ظاهرة؛ لا حاجة لتقدير مخفي.</p> : probability && <><p className="quiet-copy">تقديرات احتمالية لامتلاك الخصم رتبةً ما؛ لا تكشف بطاقات مخفية ولا تثبت هويتها.</p><div className="probability-grid">{(['A', 'K', '7', '10', 'J', 'Q'] as CardRank[]).map(rank => <div className="probability-item" key={rank}><b>{CARD_LABELS[rank]}</b>{PLAYERS.filter(player => player !== privatePlayer).map(player => <span key={player}><i style={{ background: PLAYER_COLORS[player] }} />{PLAYER_LABELS[player]}<strong>{Math.round(remaining.byRank[rank].probabilityBySeat[player] * 100)}٪</strong></span>)}</div>)}</div><small className="unseen-count">الأوراق المتبقية في النموذج: {remaining.unseen}</small></>}
          <button className="text-toggle" onClick={() => setProbability(value => !value)}>{probability ? 'إخفاء التقدير' : 'إظهار التقدير'}</button>
        </section>
      </div>
      <footer className="site-footer"><span>JACKAROO ENGINE <b>PIXEL BUILD</b></span><span>2 ضد 2 · محرك محلي · لا اتصال بالدوري</span><span>كل فعل يمر عبر قواعد المحرك القانونية</span></footer>
    </main>
  );
}

function PlayerStation({ player, state, match, current, mode, privatePlayer, selectedCard, selectedCardId, selectedStone, onSelectStone, onCard, className }: {
  player: Player; state: GameState; match: MatchState | null; current: Player; mode: 'visible' | 'private'; privatePlayer: Player; selectedCard: CardRank | null; selectedCardId: string | null; selectedStone: string; onSelectStone: (id: string) => void; onCard: (rank: CardRank, id?: string) => void; className: string;
}) {
  const active = !!match && match.phase !== 'complete' && current === player;
  const eligible = match?.phase === 'koush' && match.eligibleToDeclare.includes(player);
  const hidden = !!match && mode === 'private' && privatePlayer !== player;
  const cards: CardEntry[] = match ? match.game.hands[player] : RANKS;
  const counts = match?.game.hands[player].length ?? state.hands[player].length;
  const koush = match?.koush.consecutiveNoFaceCard[player] ?? 0;
  const style = { '--seat': PLAYER_COLORS[player] } as CSSProperties;
  const playerStones = state.stones.filter(stone => stone.owner === player);
  return <section className={`player-station pixel-panel ${className} ${active ? 'is-active' : ''} ${eligible ? 'is-eligible' : ''}`} style={style} aria-label={`مقعد ${PLAYER_LABELS[player]}`}>
    <div className="station-heading"><span className="seat-mark">{player + 1}</span><div><strong>{PLAYER_LABELS[player]}</strong><small>الفريق {TEAMS[player] + 1} · {player % 2 === 0 ? 'مقابل الشريك' : 'شراكة متقابلة'}</small></div><span className="station-card-count">{counts}<small> ورقة</small></span></div>
    <div className="station-flags">{active && <b className="turn-flag">● الدور الحالي</b>}{match && <span className="koush-counter">كوش {koush}/3</span>}{eligible && <b className="eligible-flag">مؤهل لإعلان كوش</b>}{match?.dealer === player && <span className="dealer-flag">الموزع</span>}</div>
    <div className={`station-hand cards ${hidden ? 'hand-concealed' : ''}`}>
      {hidden ? <div className="hand-back" aria-label={`أوراق ${PLAYER_LABELS[player]} مخفية`}><span>▧ ▧ ▧ ▧ ▧</span><small>الأوراق مخفية · غيّر المقعد لعرض يدك</small></div> : cards.length ? cards.map((entry, index) => {
        const rank = cardRank(entry);
        const id = cardInstanceId(entry);
        const copies = cards.slice(0, index + 1).filter(card => cardRank(card) === rank).length;
        const manualCount = state.hands[player].filter(card => cardRank(card) === rank).length;
        return <button key={id ?? `${rank}-${index}`} data-card-id={id} className={`pixel-card card ${match ? 'live-card' : manualCount ? 'in-hand' : ''} ${match ? selectedCardId === id ? 'selected-card' : '' : selectedCard === rank && manualCount > 0 ? 'selected-card' : ''}`} onClick={() => onCard(rank, id)} disabled={!!match && current !== player} title={match ? `تحديد ${CARD_LABELS[rank]} · نسخة ${copies}` : `إضافة أو إزالة ${CARD_LABELS[rank]}`} aria-label={`${CARD_LABELS[rank]} · نسخة ${copies} · ${PLAYER_LABELS[player]}`}>
          {CARD_LABELS[rank]}{!match && manualCount > 0 && <small className="manual-copy-count">{manualCount}</small>}
        </button>;
      }) : <span className="empty-hand">لا أوراق في اليد</span>}
    </div>
    {!match && <>
      <div className="station-hint">اضغط القيمة لإضافة نسخة؛ اضغط نسخة بيدك لحذفها.</div>
      {!!state.hands[player].length && <div className="hand-instance-tray" aria-label={`نسخ الأوراق في يد ${PLAYER_LABELS[player]}`}>
        {state.hands[player].map((entry, index) => {
          const rank = cardRank(entry), id = cardInstanceId(entry) ?? `legacy-${player}-${rank}-${index}`;
          return <button key={id} type="button" data-card-id={id} className="card-instance-remove" title={`حذف نسخة ${CARD_LABELS[rank]}`} aria-label={`حذف نسخة ${CARD_LABELS[rank]}`} onClick={() => onCard(rank, cardInstanceId(entry))}>{CARD_LABELS[rank]} <small>×</small></button>;
        })}
      </div>}
    </>}
    <div className="station-stones">{playerStones.map((stone, index) => <button type="button" key={stone.id} className={`stone-chip ${selectedStone === stone.id ? 'chosen' : ''}`} disabled={!!match} onClick={() => onSelectStone(stone.id)} aria-label={`اختيار حجر ${PLAYER_LABELS[player]} ${index + 1}`}><i style={{ background: PLAYER_COLORS[player] }} />{index + 1}<small>{stoneLocationLabel(stone.location)}</small></button>)}</div>
  </section>;
}
function PanelHeading({ index, title, tag }: { index: string; title: string; tag: string }) {
  return <div className="panel-heading"><div><span className="eyebrow">{index} / ENGINE</span><h2>{title}</h2></div><span className={index === '03' ? 'panel-tag count-pill' : 'panel-tag'}>{tag}</span></div>;
}
function stoneLocationLabel(location: StoneLocation): string {
  if (location.kind === 'yard') return 'خارج';
  if (location.kind === 'track') return location.position === 0 ? 'آمن' : `${location.section + 1}:${location.position}`;
  if (location.kind === 'safe') return 'آمن';
  return 'نهاية';
}
function CandidateCard({ candidate, rank, onPlay }: { candidate: Candidate; rank: number; onPlay: (move: Move) => void }) {
  return <article className={`candidate ${rank === 0 ? 'best' : ''}`}><div className="candidate-head"><span>{rank === 0 ? 'الأعلى تقييمًا' : 'بديل قانوني'}</span><b>{candidate.score > 0 ? '+' : ''}{candidate.score.toFixed(1)}</b></div><h3>{CARD_LABELS[candidate.move.card]} · {moveTitle(candidate.move)}</h3><p>{candidate.explanation}</p><div className="candidate-effects">{candidate.consequences.map((effect, index) => <span key={index}>▸ {effect}</span>)}</div><button className="pixel-button play-move" onClick={() => onPlay(candidate.move)}>تنفيذ النقلة <b>←</b></button></article>;
}
function moveTitle(move: Move): string {
  if (move.kind === 'plant') return 'زرع حجر';
  if (move.kind === 'clear13') return 'حركة الملك ومسح المسار';
  if (move.kind === 'split7') return `تقسيم ٧ · ${move.segments?.[0].distance}+${move.segments?.[1].distance}`;
  if (move.kind === 'swap') return 'تبديل جاك';
  if (move.kind === 'burn') return 'حرق بطاقة';
  if (move.kind === 'burnBlocked') return 'حرق بسبب الأمان';
  if (move.kind === 'discard') return 'تخلص من بطاقة';
  return `تحريك ${move.distance} خطوة`;
}
function describeLocation(location: StoneLocation): string {
  if (location.kind === 'finish') return `نهاية ${PLAYER_LABELS[location.owner]} · ${location.slot + 1}`;
  if (location.kind === 'safe') return `أمان ${PLAYER_LABELS[location.owner]}`;
  if (location.kind === 'track') return location.position === 0 ? `أمان ${PLAYER_LABELS[location.section]}` : `المسار ${location.section + 1}:${location.position}`;
  return 'القاعدة';
}

export default App;
