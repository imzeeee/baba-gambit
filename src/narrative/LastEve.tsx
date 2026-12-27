import {useEffect, useId, useRef, useState} from 'react';
import ColdroomJournal from '../coldroom/ColdroomJournal';
import {PencilMark} from '../coldroom/PencilMark';
import {coldroomSecretContext} from '../coldroom/coldroomSecrets';
import {assetUrl, ROOM_ASSETS, SPRITE_ASSETS} from '../coldroom/pixelAssets';
import type {SeasonState} from '../types/season';
import {eveOptions,finalGiftWindow, type EveAction} from './finale';
import {mudLine} from './mudLines';

if (typeof document !== 'undefined') void import('./lastEve.css');

interface LastEveProps {
  season: SeasonState;
  onAction: (action:EveAction)=>void;
  onBack: ()=>void;
}

// A packing slip leaves nothing on the page that the player hasn't found.
// In particular the cashier can stamp a name, never validate its owner.
type Question = {action:EveAction; title:string; line:string; yes:string};

function BoxCut({sprouted,deal}:{sprouted:boolean;deal:boolean}) {
  return <svg className="eve-cut" aria-hidden="true" viewBox="0 0 252 165" fill="none" stroke="#161210" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <path fill="#161210" d="M9 144L57 135 188 127 245 137 207 154 63 160Z"/>
    <path fill="#D99B38" d="M53 132L42 80 15 57 77 48 170 49 220 66 200 131Z"/>
    <path fill="#161210" fillOpacity=".62" d="M47 79L75 57 176 59 201 77 188 126 49 129Z"/>
    <image href={assetUrl(SPRITE_ASSETS['09'].path)} x="77" y="30" width="96" height="110"/>
    {sprouted&&<g fill="#EBE0CA">
      <path d="M125 41Q120 25 116 21Q95 22 90 6Q109 4 118 17Q134 -1 152 6Q146 20 124 22L130 39Z"/>
      <path strokeWidth="1.6" d="M103 12L116 19M124 18L138 10"/>
    </g>}
    {deal&&<g transform="translate(162 16) rotate(9)">
      <path fill="#EBE0CA" d="M0 0H49V32L42 30 36 33 32 29 26 32 18 30 10 33 5 30 0 32Z"/>
      <path d="M8 7V21M14 7V18M19 7V21M27 7V18M31 7V18M39 7V21"/>
    </g>}
    <path fill="#D99B38" d="M42 87L160 93 207 75 199 133 155 151 46 141Z"/>
    <path fill="#161210" fillOpacity=".37" d="M160 93L207 75 199 133 155 151Z"/>
    <path fill="#D99B38" d="M42 86L20 103 134 110 160 93ZM162 93L194 102 234 83 207 75Z"/>
    <path d="M49 91L36 101M56 92L45 100M64 92L54 100M71 92L61 100M80 93L70 100M187 106L184 129M192 105L190 127M175 108L172 135M66 115L65 133M72 121L72 131M85 123L85 131" strokeWidth="1.7"/>
    <g transform="translate(94 108) rotate(-6)">
      <path d="M0 1L42 0 43 28 1 30Z" fill="#EBE0CA"/>
      <path stroke="#C94A38" strokeWidth="4.5" d="M11 7Q3 17 10 23Q21 27 18 10Q15 4 11 7ZM33 14Q23 21 25 11Q30 2 34 10Q35 20 28 23"/>
    </g>
    <path stroke="#D99B38" strokeWidth="3.5" d="M76 33L62 18M63 40L43 37M184 36L202 28M192 44L210 45"/>
  </svg>;
}

