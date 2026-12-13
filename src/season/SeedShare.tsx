import {useEffect,useRef,useState} from 'react';
import type {SeasonConfig} from '../v2/types';
import {buildSeedChallengeLink,encodeSeedCode,parseSeedCode,type SeedBackgroundId} from './seedCode';
import {copySeedShareText} from './seedClipboard';
if(typeof document!=='undefined')void import('./seedShare.css');

export interface SeedShareProps {config?:SeasonConfig;backgroundId?:SeedBackgroundId;code?:string;className?:string}
/** Compact enough for the pause/save drawer and result receipt. Never writes a save. */
export default function SeedShare({config,backgroundId,code,className=''}:SeedShareProps){
  let canonical='';
  try{if(code){const parsed=parseSeedCode(code);if(parsed.ok)canonical=parsed.code;}else if(config)canonical=encodeSeedCode({...config,backgroundId});}catch{/* Legacy or invalid configurations cannot produce a misleading share code. */}
  const [feedback,setFeedback]=useState(''),[pending,setPending]=useState(false);
  const generation=useRef(0),clearFeedback=useRef<ReturnType<typeof setTimeout>>();
  useEffect(()=>{generation.current++;setFeedback('');setPending(false);clearTimeout(clearFeedback.current);return()=>{generation.current++;clearTimeout(clearFeedback.current);};},[canonical]);
  const copy=async(kind:'code'|'link')=>{
    if(pending)return;
    const current=++generation.current;clearTimeout(clearFeedback.current);setPending(true);setFeedback('');
    let success=false;
    try{success=await copySeedShareText(kind==='code'?canonical:buildSeedChallengeLink(canonical));}catch{/* Link generation also has an inline failure state. */}
    if(generation.current!==current)return;
    setPending(false);setFeedback(success?(kind==='code'?'已复制种子码':'已复制挑战链接'):'复制失败，请选择种子码手动复制');
    if(success)clearFeedback.current=setTimeout(()=>{if(generation.current===current)setFeedback('');},2200);
  };
  if(!canonical)return null;
  return <section className={`seed-share ${className}`.trim()} aria-label="冷库种子分享" data-seed-share={canonical}>
    <div className="seed-share-row"><code aria-label="本局冷库种子码" tabIndex={0}>{canonical}</code><div className="seed-share-actions"><button type="button" disabled={pending} onClick={()=>void copy('code')}>复制种子码</button><button type="button" disabled={pending} onClick={()=>void copy('link')}>复制挑战链接</button></div></div>
    <span className="seed-share-feedback" role="status" aria-live="polite" data-copy-failed={feedback.startsWith('复制失败')||undefined}>{feedback}</span>
  </section>;
}
