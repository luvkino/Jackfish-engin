// @vitest-environment jsdom
import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it} from 'vitest';
import App from './App';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
let container:HTMLDivElement;
let root:Root;
const click=(element:Element|null)=>{if(!element)throw new Error('Expected UI element was not rendered');act(()=>{element.dispatchEvent(new MouseEvent('click',{bubbles:true}));});};
const press=(element:Element|null,key:string)=>{if(!(element instanceof HTMLElement||element instanceof SVGElement))throw new Error('Expected keyboard-operable UI element was not rendered');act(()=>{(element as HTMLElement).focus();element.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));});};
beforeEach(()=>{container=document.createElement('div');document.body.append(container);root=createRoot(container);act(()=>{root.render(<App/>);});});
afterEach(()=>{act(()=>root.unmount());container.remove();});

it('renders every engine route coordinate and all private finish slots on the pixel board',()=>{
 expect(container.querySelectorAll('.track-cell')).toHaveLength(76);
 expect(container.querySelectorAll('.finish-cell')).toHaveLength(16);
 for(const player of ['الأحمر','الأزرق','الأخضر','الأسود'])expect(container.querySelector(`[aria-label="${player}، موقع 18"]`)).not.toBeNull();
 expect(container.querySelector('.pixel-board')).not.toBeNull();
});

it('manual board edits are undoable and redoable',()=>{
 const small=container.querySelector('.stone-chip small');expect(small?.textContent).toBe('خارج');
 click(container.querySelector('[aria-label="الأحمر، موقع 1"]'));
 expect(container.querySelector('.stone-chip small')?.textContent).toBe('1:1');
 click([...container.querySelectorAll('button')].find(button=>button.textContent?.includes('تراجع'))??null);
 expect(container.querySelector('.stone-chip small')?.textContent).toBe('خارج');
 click([...container.querySelectorAll('button')].find(button=>button.textContent?.includes('إعادة'))??null);
 expect(container.querySelector('.stone-chip small')?.textContent).toBe('1:1');
});

it('pixel board cells support keyboard activation as well as pointer input',()=>{
 const firstCell=container.querySelector('[aria-label="الأحمر، موقع 1"]');
 press(firstCell,'Enter');
 expect(container.querySelector('.stone-chip small')?.textContent).toBe('1:1');
});

it('manual editing cannot place a stone in a foreign or occupied finish slot',()=>{
 click(container.querySelector('[aria-label="مسار نهاية الأزرق، خانة 1"]'));
 expect(container.querySelector('.stone-chip small')?.textContent).toBe('خارج');
 click(container.querySelector('[aria-label="مسار نهاية الأحمر، خانة 1"]'));
 expect(container.querySelector('.stone-chip small')?.textContent).toBe('نهاية');
 click(container.querySelectorAll('.stone-chip')[1]);
 click(container.querySelector('[aria-label="مسار نهاية الأحمر، خانة 1"]'));
 expect(container.querySelectorAll('.stone-chip small')[1]?.textContent).toBe('خارج');
});

it('manual hands show separately identified duplicate cards and remove only the selected copy',()=>{
 const ace=container.querySelector('[title="إضافة أو إزالة آس"]');click(ace);click(ace);
 const copies=[...container.querySelectorAll('.card-instance-remove[aria-label="حذف نسخة آس"]')];expect(copies).toHaveLength(2);
 const ids=copies.map(card=>card.getAttribute('data-card-id'));expect(ids[0]).not.toBe(ids[1]);
 click(copies[0]);
 const remaining=[...container.querySelectorAll('.card-instance-remove[aria-label="حذف نسخة آس"]')];expect(remaining).toHaveLength(1);expect(remaining[0].getAttribute('data-card-id')).toBe(ids[1]);
});

it('automatic match mode deals hands and blocks manual turn, hand, and board edits',()=>{
 click([...container.querySelectorAll('button')].find(button=>button.textContent?.includes('ابدأ التوزيع التلقائي'))??null);
 expect(container.querySelector('.match-banner')?.textContent).toContain('التوزيع 1 من ٣');
 const turnSelect=container.querySelector('.toolbar-right select') as HTMLSelectElement;expect(turnSelect.disabled).toBe(true);
 const card=container.querySelector('.cards .card') as HTMLButtonElement;const wasInHand=card.classList.contains('in-hand');click(card);expect(card.classList.contains('in-hand')).toBe(wasInHand);
 click(container.querySelector('[aria-label="الأحمر، موقع 1"]'));expect(container.querySelector('.stone-chip small')?.textContent).toBe('خارج');
 expect([...container.querySelectorAll('button')].some(button=>button.textContent?.includes('تحميل وضع تجريبي'))).toBe(false);
});

it('plays legal moves and required discards through a full deal before dealing the next batch',()=>{
 click([...container.querySelectorAll('button')].find(button=>button.textContent?.includes('ابدأ التوزيع التلقائي'))??null);
 expect(container.querySelector('.match-banner .deal-state')?.textContent).toContain('1 من ٣');
 for(let turn=0;turn<32&&container.querySelector('.match-banner .deal-state')?.textContent?.includes('1 من ٣');turn++){
  const koushPass=[...container.querySelectorAll('.koush-controls button')].find(button=>button.textContent?.includes('متابعة اللعب'));
  if(koushPass){click(koushPass);continue;}
  const legal=container.querySelector('.legal-move-option');
  if(legal){click(legal);continue;}
  const discard=container.querySelector('.discard-controls .discard-card');
  if(discard){click(discard);continue;}
  throw new Error('Expected an available legal move or forced discard for the active player');
 }
 expect(container.querySelector('.match-banner .deal-state')?.textContent).toContain('2 من ٣');
 expect(container.querySelector('.match-banner')?.textContent).not.toContain('انتهت المباراة');
});

it('recorded card moves appear in game history and undo/redo restores them',()=>{
 click(container.querySelector('[title="إضافة أو إزالة آس"]'));
 expect(container.querySelectorAll('.candidate')).not.toHaveLength(0);
 click(container.querySelector('.play-move'));
 expect(container.querySelector('.history-panel .count-pill')?.textContent).toBe('1');
 click([...container.querySelectorAll('button')].find(button=>button.textContent?.includes('تراجع'))??null);
 expect(container.querySelector('.history-panel .count-pill')?.textContent).toBe('0');
 click([...container.querySelectorAll('button')].find(button=>button.textContent?.includes('إعادة'))??null);
 expect(container.querySelector('.history-panel .count-pill')?.textContent).toBe('1');
});

it('sound toggle is available and changes to mute without affecting match state',()=>{
 const toggle=container.querySelector('.sound-toggle') as HTMLButtonElement;
 expect(toggle.getAttribute('aria-pressed')).toBe('true');
 click(toggle);
 expect(container.querySelector('.sound-toggle')?.getAttribute('aria-pressed')).toBe('false');
});
