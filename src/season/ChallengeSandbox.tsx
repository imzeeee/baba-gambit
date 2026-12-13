import {useState} from 'react';
import {CHEF_MODIFIERS,type ChefModifierId} from './chefModifiers';
import {encodeSeedCode,parseSeedCode} from './seedCode';
export default function ChallengeSandbox({onStickerPreview,onChefPreview}:{onStickerPreview?:()=>void;onChefPreview?:(ids:ChefModifierId[])=>void}){
 const [ids,setIds]=useState<ChefModifierId[]>([]),[code,setCode]=useState(''),[unlocked,setUnlocked]=useState(false);
 const parsed=code?parseSeedCode(code):null;
 return <section data-debug-v46 aria-label="v4.6 贴纸/种子/词条沙盒"><h3>v4.6 贴纸 / 种子 / 词条沙盒</h3><p>这里的勾选与预览不写入正式存档；试打结束后可返回主菜单还原。</p><div className="global-debug-grid"><button data-debug-sticker-preview onClick={onStickerPreview}>预览贴纸盖章提示条</button><button onClick={()=>setUnlocked(v=>!v)}>临时解锁主厨特调 · {unlocked?'已解锁':'未解锁'}</button></div>{unlocked&&<fieldset>{CHEF_MODIFIERS.map(item=><label key={item.id}><input type="checkbox" checked={ids.includes(item.id)} onChange={()=>setIds(v=>v.includes(item.id)?v.filter(id=>id!==item.id):[...v,item.id])}/>{item.name}</label>)}<button onClick={()=>onChefPreview?.(ids)}>隔离试打当前特调</button></fieldset>}<div className="global-debug-grid"><button onClick={()=>setCode(encodeSeedCode({rngSeed:460046,chefModifiers:ids,backgroundId:'forensic_auditor',modifierMode:'off'}))}>生成试印种子码</button><label>校验种子码<input aria-label="沙盒种子码" value={code} onChange={e=>setCode(e.target.value)}/></label></div>{parsed&&<p role="status">{parsed.ok?`校验通过 · ${parsed.code} · ${parsed.value.chefModifiers.length} 项特调`:parsed.error}</p>}</section>;
}
