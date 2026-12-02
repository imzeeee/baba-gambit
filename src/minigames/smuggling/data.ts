import type {MainGameMetadata} from '../catalog';
import {SMUGGLING_RULES} from '../../v34m3/ruleData';
export const SMUGGLING_META:MainGameMetadata={id:'smuggling',name:'走私通关',title:'走私通关',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:8,
  ruleSummary:'甲乙攻守交替八轮，秘密装箱，放行或报额查扣；空箱误查赔半额，队内情报可私下换放行。',
  rules:SMUGGLING_RULES,
  quickLook:{gameId:'smuggling',name:'走私通关',kind:'main',goal:'八轮攻守，运钱查扣争排名。',steps:[{icon:'①',text:'装箱或旁观递情报'},{icon:'②',text:'放行或报额查扣'},{icon:'③',text:'开箱转账记贡献'}],example:{left:'空箱0万',right:'怀疑80万',outcome:'误查赔40万；押对查扣全额，末场分余款。'}},
  privileges:{SMUGGLE_SCAN:{limit:8,perRound:true,description:'当班稽查时烧1匹斯，读取当前箱重量区间'}},
  proposalTemplates:[{id:'smuggle_cover',type:'smuggle_cover',label:'跨线放行承诺',description:'互为走私者与稽查官时约定放行，报额查扣视为违约。',scope:'NO_ATTACK',defaultRounds:8},{id:'smuggle_tip',type:'smuggle_tip',label:'队内保密协议',description:'不向敌方出售对方封箱区间；泄密曝光会触发追责。',scope:'NO_ATTACK',defaultRounds:8}]};
