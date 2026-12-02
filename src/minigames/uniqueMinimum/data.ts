import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import {UNIQUE_RULES} from '../../v34m2/ruleData';
export const UNIQUE_QUICK_LOOK:QuickLookCard={gameId:'uniqueMinimum',name:'唯一最小数',kind:'main',goal:'撞号作废，最小唯一牌得分。',steps:[{icon:'①',text:'先选两张同时亮'},{icon:'②',text:'暗锁其中一张'},{icon:'③',text:'打出耗牌，另一张冻结'}],example:{left:'1／1／3／5',right:'3得3分',outcome:'共十轮；第5轮后重置，冻结下轮不可选。'}};
export const UNIQUE_META:MainGameMetadata={id:'uniqueMinimum',name:'唯一最小数',title:'唯一最小数',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:10,
  quickLook:UNIQUE_QUICK_LOOK,rules:UNIQUE_RULES,ruleSummary:'十轮亮二锁一，重复数字全作废，最小唯一数得等于牌面的分数；另一候选下轮冻结，第5轮结算后全员恢复1–8。',
  privileges:{UM_PEEK:{limit:10,perRound:true,description:'暗锁前烧1匹斯，透视指定对手从公开两张候选中锁定的牌'}},
  proposalTemplates:[{id:'unique_escort',type:'unique_escort',label:'定向护航保分',description:'提案者避开1号，盟友在亮出1号时按约出1，撞掉小牌给高牌留路。',scope:'NO_ATTACK',defaultRounds:3},{id:'unique_collision',type:'unique_collision',label:'双撞核爆',description:'双方都有1号候选时一同出1，利用重复作废压制抢小数者。',scope:'NO_ATTACK',defaultRounds:3}]};
