import {useState} from 'react';
import type {SeasonState} from '../types/season';
import type {SecretId} from './coldroomSecrets';
import {availableActions,clueFor,isFinalEve,listeningStage,menuText,mysteryTerms,redNoteFor,signatures,whispers,type MysteryAction} from '../narrative/coldroomMystery';

export type Inspection={season:SeasonState;act:(action:MysteryAction)=>void};
export function inspectionText(s:SeasonState,id:SecretId,body:string){
  const m=s.mystery!;
  switch(id){
    case 'egg_photo_wall':return clueFor(id).firstLook+' '+body;
    case 'egg_alliance_napkin':return '一张沾油餐巾纸，上面写着“本轮绝不互相点名”。'+signatures(s)+' 已拾取。';
    case 'egg_vent_draft':{
      const {solThreshold,solCost}=mysteryTerms(s);
      return m.keys.includes('KEY_SOL12')?'“提前冒芽，旁边的好货可不肯挨着你。最后两席，再沾泥。”':
        '铁网后伸出一根老芽。“先亮 '+solThreshold+' 枚，再留下 '+solCost+' 枚。别拿纽扣糊弄我。”';
    }
    case 'egg_damp_soil':return m.sprout==='timely'?'纸板下拱出了一截芽。后厨的检疫铃响了。':m.sprout==='early'?'芽尖露了出来。刚才还在打招呼的几位都挪远了。':body;
    case 'egg_torn_menu':return menuText(s)||body;
    case 'egg_claw_shadow':return m.heard.includes(listeningStage(s))?whispers[listeningStage(s)]:body;
    default:return body;
  }
}
export function InspectionActions({inspection,id}:{inspection:Inspection;id:SecretId}){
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
  }
  const warning=pending==='report'?'上交证物和老芽薯的位置，永久留任质检。本届立即结束，不能撤回。':
    pending==='buy'?'已验 '+count+' 枚。交出 '+solCost+' 匹斯换退仓条款，余 '+(count-solCost)+' 枚。':
    isFinalEve(s)?'只剩两席。现在催芽，夺冠后接受退仓质检，不能再上交证物。':
    '尚未到终局前夜！现在催芽，重体面的食材信任 −35，本季无法再次催芽，也无法按时退仓。';
  if(pending)return <div className="mystery-paper" role="alert"><strong>复核 / {c.number}</strong>
    <p>{warning}</p><button type="button" onClick={()=>setPending(undefined)}>先等等</button>
    <button type="button" data-mystery-action="confirm" onClick={()=>perform(pending)}>{pending==='buy'?'交付 '+solCost+' 匹斯':pending==='report'?'签字留任':isFinalEve(s)?'确认催芽':'仍要提前催芽'}</button></div>;
  const priceSlip=isPrice&&m.revisited.includes(id);
  const note=redNoteFor(s,id);
  const hint=id==='egg_vent_draft'&&!m.keys.includes('KEY_SOL12')?(count<solThreshold?'持有 '+count+' / '+solThreshold+' 匹斯 · 凑齐再来':'请在赛前或夜巡时交易'):
    id==='egg_claw_shadow'&&m.revised&&!actions.includes('report')?'终局前夜，带上证物和老芽薯的位置来换一份差事。':'';
  return <>
    {priceSlip?<div className="mystery-paper is-gilt" data-mystery-result="receipt">
      <strong>特级溢价回执</strong><b>NO.09　◇ {m.priceAt??count}</b>
      <p>热敏价签上用红蜡笔圈着“09 · 留晚市”。匹斯越多，席价越高。</p>
    </div>:result?<div className="mystery-paper" data-mystery-result={result} role="status">
      <strong>{result==='wipe'?'免粗烹登记':result==='buy'?'SOL-12 · 龙葵素阳性强制退仓':result==='sprout'?'湿泥已封':result==='listen'?'玻璃门内 / '+(listeningStage(s)+1):c.label}</strong>
      <p>{result==='sprout'?m.sprout==='early'?'提前催芽 · 信任下调。':'芽眼朝上，等决赛后送检。':result==='listen'?whispers[listeningStage(s)]:c.result}</p>
    </div>:note&&<span className="mystery-aside">{note}</span>}
    {hint&&<span className="mystery-aside">{hint}</span>}
    {actions.map(action=><button type="button" key={action} data-mystery-action={action}
       onClick={()=>['report','buy','sprout'].includes(action)?setPending(action):perform(action)}>
      {action==='report'?'上交证物与老芽薯位置':action==='sprout'?'用湿泥催芽':action==='receipt'&&isPrice?'拆开热敏价签':c.label}
    </button>)}
  </>;
}
