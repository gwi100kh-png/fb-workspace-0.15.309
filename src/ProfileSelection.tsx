import React,{useRef,useState} from 'react';
import {selectionOrigin,selectionRange} from './profile-selection.mjs';
import type {Profile} from './types';
import './profile-selection.css';

type Props = {
  visible: Profile[];
  checked: Set<string>;
  disabled: boolean;
  onSelect: (ids: Set<string>) => void;
};

export function ProfileSelection({visible,checked,disabled,onSelect}:Props){
  const [preset,setPreset]=useState('50');
  const [custom,setCustom]=useState('');
  const amount=preset||custom;
  const menu=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const origin=selectionOrigin(visible,checked);
  const count=/^[1-9]\d{0,3}$/.test(amount)?Number(amount):0;
  const anchor=visible[origin];
  const blocked=disabled||!visible.length;
  function action(mode:string,label:string){
    const ids=selectionRange(visible,mode,count,origin);
    return <button type="button" disabled={blocked||!ids.length} onClick={()=>{
      if(blocked||!ids.length)return;
      menu.current?.hidePopover();
      trigger.current?.focus({preventScroll:true});
      onSelect(new Set(ids));
    }}>{label}{ids.length>0&&<b>{ids.length}</b>}</button>;
  }
  return <>
    <button type="button" className="profile-action select-trigger" ref={trigger}
      popoverTarget="profile-selection" aria-haspopup="dialog" disabled={blocked}
      title="Выбрать профили по количеству или от первой галочки">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7 12 3 3 7-7"/></svg>
      <span>Выбрать</span>
    </button>
    {!blocked&&<div id="profile-selection" className="profile-selection" ref={menu} role="dialog" aria-label="Выбор профилей" popover="auto">
      <div className="selection-heading"><strong>Выбор профилей</strong>
        <button type="button" popoverTarget="profile-selection" popoverTargetAction="hide" aria-label="Закрыть выбор">×</button>
      </div>
      {action('all','Все видимые')}
      <div className="selection-amount" role="group" aria-label="Количество профилей">
        {['50','100'].map(n=><button type="button" key={n} aria-pressed={preset===n} onClick={()=>{setPreset(n);setCustom('');}}>{n}</button>)}
        <input type="text" inputMode="numeric" autoComplete="off" aria-label="Своё количество"
          placeholder="Своё" value={custom}
          aria-invalid={!count} onChange={e=>{setPreset('');setCustom(e.target.value);}}/>
      </div>
      {!count&&<small role="alert">Введи целое число от 1 до 9999</small>}
      <div className="selection-pair">{action('first','Первые')}{action('last','Последние')}</div>
      <div className="selection-origin">
        {anchor?<><span>От первой галочки включительно</span><strong title={anchor.name}>№{origin+1} · {anchor.name}</strong></>:
          checked.size?'Первая галочка скрыта фильтром':'Поставь галочку, чтобы выбрать от неё вверх или вниз'}
      </div>
      <div className="selection-pair">{action('up','↑ Вверх')}{action('down','↓ Вниз')}</div>
      {checked.size>0&&<small>Новый выбор заменит прежний</small>}
    </div>}
  </>;
}
