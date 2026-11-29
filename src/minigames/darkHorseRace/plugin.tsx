import type {MainMatchPlugin} from '../../v2/pluginTypes';
import type {MainGameMetadata} from '../catalog';
import {createTrackedRng} from '../../v2/random';
import DarkHorseView from './View';
import {createDarkHorse,buildHorseObservation,chooseHorseOrder,getDarkHorseResult,validateDarkHorseRuntime,type DarkHorseState} from './engine';

export const DARK_HORSE_META:MainGameMetadata={id:'darkHorseRace',name:'暗股赛马',title:'暗股赛马',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:30,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:5,
  ruleSummary:'四赛道、五轮：每轮锁定一笔股份买卖与推马指令，统一净买盘定价，每笔交易另收1筹码。每人只私知一条事件；终局每股按赛道名次兑付14/9/5/2，净值排名。',
  proposalTemplates:[{id:'horse_intel',type:'horse_intel',label:'私密赛道情报互换',description:'首轮互相亮出自己的一条局部赛道消息；谎报在对应事件揭晓时构成背刺。',scope:'NO_ATTACK',defaultRounds:1},
    {id:'horse_pool',type:'horse_pool',label:'联手坐庄共推赛道',description:'约定轮次内有现金时至少推同一赛道1格，末轮前不卖出该轨股份；砸盘或撤资背刺。',scope:'NO_ATTACK',requiresTrack:true,defaultRounds:4}],
  privileges:{HORSE_INTEL:{limit:5,perRound:true,description:'秘密偷看一条尚未公开的赛道事件，每轮一次'}}};
export const darkHorseRacePlugin:MainMatchPlugin<DarkHorseState>={...DARK_HORSE_META,subtitle:'局部情报与统一清算盘口',archetype:'social',supportedProposals:['horse_intel','horse_pool'],proposalTemplates:DARK_HORSE_META.proposalTemplates!,ruleSummary:DARK_HORSE_META.ruleSummary!,metadata:DARK_HORSE_META,View:DarkHorseView,
  createInitialState:ctx=>createDarkHorse(ctx,createTrackedRng(ctx.rngSeed??1).next),getAiDecision:(s,id,difficulty,rng)=>chooseHorseOrder({...buildHorseObservation(s,id),difficulty},rng??(()=>.5)),getResult:getDarkHorseResult,
  validateRuntime:(v,ctx)=>validateDarkHorseRuntime(v,ctx.players,ctx.matchId)};
