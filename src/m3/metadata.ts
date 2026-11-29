import type { MainGameMetadata,DeathGameMetadata } from '../minigames/catalog';
export const COMMONS_META:MainGameMetadata={id:'commonsPlunder',name:'公地掠夺',title:'公地掠夺',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:6,
  ruleSummary:'六轮同时暗选。独耕2分；共筑扩大公共池；单人掠夺抢走未保护的共筑收益，多人掠夺冲突归零。',
  proposalTemplates:[{id:'commons_pact',type:'commons_pact',label:'前N轮互不掠夺共筑',description:'约定轮次双方只选共筑；擅自独耕或掠夺即违约。',scope:'NO_ATTACK',defaultRounds:3},
    {id:'commons_trap',type:'commons_trap',label:'联合诱敌共筑收割',description:'提案人掠夺，盟友共筑作诱饵；若有第二名掠夺者，两人将争夺失败。',scope:'NO_ATTACK',requiresTarget:true,defaultRounds:2}],
  privileges:{CPL_PROTECT:{limit:2,description:'锁定本轮共筑收益，免受单人掠夺'}}};
export const MEAN_META:MainGameMetadata={id:'goldenMean',name:'黄金均数',title:'黄金均数',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:5,
  ruleSummary:'五轮暗选0–100，最接近平均值×0.8者得分。第2轮起撞数无效，第3轮起精确命中双倍；两人0对100边界从第4轮起由100胜出。',
  proposalTemplates:[{id:'mean_anchor',type:'mean_anchor',label:'高位锚定掩护',description:'提案人报80–100抬高均值，盟友在0–79狙击；偏离约定区间即违约。',scope:'NO_ATTACK',defaultRounds:2},
    {id:'mean_split',type:'mean_split',label:'防撞数分流',description:'提案人选0–33，盟友选34–66，分流减少撞数。',scope:'NO_ATTACK',defaultRounds:3}],
  privileges:{MEAN_PEEK:{limit:2,description:'窥探一名对手的当前数字区间，随后调整并最终封存一次'}}};
export const POKER_META:DeathGameMetadata={id:'indianPoker',name:'印第安扑克',title:'印第安扑克',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,
  privileges:{IP_PROBE:{limit:8,description:'每轮一次，探测自己的奇偶或大小区间'}}};
export const CIPHER_META:DeathGameMetadata={id:'dualCipher',name:'双向密码战',title:'双向密码战',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,
  privileges:{DC_SYMBOL:{limit:2,description:'每场两次、每轮一次，锁定敌方密码内一个符号，不含位置'}}};