export default function LastEve({season,onAction,onBack}: LastEveProps) {
  const options=eveOptions(season);
  const {actors,allies,canSprout,canGift,canTrade,deal,sprouted,accusedId,selected}=options;
  const reply=selected.length?mudLine(selected[selected.length-1],'share'):undefined;
  const self=season.players.find(p=>p.isHuman)!;
  const balance=self.pieces.length;
  const marked=actors.find(p=>p.id===accusedId);
  const final=finalGiftWindow(season);
  const early=season.mystery?.sprout==='early';
  const [page,setPage]=useState<'slip'|'journal'>('slip');
  const [question,ask]=useState<Question>();
  const [message,say]=useState('');
  const root=useRef<HTMLElement>(null);
  const heading=useId();
  const role=question?'confirm':page;
  useEffect(()=>{
    const last=document.activeElement;
    root.current?.focus({preventScroll:true});
    return ()=>{if(last instanceof HTMLElement&&last.isConnected)last.focus({preventScroll:true});};
  },[role]);

  function back() {
    if (question) ask(undefined);
    else if (page==='journal') setPage('slip');
    else if (!deal) onBack();
  }
  function commit(action:EveAction) {
    ask(undefined);
    say(action.type==='gift'?'塞给'+actors.find(a=>a.id===action.id)?.name+'一枚匹斯。':'');
    onAction(action);
  }
  const labelled=question?'再对一遍':page==='journal'?'冷库见闻录':'终局前夜';
  return <section ref={root} className="last-eve" tabIndex={-1} data-last-eve={role}
    aria-label={labelled} aria-modal="true" role="dialog"
    style={{backgroundImage:'url("'+assetUrl(ROOM_ASSETS.potato_box.path)+'")'}}
    onKeyDown={event=>{
      if(event.altKey||event.ctrlKey||event.metaKey)return;
      event.stopPropagation();
      if(event.key==='Escape'){event.preventDefault();back();}
      if(event.repeat&&[' ','Enter'].includes(event.key))event.preventDefault();
      if(event.key==='Tab'){
        const controls=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
        const at=controls.findIndex(el=>el===document.activeElement);
        const next=at<0?(event.shiftKey?controls.length-1:0):(at+controls.length+(event.shiftKey?-1:1))%controls.length;
        controls[next]?.focus();
        event.preventDefault();
      }
    }}>
    {question?<article className="eve-confirm" aria-labelledby={heading}>
      <small>NO.09　·　终局前夜</small>
      <h2 id={heading}>{question.title}</h2>
      <p>{question.line}</p>
      <div>
        <button type="button" data-eve-cancel="" onClick={back}>再想想</button>
        <button type="button" data-eve-confirm={question.action.type} onClick={()=>commit(question.action)}>{question.yes}</button>
      </div>
    </article>:final?<article className="eve-confirm" data-final-scale="">
      <small>收牌前　/　最后两席</small>
      <h2 id={heading}>还差几枚？</h2>
      <p>九号　{balance} PCS<br/>{actors[0].name}　{actors[0].pieces.length} PCS</p>
      <p>纸条已经封口。开桌前还能匀几枚，送出去就拿不回了。收牌时同分，赢牌的排在前头。</p>
      <button type="button" className="eve-option" data-eve-action="gift" data-id={actors[0].id}
        disabled={!canGift} onClick={()=>commit({type:'gift',id:actors[0].id})}>再赠一枚</button>
      <div><button type="button" onClick={back}>回到纸箱</button>
        <button type="button" data-eve-action="seal" onClick={()=>commit({type:'seal'})}>进入决赛</button></div>
    </article>:page==='journal'?<div className="coldroom-dialogue eve-journal">
      <button type="button" data-eve-close-journal="" onClick={back}>收起 ×</button>
      <ColdroomJournal season={season} context={coldroomSecretContext(season)}/>
    </div>:<div className="eve-desk">
      {!deal&&<article className="eve-list" aria-labelledby={heading}>
        <header>
          <small>第 {season.day} 日　/　终局前夜</small>
          <button type="button" data-eve-action="journal" onClick={()=>setPage('journal')}>翻见闻录</button>
        </header>
        <h2 id={heading}>风口递张条</h2>
        <p className="eve-quote">{marked?'「折好了。天亮前，谁来也不换。」':options.fast?'「还是老规矩。往油勺上写个名。」':'老芽薯递来半截铅笔。「谁往海报上抹的油？只许写一个。」'}</p>
        <div className="eve-tally"><strong>留晚市</strong><b>我手里　{balance} PCS</b></div>
        <ol>
          {/* Keep the recipient under the same fingertip when a gift changes rank. */}
          {[...actors].sort((a,b)=>a.codename.localeCompare(b.codename)).map(actor=>{
            const number=actor.foodNumber as keyof typeof SPRITE_ASSETS|undefined;
            const sprite=number&&SPRITE_ASSETS[number];
            return <li key={actor.id} data-marked={marked===actor}>
              <span className="eve-name">{sprite&&<img src={assetUrl(sprite.path)} alt=""/>}{actor.name}<PencilMark season={season} id={actor.id}/></span>
              <b>{actor.pieces.length}</b>
              {!marked?<button type="button" data-eve-action="accuse" data-id={actor.id} aria-label={'指认'+actor.name}
                onClick={()=>ask({action:{type:'accuse',id:actor.id},title:'指认'+actor.name+'？',line:'铅笔头滚进了风口。条子递进去，就没法改口了。',yes:'递给老芽薯'})}>指认</button>:
              marked===actor?<span className="eve-seal">已指认</span>:<span/>}
              <button type="button" data-eve-action="gift" data-id={actor.id} disabled={!canGift}
                aria-label={'转赠'+actor.name+'一枚匹斯'} onClick={()=>commit({type:'gift',id:actor.id})}>赠 1 枚</button>
            </li>;
          })}
        </ol>
        <p className="eve-feedback" role="status">{!balance?'兜里没有匹斯了。':!canGift?'见过「留晚市」价签，才能往别家塞匹斯。':message||'想抬谁的身价，就往谁兜里塞匹斯。'}</p>
        <p className="eve-rule">决赛收牌时按匹斯排头名，平手先看赢家。赛后收缴的那笔不算。</p>
      </article>}
      <aside className="eve-box" data-deal={deal}>
        <div className="eve-tag">
          <BoxCut sprouted={sprouted} deal={deal}/>
          <div><small>NO.09　/　储物纸箱</small>
            <h2>{deal?'交接留底':sprouted?'泥还湿着':'封箱之前'}</h2>
          </div>
        </div>
        {deal?<p data-eve-locked="">风口的位置写在条码背面。后厨收走了纸条，留下半卷空签。<br/>这笔交易已经落了印，不能反悔。</p>:
        <>
          {sprouted?<div className="eve-share">
            {allies.length?<><p>按约分湿泥，最多捎两位。<b>{selected.length} / 2</b></p>
              <div>{allies.map(ally=><button key={ally.id} type="button" data-id={ally.id} data-eve-action="ally"
                aria-pressed={selected.includes(ally.id)} disabled={!selected.includes(ally.id)&&selected.length>=2}
                onClick={()=>commit({type:'ally',id:ally.id})}>
                {selected.includes(ally.id)?'已分':'分给'} {ally.name}
              </button>)}</div>
              {reply&&<p className="eve-mud-line" data-mud-line={reply.id} role="status">
                <strong>{reply.name}</strong>「{reply.text}」
              </p>}</>:
            <p>湿泥糊住了芽眼。今夜没等到约好沾泥的同伴。</p>}
          </div>:<>
            <button className="eve-option" type="button" data-eve-action="sprout" disabled={!canSprout}
              onClick={()=>ask({action:{type:'sprout'},title:'在墙角沾湿泥？',line:'趁交接，把芽眼按进湿泥。沾了泥，就不能再跟后厨交易。',yes:'沾泥静置'})}>
              {early?'芽已冒头':'沾湿泥催芽'}
            </button>
            <p>{canSprout?'天亮前让它闷一宿。也能分给说好一起走的同伴。':early?'沾得太早，这一茬已经藏不住了。':'先翻翻箱底的旧纸板，或去风口问老芽薯。'}</p>
            <button className="eve-option" type="button" data-eve-action="trade" disabled={!canTrade}
              onClick={()=>ask({action:{type:'trade'},title:'把风口位置交出去？',line:'把证物和老芽薯的藏身处交给后厨，换一份贴号的差事。交出去就收不回来了。',yes:'上交，接班'})}>
              跟后厨交易
            </button>
            <p>{canTrade?'交证物，供出老芽薯躲的风口。':'得有证物，也得知道老芽薯躲在哪儿。'}</p>
          </>}
        </>}
        <div className="eve-bottom">
          {!deal&&<button type="button" data-eve-action="back" onClick={back}>回去夜巡</button>}
          <button type="button" data-eve-action="seal" onClick={()=>commit({type:'seal'})}>{deal?'收下条码，接班':sprouted?'封箱，静候天亮':'照常封箱迎战'}</button>
        </div>
      </aside>
    </div>}
  </section>;
}
