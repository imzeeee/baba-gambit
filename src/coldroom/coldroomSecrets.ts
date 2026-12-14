import {getBackgroundPresentation,type BackgroundId} from '../v32/backgrounds';
import type {SeasonState} from '../types/season';

export type SecretStage=0|1|2;
export type SecretRoomId='central_hall'|'shelf_alcove'|'waiting_room'|'kitchen_door'|'potato_box';
/** The caller supplies already-public elimination receipts, never a roster or hidden AI state. */
export interface SecretPhoto {id:string;name:string;quote?:string}
export interface SecretContext {stage:SecretStage;qualityId?:BackgroundId;eliminated?:readonly SecretPhoto[]}
export const SECRET_ROOM_NAMES:Readonly<Record<SecretRoomId,string>>={central_hall:'中央筛选大厅',shelf_alcove:'货架暗角',waiting_room:'死斗候场小黑屋',kitchen_door:'后厨磨砂玻璃门',potato_box:'NO.09 的储物纸箱'};
export type SecretIconId='scale'|'soil'|'mirror'|'photos'|'poster'|'vent'|'napkin'|'scratches'|'toothpick'|'menu'|'claw'|'memo';
export const COLDROOM_SECRETS=[
  {id:'egg_market_scale',roomId:'potato_box',title:'偏心菜场老秤',hint:'纸箱旁，有个不肯挪窝的指针。',minStage:0,icon:'scale',body:'称重指针永远停在“特价 1.8 元/斤”，底座贴着“嫌轻的请自带泥巴”。'},
  {id:'egg_damp_soil',roomId:'potato_box',title:'箱底半撮湿泥',hint:'箱底还藏着一点雨后的气味。',minStage:0,icon:'soil',body:'从破塑料袋带进来的最后一点泥土，闻起来像雨夜马路边的自由。'},
  {id:'egg_box_mirror',roomId:'potato_box',title:'缺角化妆小镜',hint:'角落有一道不完整的反光。',minStage:0,icon:'mirror',body:''},
  {id:'egg_photo_wall',roomId:'central_hall',title:'历届淘汰照片墙',hint:'墙上整整齐齐，空位也很体面。',minStage:0,icon:'photos',body:''},
  {id:'egg_rule_poster',roomId:'central_hall',title:'泛黄入库须知',hint:'红墨遮住了须知的后半句。',minStage:0,icon:'poster',body:'印着“严禁在顶灯下超过 72 小时”，但后半句“否则可能产生不可食用的……”被红墨水涂掉了。'},
  {id:'egg_vent_draft',roomId:'shelf_alcove',title:'嗡嗡冷风口',hint:'顺着低低的节拍，找一片枯叶。',minStage:0,icon:'vent',body:'贴耳能听见微弱的冷库压缩机节拍，风口铁网上卡着一根前任卷心菜留下的枯叶。'},
  {id:'egg_alliance_napkin',roomId:'shelf_alcove',title:'揉皱的盟约餐巾纸',hint:'长椅底下，有张番茄酱笔迹的纸。',minStage:0,icon:'napkin',body:'上面用番茄酱歪歪扭扭写着“本轮绝不互相点名”，落款处被人划掉了三个名字。'},
  {id:'egg_wall_scratches',roomId:'waiting_room',title:'墙角正字抓痕',hint:'低处的墙面，似乎有人认真数过。',minStage:0,icon:'scratches',body:'密密麻麻划了六个“正”字，最底下留着一行小字：“别信紫皮洋葱的眼泪，也别信嫩豆腐说自己不会玩。”'},
  {id:'egg_lucky_toothpick',roomId:'waiting_room',title:'折断的幸运牙签',hint:'灯下那根小木棍，曾被当作好运。',minStage:0,icon:'toothpick',body:'不知道哪届选手落下的护身符，旁边写着“抽死斗前拜一拜，至少不会抽到轮盘”。'},
  {id:'egg_torn_menu',roomId:'kitchen_door',title:'门缝撕碎的今日菜单',hint:'门缝里夹着半张带油渍的纸角。',minStage:0,icon:'menu',body:'半张法文手写纸角，隐约可见“主菜：极度焦虑风味……”，后半截沾满油渍。'},
  {id:'egg_claw_shadow',roomId:'kitchen_door',title:'磨砂玻璃上的白手套影',hint:'灯光再亮一些，玻璃上也许会有动静。',minStage:1,icon:'claw',body:'顶灯渐亮后门后偶尔掠过戴白手套的机械夹剪影，伴随着节拍器般的磨刀声。'},
  {id:'egg_sprout_memo',roomId:'kitchen_door',title:'被丢弃的质检警告条',hint:'更亮的灯下，门边有一条褪色纸屑。',minStage:2,icon:'memo',body:'印着红章《高光储存风险提示：块茎类若出现绿斑与新芽，请立即远离餐桌》，角落手写着“管他呢，反正土豆活不到最后”。'},
] as const satisfies readonly {id:string;roomId:SecretRoomId;title:string;hint:string;minStage:SecretStage;icon:SecretIconId;body:string}[];
export type SecretId=typeof COLDROOM_SECRETS[number]['id'];
export type ColdroomSecret=typeof COLDROOM_SECRETS[number];
export interface ResolvedColdroomSecret {id:SecretId;roomId:SecretRoomId;title:string;hint:string;minStage:SecretStage;icon:SecretIconId;body:string;photos?:readonly SecretPhoto[]}
export const isSecretId=(value:unknown):value is SecretId=>typeof value==='string'&&COLDROOM_SECRETS.some(secret=>secret.id===value);
export function visibleColdroomSecrets(context:SecretContext):readonly ColdroomSecret[] {return COLDROOM_SECRETS.filter(secret=>isSecretStage(context.stage)&&secret.minStage<=context.stage);}
export function isSecretStage(stage:unknown):stage is SecretStage {return stage===0||stage===1||stage===2;}
export function canDiscoverColdroomSecret(id:unknown,stage:unknown):id is SecretId {return isSecretStage(stage)&&COLDROOM_SECRETS.some(secret=>secret.id===id&&secret.minStage<=stage);}

