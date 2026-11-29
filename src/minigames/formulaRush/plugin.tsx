import type {MainMatchPlugin} from '../../v2/pluginTypes';
import type {MainGameMetadata} from '../catalog';
import {createTrackedRng} from '../../v2/random';
import FormulaRushView from './View';
import {createFormulaRush,buildFormulaObservation,chooseFormulaBid,chooseFormulaExpression,getFormulaRushResult,validateFormulaRushRuntime,type FormulaRushState} from './engine';

export const FORMULA_RUSH_META:MainGameMetadata={id:'formulaRush',name:'公式竞逐',title:'公式竞逐',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:30,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:5,
  ruleSummary:'五轮目标数竞逐。每轮4张数字和加减牌，公共池暗标全支付竞拍，每人最多拿1张；最高报价获牌，同价轮换编号优先。用自有牌组成四则算式，距离越近得分越高，精准命中15分。',
  proposalTemplates:[{id:'formula_share',type:'formula_share',label:'互补符号避让协议',description:'提案者保留指定符号，盟友保留互补符号（加减／乘除）；双方不参与争抢对方保留符号。',scope:'NO_ATTACK',requiresOperator:true,operatorOptions:['+','-','×','÷'],defaultRounds:2},
    {id:'formula_block',type:'formula_block',label:'联合卡住领先者符号',description:'在有筹码和目标乘除牌时共同参与竞拍，卡住指定目标获得该类关键符号的机会；临阵退让构成违约。',scope:'NO_ATTACK',requiresOperator:true,operatorOptions:['×','÷'],requiresTarget:true,defaultRounds:2}],
  privileges:{FORMULA_FLIP:{limit:5,perRound:true,description:'每轮一次，重抽一张手牌符号或反转加减／乘除'}}};
export const formulaRushPlugin:MainMatchPlugin<FormulaRushState>={...FORMULA_RUSH_META,subtitle:'暗标争牌与安全四则求值',archetype:'math',supportedProposals:['formula_share','formula_block'],proposalTemplates:FORMULA_RUSH_META.proposalTemplates!,ruleSummary:FORMULA_RUSH_META.ruleSummary!,metadata:FORMULA_RUSH_META,View:FormulaRushView,
  createInitialState:ctx=>createFormulaRush(ctx,createTrackedRng(ctx.rngSeed??1).next),getAiDecision:(s,id,difficulty,rng)=>s.auctionResolved?chooseFormulaExpression({...buildFormulaObservation(s,id),difficulty}):chooseFormulaBid({...buildFormulaObservation(s,id),difficulty},rng??(()=>.5)),getResult:getFormulaRushResult,
  validateRuntime:(value,ctx)=>validateFormulaRushRuntime(value,ctx.players,ctx.matchId)};
