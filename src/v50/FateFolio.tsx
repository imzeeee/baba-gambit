import {useState} from 'react';
import PixelPortrait from '../coldroom/PixelPortrait';
import type {ColdroomLibrary} from '../story/library';
import {fateNames as titles,type FateReceipt} from '../narrative/finale';
import {INGREDIENTS} from './archiveData';

// A reverse belongs to the ingredient, never to the current seed's assignment.
export const REVERSE_NOTES:Record<string,[string,string]>={
  'lin-mo':['烫金腰封','“五等那张是借的。底下有个半价戳，别揭，肉会跟着掉。”'],
  'lu-xiao':['单片镜','镜片是从价牌上抠下来的。一到晚上，左眼就映出个倒着的零。'],
  'su-wan':['三份口供','每剥一层就露出一份新誓词。剥到心，里头包着一小撮止泪的盐。'],
  'chen-yu':['火气','把骂得最凶的那几位都写在筐底。着凉的夜里，偷偷挨个给它们暖脚。'],
  'xia-zhi':['空心','“别敲。里面空了半截。小七听见了，夜里就要搬进来。”'],
  'zhou-mingyuan':['旧秤砣','把一小块姜掰下来，塞进秤砣的空肚子。此后天天来问它长芽没有。'],
  'gu-an':['十二格纸托','“原先一家十二口。你把灯关小点，我想听听隔壁还有没有响。”'],
  'frost-saury':['潮水表','每次化霜都按潮水涨落记。第七回退潮，在排水口试着往上游了一寸。'],
  'human':['半张旧签','我没进过这间库。条码底下那圈泥却早就干了，压着半枚别人的芽眼。'],
  'red-lobster':['两副绳结','大钳子上的绳早松了。留着那两个活结，好让同车的小虾认得回筐的路。'],
  'bitter-melon':['私房糖','每道褶子里都夹着甜瓜送的一粒糖。缝得太深，馋了也舍不得拆。'],
  'solo-garlic':['独头','“散装柜那几个老喊我大哥。我得装没听见，认了亲就要拆瓣。”'],
  'golden-durian':['棉手套','有人拿块破布裹住了最尖的那根刺。后来才知道，布是它自己缝的。'],
  'soft-tofu':['小方格','每抖一回，卤水就往隔壁流一点。洇透的两张底牌，倒着也看得清。'],
  'blue-cheese':['藏种','冷风口里养了一小块面包。每夜掰点自己的蓝纹喂它，已经爬满半面墙。'],
  'nine-lotus':['第九孔','八个孔里藏着八张字条。第九个孔朝着风口，专等人来低声报数。'],
  'fresh-lemon':['无字欠条','收回来全是白纸。往灯下一烘，满纸都是拿自己汁水写的欠条。'],
};

const memories=[
  ['coarse','免粗烹','冷猪油底下，多一个「粗」。'],
  ['price','PCS 份数','秤码圈了头名，给晚市留菜。'],
  ['elder','前代犹大','风口那位也戴过领班的围裙。'],
  ['swap','09 号顶包案','泥印拖进垃圾道，旧签贴到了我身上。'],
] as const;

export function ProvenNotes({library}:{library:ColdroomLibrary}){
  const known=library.breaches??[];
  return <section className="folio-notes" aria-label="已证破口">
    <h4>已证破口 <small>{known.length} / 4</small></h4>
    {memories.map(([id,title,text],index)=>{
      const unlocked=known.includes(id);
      return <div key={id} data-breach={id} data-unlocked={unlocked}>
        <b>{unlocked?title:'纸条 0'+(index+1)}</b>
        <span>{unlocked?text:'待查'}</span>
      </div>;
    })}
  </section>;
}

export function FateStamps({library,open}:{library:ColdroomLibrary;open:(receipt:FateReceipt)=>void}){
  return <nav className="folio-stamps" aria-label="四枚结局章">
    {(['A','B','C','D'] as const).map(id=>{
      const ticket=library.fates?.[id];
      return <button type="button" key={id} data-fate-stamp={id} data-unlocked={!!ticket}
        disabled={!ticket} aria-label={id+(ticket?' · 回看'+titles[id]:' · 待盖章')} onClick={()=>ticket&&open(ticket)}>
        <b>{id}</b><span>{ticket?titles[id]:'待盖章'}</span>
      </button>;
    })}
  </nav>;
}

export function IngredientSeal({food,library}:{food:typeof INGREDIENTS[number];library:ColdroomLibrary}){
  const [back,setBack]=useState(false);
  const record=library.roster[food.id],seen=!!record?.appearances;
  const open=seen&&!!library.secretBacks?.includes(food.id);
  const [subject,note]=REVERSE_NOTES[food.id]!;
  return <article data-ingredient={food.id} data-collected={seen} data-side={open&&back?'back':'face'}>
    <button type="button" data-flip-secret={food.id} disabled={!open} aria-pressed={open&&back}
      onClick={()=>setBack(!back)} aria-label={'NO.'+food.number+' '+(seen?food.name:'待收集')+(open?(back?' · 翻回正面':' · 翻看背面'):' · 待拆封')}>
      <small>NO.{food.number}</small>
      {open&&back?<span className="folio-reverse" data-secret-back={food.id}>
        <b>{subject}</b>{note}
      </span>:<>
        <PixelPortrait actorId={food.id}/>
        <b>{seen?food.name:'待收集'}</b>
        <small>{seen?'出场 '+record.appearances+' · 淘汰 '+record.eliminations:'尚未同桌'}</small>
      </>}
      <span className="folio-corner">{open?(back?'翻回正面':'揭开背面'):'背签未拆'}</span>
    </button>
  </article>;
}
