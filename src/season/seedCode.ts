import type {SeasonConfig, DifficultyLevel, SeasonMode} from '../v2/types';
import type {BackgroundId} from '../v32/backgrounds';
import type {ChefModifierId} from './chefModifiers';

/** v1 wire alphabet: all letters except I/O, and digits 2–9 (32 symbols). */
export const SEED_CODE_ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const SEED_CODE_VERSION=1 as const;
/** Wire order is permanent; presentation order must never change these bits. */
export const SEED_CHEF_MODIFIERS:readonly ChefModifierId[]=['overexposed','double_grudge','tight_pantry','master_chef_ai','iron_stakes'];
const backgrounds:readonly SeedBackgroundId[]=['plain','forensic_auditor','debt_broker','insolvency_risk'];
const modes:readonly SeasonMode[]=['grand_5d','compact_3d'];
const difficulties:readonly DifficultyLevel[]=['rookie','pro','god'];

export type SeedBackgroundId=BackgroundId|'plain';
export type SeedCodeInput=Pick<SeasonConfig,'rngSeed'>&Partial<Omit<SeasonConfig,'rngSeed'>>&{backgroundId?:SeedBackgroundId;modifierMask?:number};
export interface SeedCodeData {
  version:typeof SEED_CODE_VERSION;
  rngSeed:number;
  modifierMask:number;
  chefModifiers:ChefModifierId[];
  backgroundId:SeedBackgroundId;
  config:SeasonConfig;
}
export type SeedCodeResult={ok:true;code:string;value:SeedCodeData}|{ok:false;error:string};
const invalid=(error:string):SeedCodeResult=>({ok:false,error});

export function chefModifierMask(ids:readonly ChefModifierId[]=[]):number {
  if(!Array.isArray(ids)||ids.some(id=>!SEED_CHEF_MODIFIERS.includes(id)))throw new Error('主厨特调词条无效。');
  return SEED_CHEF_MODIFIERS.reduce((mask,id,index)=>ids.includes(id)?mask|1<<index:mask,0);
}
export function chefModifiersFromMask(mask:number):ChefModifierId[] {
  if(!Number.isInteger(mask)||mask<0||mask>31)throw new Error('主厨特调掩码必须介于 0 与 31。');
  return SEED_CHEF_MODIFIERS.filter((_,index)=>(mask&1<<index)!==0);
}

/** CRC-5, polynomial x^5+x^2+1, MSB first, initial register 11111.
 * Covers all 40 body bits and all 5 chef bits, including leading zeroes.
 * This is an error-detection code, not an authentication signature. */
function checksum(symbols:readonly number[]):number {
  let crc=31;
  for(const symbol of symbols)for(let bit=4;bit>=0;bit--){
    const feedback=(crc>>>4)^((symbol>>>bit)&1);
    crc=(crc<<1)&31;
    if(feedback&1)crc^=5;
  }
  return crc;
}
function base32Body(value:number):number[] {
  const digits=Array<number>(8).fill(0);
  for(let index=7;index>=0;index--){digits[index]=value%32;value=Math.floor(value/32);}
  return digits;
}

/** 40 body bits = uint32 seed + version2 + mode1 + difficulty2 + origin2 + rules1.
 * The two suffix symbols are chef-mask5 + CRC5. Integer arithmetic stays <2^40;
 * no signed 32-bit coercion is ever applied to the seed. */
export function encodeSeedCode(input:SeedCodeInput):string {
  const {rngSeed}=input;
  if(!Number.isInteger(rngSeed)||rngSeed<0||rngSeed>0xffffffff)throw new Error('随机种子必须为 32 位无符号整数。');
  const mode=modes.indexOf(input.mode??'grand_5d'),difficulty=difficulties.indexOf(input.difficulty??'pro');
  const background=backgrounds.indexOf(input.backgroundId??'forensic_auditor');
  if(mode<0||difficulty<0||background<0)throw new Error('种子码的赛制、难度或品相配置无效。');
  if(input.modifierMode!==undefined&&!['off','random'].includes(input.modifierMode))throw new Error('规则词条模式无效。');
  if(input.ruleModifiers!==undefined&&typeof input.ruleModifiers!=='boolean')throw new Error('规则词条开关无效。');
  const mask=input.modifierMask??chefModifierMask(input.chefModifiers);
  chefModifiersFromMask(mask);
  if(input.modifierMask!==undefined&&input.chefModifiers!==undefined&&mask!==chefModifierMask(input.chefModifiers))throw new Error('主厨特调词条与掩码不一致。');
  const rules=input.modifierMode==='random'||input.modifierMode===undefined&&input.ruleModifiers===true?1:0;
  const flags=SEED_CODE_VERSION*64+mode*32+difficulty*8+background*2+rules;
  const body=base32Body(rngSeed*256+flags),crc=checksum([...body,mask]);
  return `BABA-${body.map(value=>SEED_CODE_ALPHABET[value]).join('')}-${SEED_CODE_ALPHABET[mask]}${SEED_CODE_ALPHABET[crc]}`;
}

