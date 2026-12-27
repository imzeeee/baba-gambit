import type {ColdroomLibrary} from '../story/library';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from '../story/foodRoster';
import {POTATO_STORY_SCENES} from '../story/potatoStory';
import {dockReplay} from '../story/mysteryEndings';
import {CHEF_MODIFIERS} from '../season/chefModifiers';
import {ZONE_IDS,type ZoneId} from './mapData';

export const INGREDIENTS=[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS].sort((a,b)=>a.number.localeCompare(b.number));
export type Entry='stories'|'resume'|'start'|'modes'|'challenge'|'receipts'|'stickers'|'sealed'|'finale';
export interface ZoneCard {action:Entry;button:string;info:string;stat:string;status:string}
export interface ArchiveProgress {
  library:ColdroomLibrary;autoDay?:number;chefUnlocked:boolean;trueEnding:boolean;
}
export function archiveProgress({library,autoDay,chefUnlocked,trueEnding}:ArchiveProgress) {
  const victory=library.nodes.includes('victory')||library.unlockedEndingIds.includes('ending_solanine');
  const exit=dockReplay(library.nodes);
  // Old signed permits remain valid. A new D08 receipt opens its own replay.
  const stamped=!!library.fates?.D;
  const cleared=stamped||Boolean(exit)||victory||!!library.legacyDock||(!library.fates&&trueEnding);
  const scenes=POTATO_STORY_SCENES.filter(s=>library.nodes.includes(s.nodeId)||
      (s.nodeId==='victory'&&victory)||(s.nodeId==='eliminated'&&library.unlockedEndingIds.includes('ending_eliminated'))).length;
  const foods=INGREDIENTS.filter(f=>library.roster[f.id]?.appearances>0).length;
  const results=library.outcomes??[];
  const wins=results.filter(r=>r.won).length;
  const losses=results.length-wins;
  const rate=results.length?Math.round(wins*100/results.length)+'%':'—';
  const eliminated=library.roster.human?.eliminations??0;
  const cards:Record<ZoneId,ZoneCard>={
    Z01_alley:{action:'stories',button:'调阅剧情分镜',status:scenes?'已留存':'待留存',stat:`分镜留存　${scenes} / 10 幕`,
      info:'从雨巷的第一道铁栅栏开始，按幕回看 NO.09 的入库记录。'},
    Z02_screening:{action:autoDay?'resume':'start',button:autoDay?'继续筛选':'开始新局',status:autoDay?'筛选中':'可入库',
      stat:autoDay?`自动存档　第 ${autoDay} 天`:'入库登记　可开新局',info:autoDay?'自动存档已留在主厅，回到上次离席的位置继续筛选。':'选定入库品相，登记筛选期限和对手强度。主厅牌桌为你留着第 09 席。'},
    Z03_prep:{action:'modes',button:'进入纯玩模式',status:'可进入',stat:'练习桌　60 款',
      info:'从练习室挑一张桌子，或查看纯净锦标赛、无尽死斗与自定义擂台。'},
    Z04_duel:{action:'challenge',button:chefUnlocked?'配置主厨特调':'发起高难挑战',status:chefUnlocked?'已解锁':'高难可选',
      stat:`主厨特调　${chefUnlocked?CHEF_MODIFIERS.length:0} / ${CHEF_MODIFIERS.length} 项`,
      info:chefUnlocked?'以赌神难度入场，在登记页自由搭配特调词条。':'可直接挑战赌神难度。完成任意一次赛季后，即可自行搭配特调。'},
    Z05_fryer:{action:'receipts',button:'查看筛选回执',status:'可查阅',stat:`淘汰 ${eliminated} 次　胜率 ${rate}`,
      info:'核对 NO.09 的历次筛选结果。胜率只统计留有完整胜负回执的赛季。'},
    Z06_tasting:{action:'stickers',button:'翻开食材贴纸簿',status:cleared?'真结局已盖印':'可收集',stat:`食材收集　${foods} / 17 位`,
      info:'翻看曾经同桌的食材贴纸，核对编号、出场次数与风味处理记录。'},
    Z07_dock:{action:cleared?(stamped||exit||victory?'finale':'receipts'):'sealed',button:cleared?(stamped?'回看借厨杀鬼':exit?'回放 D08 退仓':victory?'回放终局':'查看通关回执'):'查看解封条件',
      status:cleared?'已解封':'封存待检',stat:cleared?'出库许可　已签发':'出库许可　待签发',
      info:stamped?'卷帘门脚沾着一小撮泥。门外，水泥缝里那朵花还开着。':exit?'D08 卷帘门已开启，旧季退仓单永久留档。':cleared?'真结局印记已核准，东侧装卸卷帘门开启。':'达成主线真结局后，冷链卸货区将自动解封。'},
  };
  return {cards,cleared,dockNode:exit??'victory',scenes,foods,results,wins,losses,rate,eliminated} as const;
}
export function selectZone(current:ZoneId,key:string):ZoneId|undefined {
  if(/^[1-7]$/.test(key))return ZONE_IDS[Number(key)-1];
  const i=ZONE_IDS.indexOf(current);
  if(key==='ArrowLeft'||key==='ArrowUp')return ZONE_IDS[(i+ZONE_IDS.length-1)%ZONE_IDS.length];
  if(key==='ArrowRight'||key==='ArrowDown')return ZONE_IDS[(i+1)%ZONE_IDS.length];
  return undefined;
}
