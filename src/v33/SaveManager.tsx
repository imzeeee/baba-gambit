import {useState} from 'react';
import {useSaveStore} from '../store/useSaveStore';
import {DIFFICULTY_LABELS,SEASON_MODE_LABELS} from '../v2/types';
import type {SaveRecord,SaveSlotId} from '../v2/saves';
import {getSeasonBackgroundPresentation} from './menuData';

interface SaveSlotCardProps {id:SaveSlotId;index:number;slot:SaveRecord|null;canSave:boolean;onLoad:(id:SaveSlotId)=>void;onSave:(id:SaveSlotId)=>void;onDelete:(id:SaveSlotId)=>void}
export function SaveSlotCard({id,index,slot,canSave,onLoad,onSave,onDelete}:SaveSlotCardProps){
  const background=getSeasonBackgroundPresentation(slot?.snapshot.season);
  return <article className="v33-slot" data-save-slot={id}><h3>手动档案 {index+1}</h3>{slot?<><b>第 {slot.meta.day} 天 · {SEASON_MODE_LABELS[slot.meta.mode]}</b><p data-background-id={background?.id}>品相 · {background?.title??'品相待核'}</p><p>{DIFFICULTY_LABELS[slot.meta.difficulty]} · 存活 {slot.meta.aliveCount} 人 · 匹斯 {slot.meta.playerPieces}</p><time>{new Date(slot.meta.savedAt).toLocaleString('zh-CN',{hour12:false})}</time></>:<p>未留存记录。</p>}<div className="v33-slot-actions"><button className="button" disabled={!slot||slot.meta.ironmanLocked} onClick={()=>onLoad(id)}>读取存档</button><button className="button" disabled={!canSave} onClick={()=>onSave(id)}>覆写</button><button className="text-button" disabled={!slot} onClick={()=>onDelete(id)}>删除</button></div></article>;
}

export default function SaveManager({onLoad,onSave,canSave,notice}:{onLoad:(id:SaveSlotId)=>void;onSave:(id:SaveSlotId)=>void;canSave:boolean;notice?:string|null}){
  const {slots,remove}=useSaveStore(),[confirm,setConfirm]=useState<{id:SaveSlotId;kind:'save'|'delete'}|null>(null);
  return <div className="v33-save-manager"><p>留存记录不改变当前牌序。覆写与删除需要再次确认。</p><div className="v33-slot-grid">{(['slot_1','slot_2','slot_3'] as const).map((id,index)=><SaveSlotCard key={id} id={id} index={index} slot={slots[id]} canSave={canSave} onLoad={onLoad} onSave={target=>slots[target]?setConfirm({id:target,kind:'save'}):onSave(target)} onDelete={target=>setConfirm({id:target,kind:'delete'})}/>)}</div>
    {confirm&&<div className="v33-save-confirm" role="alert"><p>{confirm.kind==='delete'?'删除这份手动档案？此操作无法撤回。':'以当前进度覆写这份手动档案？'}</p><button className="button" onClick={()=>{if(confirm.kind==='delete')remove(confirm.id);else onSave(confirm.id);setConfirm(null);}}>确认{confirm.kind==='delete'?'删除':'覆写'}</button><button className="text-button" onClick={()=>setConfirm(null)}>取消</button></div>}{notice&&<p role="status">{notice}</p>}
  </div>;
}