/** Accept whitespace, omitted/extra ASCII hyphens and lowercase. Never throw on user text. */
export function parseSeedCode(raw:unknown):SeedCodeResult {
  if(typeof raw!=='string')return invalid('请输入冷库种子码。');
  if(raw.length>256)return invalid('种子码过长，请检查粘贴内容。');
  const compact=raw.replace(/[\s-]/g,'').toUpperCase();
  if(!compact)return invalid('请输入冷库种子码。');
  if(!compact.startsWith('BABA'))return invalid('种子码应以 BABA 开头。');
  const payload=compact.slice(4);
  if(payload.length!==10)return invalid('种子码应为 BABA-8位种子-2位配置校验码。');
  const symbols=Array.from(payload,char=>SEED_CODE_ALPHABET.indexOf(char));
  if(symbols.some(value=>value<0))return invalid('种子码含无效字符；请勿使用 0、O、1、I 或标点。');
  if(checksum(symbols.slice(0,9))!==symbols[9])return invalid('种子码校验未通过，请核对每个字符。');
  const body=symbols.slice(0,8).reduce((value,symbol)=>value*32+symbol,0),flags=body%256;
  const version=Math.floor(flags/64);
  if(version!==SEED_CODE_VERSION)return invalid('此种子码版本暂不支持，请更新游戏或重新复制。');
  const mode=modes[Math.floor(flags/32)%2]!,difficulty=difficulties[Math.floor(flags/8)%4];
  if(!difficulty)return invalid('种子码中的难度配置无效，请重新复制。');
  const rngSeed=Math.floor(body/256),modifierMask=symbols[8]!,chefModifiers=chefModifiersFromMask(modifierMask);
  const backgroundId=backgrounds[Math.floor(flags/2)%4]!;
  const config:SeasonConfig={mode,difficulty,rngSeed,days:mode==='grand_5d'?5:3,initialPlayerCount:mode==='grand_5d'?8:6,
    modifierMode:flags%2?'random':'off',chefModifiers:[...chefModifiers],seedCodeImported:true,playMode:'story',skipStory:false};
  const code=`BABA-${payload.slice(0,8)}-${payload.slice(8)}`;
  return {ok:true,code,value:{version:SEED_CODE_VERSION,rngSeed,modifierMask,chefModifiers,backgroundId,config}};
}

export interface SeedLocation {search?:string;hash?:string;href?:string}
/** Read-only URL import. The caller decides when to start; no storage/history is touched. */
export function readSeedChallenge(input:string|SeedLocation):SeedCodeResult|null {
  try{
    let search='',hash='';
    if(typeof input==='string'){
      if(input.length>8192)return invalid('挑战链接过长，请只粘贴种子码。');
      if(input.startsWith('?'))search=input;
      else if(input.startsWith('#'))hash=input;
      else{const url=new URL(input,'https://challenge.invalid/');if(!['https:','http:'].includes(url.protocol))return invalid('挑战链接格式无效。');search=url.search;hash=url.hash;}
    }else if(input&&typeof input==='object'){
      if(input.search===undefined&&input.hash===undefined&&input.href)return readSeedChallenge(input.href);
      search=input.search??'';hash=input.hash??'';
    }else return null;
    if(typeof search!=='string'||typeof hash!=='string'||search.length+hash.length>8192)return invalid('挑战链接格式无效。');
    const question=hash.indexOf('?');
    const hashQuery=question>=0?hash.slice(question+1):hash.replace(/^#\/?/,'');
    const querySeeds=new URLSearchParams(search).getAll('seed'),hashSeeds=new URLSearchParams(hashQuery).getAll('seed');
    if(querySeeds.length>1||hashSeeds.length>1)return invalid('挑战链接包含重复种子，请保留一份种子码。');
    if(!querySeeds.length&&!hashSeeds.length)return null;
    const query=querySeeds.length?parseSeedCode(querySeeds[0]):null,fragment=hashSeeds.length?parseSeedCode(hashSeeds[0]):null;
    if(query&&fragment){if(!query.ok)return query;if(!fragment.ok)return fragment;if(query.code!==fragment.code)return invalid('挑战链接包含两个不同种子，请重新复制。');}
    return query??fragment;
  }catch{return invalid('挑战链接格式无效，请重新复制。');}
}

/** Rebuild from the exact current pathname, preserving GitHub Pages subdirectories.
 * Discard debug/QA/other query state, URL credentials and hash; never navigate. */
export function buildSeedChallengeLink(code:string,baseHref?:string):string {
  const parsed=parseSeedCode(code);if(!parsed.ok)throw new Error(parsed.error);
  const base=baseHref??(typeof window!=='undefined'?window.location.href:undefined);
  if(!base)throw new Error('当前环境无法生成挑战链接，请复制种子码。');
  let url:URL;try{url=new URL(base);}catch{throw new Error('当前页面地址无效，请复制种子码。');}
  if(!['https:','http:'].includes(url.protocol))throw new Error('此页面无法生成挑战链接，请复制种子码。');
  url.username='';url.password='';url.search='';url.hash='';url.searchParams.set('seed',parsed.code);
  return url.href;
}
