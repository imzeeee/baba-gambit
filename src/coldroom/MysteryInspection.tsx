import {eveWindow} from '../narrative/finale';
import {useState} from 'react';
import type {SeasonState} from '../types/season';
import type {SecretId} from './coldroomSecrets';
import {availableActions,clueFor,isFinalEve,listeningStage,elderConfession,menuText,mysteryTerms,redNoteFor,signatures,whispers,type MysteryAction} from '../narrative/coldroomMystery';

export type Inspection={season:SeasonState;act:(action:MysteryAction)=>void};
export function inspectionText(s:SeasonState,id:SecretId,body:string){
  const m=s.mystery!;
  switch(id){
    case 'egg_box_mirror':return m.sprout==='none'?body:'我往左挪了挪，镜子里那截绿芽也跟着挪了挪。不是镜面上的菜叶。';
    case 'egg_photo_wall':return clueFor(id).firstLook+' '+body;
    case 'egg_alliance_napkin':return body+' 我把干净那一角折了起来。'+signatures(s);
    case 'egg_vent_draft':{
      const {solThreshold,solCost}=mysteryTerms(s);
      if(m.elderConfessed)return '老芽薯把照片推回来，闭上眼。「别把我也夹进你那本子里。」';
      if(m.keys.includes('KEY_SOL12'))return '“提前冒芽，旁边的好货可不肯挨着你。等最后一回敲门，再沾泥。”';
      const awake=s.players.some(p=>p.isHuman&&p.pieces.length>=solThreshold);
      return (awake?'匹斯一响，老芽薯两只眼睛都睁开了。':'老芽薯闭眼装死。隔了半晌，铁网里打了个嗝。')+
        '“先亮 '+solThreshold+' 枚，再留下 '+solCost+' 枚。别拿纽扣糊弄我。”';
    }
    case 'egg_damp_soil':return m.sprout==='timely'?'纸板下拱出了一截芽。后厨的检疫铃响了。':m.sprout==='early'?'芽尖露了出来。刚才还在打招呼的几位都挪远了。':body;
    case 'egg_torn_menu':return menuText(s)?'门底下冒出半张蓝纸。背面的字都透过来了。':m.keys.includes('KEY_PRICE')?'一张卷着边的白纸从门底挤了出来，正好烫到脚。':body;
    case 'egg_claw_shadow':return m.heard.includes(listeningStage(s))?whispers[listeningStage(s)]:body;
    default:return body;
  }
}
export function InspectionActions({inspection,id,unfold}:{inspection:Inspection;id:SecretId;unfold:()=>void}){
  const [pending,setPending]=useState<MysteryAction>(),[result,setResult]=useState<MysteryAction>();
  const {season:s,act}=inspection,m=s.mystery!,c=clueFor(id);
  const actions=availableActions(s,id),count=s.players.find(p=>p.isHuman)!.pieces.length;
  const {solThreshold,solCost}=mysteryTerms(s);
  const isPrice=id==='egg_torn_menu'&&m.keys.includes('KEY_PRICE');
  function perform(a:MysteryAction){
    if(!actions.includes(a))return;
    setPending(undefined);
    act(a);
    setResult(a);
    if(a==='lift'||a==='receipt')unfold();
  }
  const warning=pending==='report'?'上交证物和老芽薯的位置，永久留任质检。本届立即结束，不能撤回。':
    pending==='buy'?'已验 '+count+' 枚。交出 '+solCost+' 匹斯，听他讲东边的门路。还剩 '+(count-solCost)+' 枚。':
    (isFinalEve(s)||eveWindow(s))?'现在催芽，收牌后送去退仓质检，不能再上交证物。':
    '尚未到终局前夜！现在催芽，重体面的食材信任 −35，本季无法再次催芽，也无法按时退仓。';
  if(pending)return <div className="mystery-paper" role="alert"><strong>复核 / {c.number}</strong>
    <p>{warning}</p><button type="button" onClick={()=>setPending(undefined)}>先等等</button>
    <button type="button" data-mystery-action="confirm" onClick={()=>perform(pending)}>{pending==='buy'?'交付 '+solCost+' 匹斯':pending==='report'?'签字留任':(isFinalEve(s)||eveWindow(s))?'确认催芽':'仍要提前催芽'}</button></div>;
  const paperRead=m.revisited.includes(id)&&(id==='egg_damp_soil'||(id==='egg_torn_menu'&&(isPrice||!!menuText(s))));
  const note=redNoteFor(s,id);
  const hint=id==='egg_vent_draft'&&!m.keys.includes('KEY_SOL12')?(count<solThreshold?'持有 '+count+' / '+solThreshold+' 匹斯 · 凑齐再来':'请在赛前或夜巡时交易'):
    id==='egg_claw_shadow'&&m.revised&&!actions.includes('report')?'终局前夜，带上证物和老芽薯的位置来换一份差事。':'';
  return <>
    {paperRead&&<button type="button" data-paper-reopen onClick={unfold}>{id==='egg_damp_soil'?'再翻纸板':'再看门缝单据'}</button>}
    {result&&result!=='lift'&&result!=='receipt'?<div className="mystery-paper" data-mystery-result={result} role="status">
      <strong>{result==='confront'?'老芽薯松了口':result==='buy'?'老芽薯把匹斯揣进了皮里':result==='sprout'?'湿泥已封':result==='listen'?'玻璃门内 / '+(listeningStage(s)+1):c.label}</strong>
      <p>{result==='confront'?elderConfession:result==='buy'?c.redNote:result==='sprout'?m.sprout==='early'?'提前催芽 · 信任下调。':'芽眼朝上，等决赛后送检。':result==='listen'?whispers[listeningStage(s)]:note||c.result}</p>
    </div>:note&&<span className="mystery-aside">{note}</span>}
    {hint&&<span className="mystery-aside">{hint}</span>}
    {actions.map(action=><button type="button" key={action} data-mystery-action={action}
       onClick={()=>['report','buy','sprout'].includes(action)?setPending(action):perform(action)}>
      {action==='report'?'上交证物与老芽薯位置':action==='sprout'?'用湿泥催芽':action==='confront'?'把冠军照和擦下的油给他看':action==='receipt'&&isPrice&&!menuText(s)?'拆开热敏价签':c.label}
    </button>)}
  </>;
}
