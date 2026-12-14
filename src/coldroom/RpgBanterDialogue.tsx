import {useEffect,useRef,useState} from 'react';
import PixelPortrait from './PixelPortrait';
import {getFoodPreset} from '../story/foodRoster';
import type {IngredientBanterProps} from '../story/IngredientBanterStrip';
import RpgDialogueFrame from './RpgDialogueFrame';

/** Roaming-only dialogue; the shared, timed IngredientBanterStrip stays unchanged. */
export default function RpgBanterDialogue({banter,players=[],nominatedIds,winnerIds=[],aiSpeed='1x',reducedMotion=false,preview=false,onDismiss,onShown}:IngredientBanterProps) {
  const [cursor,setCursor]=useState({id:banter.id,line:0}),shown=useRef(new Set<string>()),shownCallback=useRef(onShown);
  shownCallback.current=onShown;
  const lineIndex=cursor.id===banter.id?cursor.line:0,line=banter.lines[lineIndex];
  useEffect(()=>{
    if(typeof document==='undefined'||shown.current.has(banter.id))return;
    shown.current.add(banter.id);shownCallback.current?.();
  },[banter.id]);
  const advance=()=>{if(lineIndex+1<banter.lines.length)setCursor({id:banter.id,line:lineIndex+1});else onDismiss();};
  return <RpgDialogueFrame title="冷库冤家 · 货架边的拌嘴" eyebrow="同室闲话" speaker={getFoodPreset(line.speakerId)?.name??line.speakerId} marker={`banter:${banter.id}`} panelAttributes={{'data-ingredient-banter':banter.id,'data-live-banter':banter.id,'data-banter-preview':preview||undefined}} text={line.text} textKey={`${banter.id}:${lineIndex}`} aiSpeed={aiSpeed} reducedMotion={reducedMotion} preview={preview} onClose={onDismiss} onAdvance={advance}
    portraits={banter.participants.map(id=>{const preset=getFoodPreset(id),player=players.find(item=>item.id===id);return {id,name:preset?.name??id,number:preset?.number,active:id===line.speakerId,art:<PixelPortrait actorId={id} emotion={player?.emotion} eliminated={player?.isAlive===false} chips={player?.pieces?.length} isNominated={nominatedIds?.includes(id)} won={winnerIds.includes(id)} decorative/>};})}
    footer={<>{lineIndex+1} / {banter.lines.length} · 点文字 / 空格：显示全文，再按{lineIndex+1===banter.lines.length?'收起':'换人说话'}</>}/>;
}
