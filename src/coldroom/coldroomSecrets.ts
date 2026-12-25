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
  {id:'egg_market_scale',roomId:'potato_box',title:'老红台秤',hint:'纸箱旁，有个不肯挪窝的指针。',minStage:0,icon:'scale',body:'我站上去，指针停在 238g。离半斤还差 12 克。底座贴着「特价 1.8 元/斤，嫌轻的请自带泥巴」。'},
  {id:'egg_damp_soil',roomId:'potato_box',title:'墙角湿泥与旧纸板',hint:'箱底还藏着一点雨后的气味。',minStage:0,icon:'soil',body:'箱上写着「严禁沾潮」。好心人给我垫了张防潮床垫，往下一坐，屁股湿了。'},
  {id:'egg_box_mirror',roomId:'potato_box',title:'裂纹小镜子',hint:'角落有一道不完整的反光。',minStage:0,icon:'mirror',body:''},
  {id:'egg_photo_wall',roomId:'central_hall',title:'历届冠军照片墙',hint:'墙上整整齐齐，空位也很体面。',minStage:0,icon:'photos',body:''},
  {id:'egg_rule_poster',roomId:'central_hall',title:'《入库须知》旧通知',hint:'一滴油正巧落在动词前。',minStage:0,icon:'poster',body:'“免　烹登记”中间有个油圈。纸上还写着“严禁擦拭公文，尤其是那个圈”。'},
  {id:'egg_vent_draft',roomId:'shelf_alcove',title:'冷风口老芽薯',hint:'顺着低低的节拍，找一片枯叶。',minStage:0,icon:'vent',body:'风口躺着一颗干瘪的老土豆。我刚伸手，它闭着眼说了句「死了，勿扰」。'},
  {id:'egg_alliance_napkin',roomId:'shelf_alcove',title:'沾油皱餐巾纸',hint:'长椅旁的木箱上，有张沾番茄酱的纸。',minStage:0,icon:'napkin',body:'一股去油剂味。番茄酱写的「本轮绝不互相点名」，被人拿它擦嘴擦掉了半个「不」。'},
  {id:'egg_wall_scratches',roomId:'waiting_room',title:'墙面抓痕与撕碎条码',hint:'低处的墙面，似乎有人认真数过。',minStage:0,icon:'scratches',body:'密密麻麻划了六个“正”字，最底下留着一行小字：“别信紫皮洋葱的眼泪，也别信嫩豆腐说自己不会玩。”'},
  {id:'egg_lucky_toothpick',roomId:'waiting_room',title:'长椅缝里的牙签',hint:'灯下那根小木棍，曾被当作好运。',minStage:0,icon:'toothpick',body:'长椅缝里插了支牙签，纸套上写「防身用」。整间冷库唯一的武器，还缺了半截。'},
  {id:'egg_torn_menu',roomId:'kitchen_door',title:'门缝滑出物',hint:'蹲低些，瞧瞧门底。',minStage:0,icon:'menu',body:'门底下空空的。等了半天，只等到一小股黄油香。肚子很没出息地叫了。'},
  {id:'egg_claw_shadow',roomId:'kitchen_door',title:'磨砂玻璃手套影',hint:'玻璃背后，谁在打手势？',minStage:0,icon:'claw',body:'一只手套贴着玻璃，食指点了点名册。隔壁说，这是在数客人。'},
  {id:'egg_sprout_memo',roomId:'central_hall',title:'中央圆桌底刻痕',hint:'低头看看桌沿下面。',minStage:0,icon:'memo',body:'有人拿叉子在桌底刻了两行疯话：「别凑 250g」「别赢第一」。第三行只剩个歪歪扭扭的勺。'},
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