/** Only published appearance and elimination receipts enter the journal, never match or AI state. */
export function coldroomSecretContext(season:Pick<SeasonState,'players'|'storyState'|'background'|'log'>):SecretContext {
  const human=season.players.find(player=>player.isHuman);
  const quality=getBackgroundPresentation(human?.background)??getBackgroundPresentation(season.background);
  const stage=season.storyState?.potatoStage;
  const eliminated=season.players.filter(player=>!player.isHuman&&!player.isAlive).map(player=>{
    const marker=`NO.${player.foodNumber??player.codename} ${player.name} · 正在送往风味处理。`;
    const receipt=[...season.log].reverse().find(line=>line.startsWith(marker));
    const quote=receipt?.slice(marker.length).trim();
    return {id:player.id,name:player.name,...(quote?{quote}:{})};
  });
  return {stage:isSecretStage(stage)?stage:0,...(quality?{qualityId:quality.id}:{}),eliminated};
}

const MIRROR_STAGE:Readonly<Record<SecretStage,string>>={0:'镜里还是一颗沾泥的黄皮土豆。缺口刚好遮住一小块泥，倒像是免费修了容。',1:'镜里，表皮悄悄泛出微绿。你换了个角度，那抹颜色还是没有走开：也许该给顶灯提点意见。',2:'镜里，绿斑旁的新芽已经探了头。缺角的小镜再怎么偏，也藏不住这副越来越可疑的表皮色泽。'};
const MIRROR_QUALITY:Readonly<Record<BackgroundId,string>>={forensic_auditor:'原产泥印还在，厚泥替你守着高山的旧模样。',debt_broker:'卷边的特价贴纸依旧牢牢贴着，仿佛连镜中身价也打了折。',insolvency_risk:'磕碰瘀斑还没消，像一枚只颁给货架幸存者的旧奖章。'};
/** Pure resolution: no storage, randomness, player lookup or inference of unannounced eliminations. */
export function resolveColdroomSecret(id:unknown,context:SecretContext):ResolvedColdroomSecret|null {
  if(!canDiscoverColdroomSecret(id,context.stage))return null;
  const secret=COLDROOM_SECRETS.find(item=>item.id===id)!;
  if(secret.id==='egg_box_mirror'){
    const quality=getBackgroundPresentation(context.qualityId);
    return {...secret,body:`${MIRROR_STAGE[context.stage]}\n\n${quality?`品相贴纸：${quality.title}。${MIRROR_QUALITY[quality.id]}`:'白色编号贴纸上写着 NO.09；品相贴纸还在等核验。'}`};
  }
  if(secret.id==='egg_photo_wall'){
    const seen=new Set<string>();
    const photos:SecretPhoto[]=[];
    for(const entry of context.eliminated??[]){
      if(!entry||typeof entry.id!=='string'||!entry.id.trim()||typeof entry.name!=='string'||!entry.name.trim()||seen.has(entry.id))continue;
      seen.add(entry.id);photos.push({id:entry.id,name:entry.name,...(typeof entry.quote==='string'&&entry.quote.trim()?{quote:entry.quote}:{})});
    }
    return {...secret,photos,body:photos.length?'本赛季已经出局的食材，留在了这些朱红“风味处理”盖章快照里。墙面没有替尚未出局的人预留台词。':'今日冷库尚未开张，大家都很体面'};
  }
  return {...secret};
}
