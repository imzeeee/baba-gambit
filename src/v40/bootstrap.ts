import {registerGameExtension} from './extensions';
import {enableV34M2ModifierSupport,enableV34M3ModifierSupport,enableV34M4ModifierSupport,ruleModifierRegistry} from '../m6/modifiers';
import {enableLazyCatalogue,ensureGameRuntime} from './registry';
import {GAME_CATALOGUE} from './catalog';
enableLazyCatalogue();
registerGameExtension('heavyThirteen',{loophole:{id:'heavyThirteen',gameId:'heavyThirteen',name:'零点埋雷 / 逆序诱爆',clauseId:'heavyThirteen:clause-3',clue:'核对过牌与清盘计数条款。',operation:'调取正式卷宗后查阅已核验的条款操作。',cost:'不收匹斯；实际获益才记账。'}});
enableV34M2ModifierSupport();enableV34M3ModifierSupport();enableV34M4ModifierSupport();
for(const id of ['no-burn','bounty'])ruleModifierRegistry.extendCompatibility(id,['heavyThirteen','buckshotRoulette','choiceHoldem','liarsDeck','doubleSidedPoker','onePoker','eCard','mysteryStock','zoo','negativeAuction','zeroNim','farmBattle','ambidex','eden','gradation','pointRoulette','roulette24','hitStay','choicePoker','balanceMancala','pointOmok','monorail','wallGo2','grassLaying','threeStoryOmok','cardChess','cardJanggi','predictionRace','horrorRace','fruitStand','auctionBingo','runningMate','secretNumber','zombieHunt','rpsChess','airPoker','handkerchief','dotty','blackWhite2']);
ruleModifierRegistry.extendCompatibility('high-stakes',['heavyThirteen']);
/** Validate saved active/history modules before synchronous stores hydrate. Never rewrite storage. */
export async function preloadSavedGames(storage:Pick<Storage,'getItem'>|null):Promise<void>{
 if(!storage)return;const known=new Set(GAME_CATALOGUE.map(g=>g.id)),ids=new Set<string>();let budget=0;
 const walk=(v:unknown,depth=0)=>{if(++budget>300000||depth>60||!v||typeof v!=='object')return;if(Array.isArray(v)){for(const x of v)walk(x,depth+1);return;}const o=v as Record<string,unknown>;if(typeof o.pluginId==='string'&&known.has(o.pluginId))ids.add(o.pluginId);for(const [key,x]of Object.entries(o))if(key==='runtimeSnapshots'&&x&&typeof x==='object'){for(const saved of Object.values(x))walk(saved,depth+1);}else if(key==='runtimeSnapshots'||key==='runtime'||key==='snapshot'||key==='slots'||key==='current'||key==='arena'||key==='endless'||key==='state'||key.startsWith('slot_')||key==='autosave')walk(x,depth+1);};
 for(const key of ['black-box-protocol-saves-v2','black-box-protocol-modes-v2'])try{const raw=storage.getItem(key);if(raw&&raw.length<12000000)walk(JSON.parse(raw));}catch{/* Damaged storage remains the existing validator's responsibility. */}
 await Promise.all([...ids].map(ensureGameRuntime));
}



