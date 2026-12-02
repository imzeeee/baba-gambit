import type {MainGameMetadata} from '../catalog';
import {LIFETIME_RULES} from '../../v34m2/ruleData';
export const LIFETIME_META:MainGameMetadata={id:'lifetimeAuction',name:'寿命拍卖',title:'寿命拍卖',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:10,
  ruleSummary:'每人600秒，十轮全支付暗标。唯一最高正价得胜点，最高同价或全零流拍；只公开胜者，最终同分比剩余时间。',
  proposalTemplates:[{id:'time_yield',type:'time_yield',label:'轮次让标协议',description:'约定轮次双方保留时间、出价0；撕毁承诺会被对方记账。',scope:'NO_ATTACK',defaultRounds:2},{id:'time_pressure',type:'time_pressure',label:'挤压领先者',description:'共同争夺目标领先期间的胜点；有剩余时间却临阵放弃构成违约。',scope:'NO_ATTACK',requiresTarget:true,defaultRounds:2}],
  privileges:{TA_PEEK:{limit:10,perRound:true,description:'每轮一次，读取一名目标当前精确剩余秒数，旧收据会过期'}},
  quickLook:{gameId:'lifetimeAuction',name:'寿命拍卖',kind:'main',goal:'六百秒争十轮胜点，输赢都扣时。',steps:[{icon:'①',text:'蓄力或填秒数'},{icon:'②',text:'封存暗标'},{icon:'③',text:'仅揭胜者'}],example:{left:'你押30秒',right:'剩570秒',outcome:'未赢也扣30；最高同价流拍，同分比余时。'}},rules:LIFETIME_RULES};
