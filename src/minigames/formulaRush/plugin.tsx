import type {MainMatchPlugin} from '../../v2/pluginTypes';
import type {MainGameMetadata} from '../catalog';
import {createTrackedRng} from '../../v2/random';
import FormulaRushView from './View';
import {createFormulaRush,buildFormulaObservation,chooseFormulaBid,chooseFormulaExpression,getFormulaRushResult,upgradeFormulaRuntime,validateFormulaRushRuntime,type FormulaRushState} from './engine';

export const FORMULA_RUSH_META:MainGameMetadata={id:'formulaRush',name:'公式竞逐',title:'公式竞逐',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:30,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:5,
  ruleSummary:'五轮目标数竞逐。每人有2张公开数字、1张加号和1张秘密终极牌。按轮换顺序从公共数字／运算符池蛇形选牌3次，取走即阻断他人。用自己的牌组式，全部封存后公开终极牌与算式，精准命中15分。',
  proposalTemplates:[{id:'formula_share',type:'formula_share',label:'互补符号避让协议',description:'提案者保留指定符号，盟友保留互补符号（加减／乘除）；双方不拿走对方保留符号。',scope:'NO_ATTACK',requiresOperator:true,operatorOptions:['+','-','×','÷'],defaultRounds:2},
    {id:'formula_block',type:'formula_block',label:'联合卡住领先者符号',description:'轮到自己且指定乘除符号仍在池中时，优先取走该类符号以卡住指定目标；有牌却退让构成违约。',scope:'NO_ATTACK',requiresOperator:true,operatorOptions:['×','÷'],requiresTarget:true,defaultRounds:2}],
  privileges:{FORMULA_FLIP:{limit:5,perRound:true,description:'每轮一次，重抽一张手牌符号或反转加减／乘除'}}};
export const formulaRushPlugin:MainMatchPlugin<FormulaRushState>={...FORMULA_RUSH_META,subtitle:'公开抢牌 · 暗藏最后一招',archetype:'math',supportedProposals:['formula_share','formula_block'],proposalTemplates:FORMULA_RUSH_META.proposalTemplates!,ruleSummary:FORMULA_RUSH_META.ruleSummary!,metadata:FORMULA_RUSH_META,View:FormulaRushView,
  upgradeRuntime:upgradeFormulaRuntime,createInitialState:ctx=>createFormulaRush(ctx,createTrackedRng(ctx.rngSeed??1).next),getAiDecision:(s,id,difficulty,rng)=>s.auctionResolved?chooseFormulaExpression({...buildFormulaObservation(s,id),difficulty}):chooseFormulaBid({...buildFormulaObservation(s,id),difficulty},rng??(()=>.5)),getResult:getFormulaRushResult,
  validateRuntime:(value,ctx)=>validateFormulaRushRuntime(value,ctx.players,ctx.matchId)};
