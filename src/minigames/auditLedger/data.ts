import type {MainGameMetadata} from '../catalog';
import {AUDIT_RULES} from '../../v34m3/ruleData';
export {AUDIT_RULES};
export const AUDIT_META:MainGameMetadata={id:'auditLedger',name:'真伪账本',title:'真伪账本',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:4,
 ruleSummary:'四份简报，先质询交叉核账，再押真伪与倍率。多数核查押错时做账方瓜分6分；押对3倍、押错扣倍率。',rules:AUDIT_RULES,
 quickLook:{gameId:'auditLedger',name:'真伪账本',kind:'main',goal:'查四条流水，押中整份账的真伪。',steps:[{icon:'①',text:'两次质询换凭条'},{icon:'②',text:'真伪选1或2倍'},{icon:'③',text:'核查与做账方清算'}],example:{left:'假账押2倍',right:'押中加6分',outcome:'共四轮；多数核查押错，做账方分走6分。'}},
 privileges:{AL_CHECK:{limit:4,perRound:true,description:'每轮一次烧1匹斯，仅核验指定NPC本轮是否做账内鬼'}},
 proposalTemplates:[{id:'audit_verify',type:'audit_verify',label:'交叉核验回单',description:'按原始凭证提供证词；公开核验出的伪证将按违约追账。',scope:'NO_ATTACK',defaultRounds:2},{id:'audit_mislead',type:'audit_mislead',label:'联合错导立场',description:'交换表态并动摇第三方，立场仍以最终核查单清算。',scope:'NO_ATTACK',defaultRounds:2}]};
