import assert from 'node:assert/strict';
import test from 'node:test';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createPsyche,getBehaviorPolicy,memoryUtility,readPsyche} from '../src/v3/psychology/engine';
import {generateModularDialogue} from '../src/v3/psychology/dialogue';
import {memoryReminder} from '../src/v3/psychology/decision';
import {applyIntelAction,emptyIntelState,grantIntelChips,getIntelTarget,intelRecipientAffinity,readIntelState,resolveIntelDirective,type IntelContext,type IntelCommand} from '../src/v3/intrigue/intel';
import {readIntelCommand,readIntelDirectives} from '../src/v3/intrigue/intelTypes';
import {INTEL_SECRETS} from '../src/v3/intrigue/intelData';
import type {PieceItem} from '../src/types/game';

const piece=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0});
function context(gameId='blindAuction',targetId='lin-mo'):IntelContext{
  const players=createV2SeasonPlayers(8,createSeededRng(51)).map(p=>({...p,psyche:createPsyche(p),pieces:[piece(`coin-${p.id}`)]}));
  return {players,relationships:createRelationshipMatrix(players),intel:grantIntelChips(emptyIntelState(),[targetId],2),day:2,gameId,matchId:'season-test:day2-main',seed:191};
}
const target=(c:Pick<IntelContext,'players'>,id='lin-mo')=>c.players.find(p=>p.id===id)!;
const card=(c:IntelContext,id='lin-mo')=>c.intel!.chips.find(p=>p.targetActorId===id)!;
const amount=(c:{players:IntelContext['players']})=>c.players.reduce((n,p)=>n+p.pieces.length,0);

test('v3 intel grants one authored chip for each of seven NPC weakness records',()=>{
  const all=grantIntelChips(emptyIntelState(),['human',...Object.keys(INTEL_SECRETS),'unknown'],1);
  assert.equal(all.chips.length,7);assert.ok(all.chips.every(c=>c.status==='HELD'&&!c.consumed&&c.acquiredDay===1));assert.equal(new Set(all.chips.map(c=>c.id)).size,7);
});
test('v3 intel repeated dossier observation never reissues held or consumed secrets',()=>{
  const c=context(),used=applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command:{kind:'YIELD_AUCTION'}})!;
  const next=grantIntelChips(used.intel,['lin-mo','lin-mo'],5);assert.equal(next.chips.length,1);assert.equal(next.chips[0]!.status,'USED');assert.equal(next.chips[0]!.acquiredDay,2);
});
test('v3 intel new-run inventory may issue previously permanently-known weakness once afresh',()=>{
  const first=grantIntelChips(emptyIntelState(),['lin-mo'],1),second=grantIntelChips(emptyIntelState(),['lin-mo'],1);assert.deepEqual(first,second);assert.notEqual(first,second);
});
test('v3 intel old saves and malformed containers upgrade independently to empty state',()=>{
  for(const saved of [undefined,null,{},[],{chips:null,records:'bad',directives:false}])assert.deepEqual(readIntelState(saved),emptyIntelState());
});
test('v3 intel save sanitizer strips foreign fields and regenerates authored card text',()=>{
  const c=context(),restored=readIntelState({chips:[{...card(c),title:'untrusted',secretSummary:'hidden hand 99',secretDice:[6]},{...card(c)},{targetActorId:'unknown'}]});
  assert.equal(restored.chips.length,1);assert.equal(restored.chips[0]!.title,INTEL_SECRETS['lin-mo']!.title);assert.ok(!JSON.stringify(restored).includes('untrusted'));assert.ok(!JSON.stringify(restored).includes('secretDice'));
});
test('v3 intel missing use receipt never turns a consumed physical card back into inventory',()=>{
  const c=context(),saved=readIntelState({chips:[{...card(c),consumed:true,status:'HELD'}]});assert.equal(saved.chips[0]!.status,'USED');
  assert.equal(applyIntelAction({...c,intel:saved},{kind:'protect',chipId:card(c).id}),null);
});
test('v3 intel blackmail is immutable and increases exact grudge by45 with scoped coercion and dated memory',()=>{
  const c=context(),before=JSON.stringify(c),result=applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command:{kind:'YIELD_AUCTION'}})!,p=target(result);
  assert.equal(JSON.stringify(c),before);assert.equal(p.psyche!.grudge,45);assert.equal(p.psyche!.panic,target(c).psyche!.panic+30);assert.equal(result.relationships[p.id]!.human!.grudge,45);assert.equal(result.relationships[p.id]!.human!.trust,2*p.psyche!.trust-100);
  const memory=p.psyche!.memoryTags.find(m=>m.kind==='blackmailed_by_player')!;assert.equal(memory.day,2);assert.equal(memory.gameName,'盲注竞拍');assert.equal(memory.targetId,'human');assert.equal(result.intel.chips[0]!.status,'USED');assert.equal(amount(result),amount(c));
  assert.equal(resolveIntelDirective(p,c.gameId,c.matchId)?.command?.kind,'YIELD_AUCTION');
});
test('v3 intel duplicate card actions are atomic and cannot issue two current-match orders',()=>{
  const c=context(),first=applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command:{kind:'YIELD_AUCTION'}})!;
  for(const action of [{kind:'blackmail',chipId:card(c).id,command:{kind:'YIELD_AUCTION'}},{kind:'protect',chipId:card(c).id,gift:true},{kind:'frame',chipId:card(c).id,recipientId:'xia-zhi'}] as const)assert.equal(applyIntelAction({...c,...first},action),null);
  assert.equal(first.intel.records.length,1);assert.equal(first.intel.directives.length,1);
});
test('v3 intel command validation rejects cross-game commands before spending',()=>{
  const c=context(),before=JSON.stringify(c);assert.equal(applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command:{kind:'BUILD'}}),null);assert.equal(JSON.stringify(c),before);
});
test('v3 intel coercion expires at exact match scope and cannot leak to another game or run',()=>{
  const c=context(),out=applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command:{kind:'YIELD_AUCTION'}})!,p=target(out);
  assert.equal(resolveIntelDirective(p,'minorityGame',c.matchId),null);assert.equal(resolveIntelDirective(p,c.gameId,'another-run-main'),null);assert.equal(resolveIntelDirective(p,c.gameId,''),null);
});
test('v3 intel all seven main games expose distinct legal tactical commands',()=>{
  const commands:Record<string,IntelCommand>={blindAuction:{kind:'YIELD_AUCTION'},minorityGame:{kind:'VOTE_B'},commonsPlunder:{kind:'BUILD'},goldenMean:{kind:'LOW_NUMBER'},darkHorseRace:{kind:'PUSH_LANE',lane:3},silentContact:{kind:'CONTACT_PLAYER'},formulaRush:{kind:'YIELD_SYMBOL',symbol:'×'}};
  for(const [gameId,command] of Object.entries(commands)){const c=context(gameId),out=applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command})!;assert.ok(out,gameId);assert.deepEqual(resolveIntelDirective(target(out),gameId,c.matchId)?.command,command);}
});
test('v3 intel commands reject malformed lane, operator and foreign instruction fields',()=>{
  assert.equal(readIntelCommand({kind:'PUSH_LANE',lane:4},'darkHorseRace'),undefined);assert.equal(readIntelCommand({kind:'PUSH_LANE',lane:-1},'darkHorseRace'),undefined);assert.equal(readIntelCommand({kind:'YIELD_SYMBOL',symbol:'eval'},'formulaRush'),undefined);
  assert.deepEqual(readIntelCommand({kind:'YIELD_SYMBOL',symbol:'÷',secretCards:[8]},'formulaRush'),{kind:'YIELD_SYMBOL',symbol:'÷'});
});
test('v3 intel depleted or eliminated targets and nonexistent cards consume nothing',()=>{
  const c=context(),action={kind:'protect' as const,chipId:card(c).id};
  for(const invalid of [{...c,players:c.players.map(p=>p.isHuman?{...p,isAlive:false}:p)},{...c,players:c.players.map(p=>p.id==='lin-mo'?{...p,isAlive:false}:p)},{...c,intel:emptyIntelState()}])assert.equal(applyIntelAction(invalid,action),null);
});
test('v3 intel LuChen obeys the scoped order while retaining distinct revenge policy afterward',()=>{
  const c=context('blindAuction','chen-yu'),out=applyIntelAction(c,{kind:'blackmail',chipId:card(c,'chen-yu').id,command:{kind:'YIELD_AUCTION'}})!,p=target(out,'chen-yu');
  assert.equal(resolveIntelDirective(p,c.gameId,c.matchId)?.command?.kind,'YIELD_AUCTION');assert.equal(getBehaviorPolicy(p).revengeTargetId,'human');assert.equal(getBehaviorPolicy(p).rejectPlayerOffers,true);assert.ok(out.log.some(s=>s.includes('命令结束后')));
});
test('v3 intel protect seals the physical prop, creates both memory names and materially raises trust',()=>{
  const c=context(),out=applyIntelAction(c,{kind:'protect',chipId:card(c).id})!,p=target(out);
  assert.equal(out.intel.chips[0]!.status,'SEALED');assert.equal(p.psyche!.trust,85);assert.ok(p.psyche!.panic<target(c).psyche!.panic);assert.equal(out.relationships[p.id]!.human!.trust,70);assert.ok(p.psyche!.memoryTags.some(m=>m.kind==='secret_protected_by_player'));assert.ok(p.psyche!.memoryTags.some(m=>m.kind==='blood_pact_with_player'));assert.equal(amount(out),amount(c));
});
test('v3 intel protect gift transfers the exact existing piece, preserves glyph and strengthens trust',()=>{
  const c=context();c.players[0]!.pieces[0]!.glyphId='C';const gifted=c.players[0]!.pieces[0]!.id,out=applyIntelAction(c,{kind:'protect',chipId:card(c).id,gift:true})!,p=target(out);
  assert.equal(out.players[0]!.pieces.length,0);assert.equal(p.pieces.length,2);assert.equal(p.pieces.at(-1)!.id,gifted);assert.equal(p.pieces.at(-1)!.glyphId,'C');assert.equal(p.psyche!.trust,95);assert.equal(amount(out),amount(c));assert.equal(out.intel.records[0]!.giftPieceId,gifted);
});
test('v3 intel unfunded optional gift rejects atomically without sealing or giving free money',()=>{
  const c=context();c.players=c.players.map(p=>p.isHuman?{...p,pieces:[]}:p);const before=JSON.stringify(c);assert.equal(applyIntelAction(c,{kind:'protect',chipId:card(c).id,gift:true}),null);assert.equal(JSON.stringify(c),before);
});
test('v3 intel protection memory directly reduces betrayal and raises alliance/contact utilities',()=>{
  const c=context(),out=applyIntelAction(c,{kind:'protect',chipId:card(c).id})!,p=target(out),utility=memoryUtility(p.psyche!);
  assert.equal(utility.betrayal,-1);assert.equal(utility.alliance,1);assert.equal(utility.contactWithPlayer,1);assert.equal(utility.voteAgainstPlayer,-1);assert.equal(utility.targetBias,-1);assert.equal(getBehaviorPolicy(p).noFirstBetrayal,true);assert.ok(getBehaviorPolicy(p).loyaltyBias>=.95);
});
test('v3 intel protected alliance remains loyal through panic while taking only legal game actions',()=>{
  const c=context(),out=applyIntelAction(c,{kind:'protect',chipId:card(c).id})!,p=target(out);p.psyche={...p.psyche!,panic:99,grudge:95};
  assert.notEqual(getBehaviorPolicy(p).collapse,'NONE');assert.equal(getBehaviorPolicy(p).noFirstBetrayal,true);assert.ok(getBehaviorPolicy(p).loyaltyBias>=.95);
});
test('v3 intel frame changes only the chosen observer-to-subject edge and stores targeted revenge',()=>{
  const c=context('commonsPlunder','su-wan'),before=JSON.stringify(c),out=applyIntelAction(c,{kind:'frame',chipId:card(c,'su-wan').id,recipientId:'xia-zhi'})!,e=target(out,'xia-zhi');
  assert.equal(JSON.stringify(c),before);assert.equal(out.relationships['xia-zhi']!['su-wan']!.grudge,95);assert.equal(out.relationships['xia-zhi']!['su-wan']!.trust,-65);assert.deepEqual(out.relationships['su-wan']!['xia-zhi'],c.relationships['su-wan']!['xia-zhi']);
  for(const from of Object.keys(c.relationships))for(const to of Object.keys(c.relationships[from]!))if(!(from==='xia-zhi'&&to==='su-wan')&&!(from==='su-wan'&&to==='human'))assert.deepEqual(out.relationships[from]![to],c.relationships[from]![to]);
  assert.equal(getIntelTarget(e,c.gameId,c.matchId),'su-wan');assert.ok(e.psyche!.memoryTags.some(m=>m.kind==='framed_by_rumor'&&m.targetId==='su-wan'));assert.ok(memoryUtility(e.psyche!,'su-wan').targetBias>.9);assert.equal(amount(out),amount(c));
});
test('v3 intel frame cannot target itself, human, an eliminated recipient or a foreign actor',()=>{
  const c=context();for(const recipientId of ['lin-mo','human','unknown'])assert.equal(applyIntelAction(c,{kind:'frame',chipId:card(c).id,recipientId}),null);
  assert.equal(applyIntelAction({...c,players:c.players.map(p=>p.id==='xia-zhi'?{...p,isAlive:false}:p)},{kind:'frame',chipId:card(c).id,recipientId:'xia-zhi'}),null);
});
test('v3 intel frame source exposure is seeded, rare, and never reads concealed match inputs',()=>{
  const c=context('minorityGame','su-wan');let leaks=0;const outputs:string[]=[];
  for(let seed=0;seed<500;seed++){const out=applyIntelAction({...c,seed},{kind:'frame',chipId:card(c,'su-wan').id,recipientId:'xia-zhi'})!;if(out.intel.records[0]!.sourceExposed){leaks++;assert.ok(target(out,'su-wan').psyche!.memoryTags.some(m=>m.kind==='framed_by_rumor'&&m.targetId==='human'));}outputs.push(JSON.stringify(out));}
  assert.ok(leaks>0&&leaks<50);assert.equal(outputs[13],JSON.stringify(applyIntelAction({...c,seed:13},{kind:'frame',chipId:card(c,'su-wan').id,recipientId:'xia-zhi'})));
});
test('v3 intel frame target expires with the match and does not redirect against the human by default',()=>{
  const c=context(),out=applyIntelAction(c,{kind:'frame',chipId:card(c).id,recipientId:'xia-zhi'})!,p=target(out,'xia-zhi');
  assert.equal(getIntelTarget(p,c.gameId,'next-match'),null);assert.equal(getIntelTarget(p,'silentContact',c.matchId),null);assert.equal(resolveIntelDirective(p,c.gameId,c.matchId),null);
});
test('v3 intel recipient affinity recommends characters with a known reason to resent the secret',()=>{
  assert.equal(intelRecipientAffinity('su-wan','xia-zhi'),2);assert.equal(intelRecipientAffinity('su-wan','gu-an'),1);assert.equal(intelRecipientAffinity('unknown','xia-zhi'),1);
});
test('v3 intel normalization retains current directives and memories across full JSON save roundtrip',()=>{
  const c=context('formulaRush'),out=applyIntelAction(c,{kind:'blackmail',chipId:card(c).id,command:{kind:'YIELD_SYMBOL',symbol:'÷'}})!;
  const restored=readIntelState(JSON.parse(JSON.stringify(out.intel))),actor=target(out),psyche=readPsyche(JSON.parse(JSON.stringify(actor.psyche)),actor);
  assert.deepEqual(restored,out.intel);assert.deepEqual(resolveIntelDirective({...actor,psyche},c.gameId,c.matchId)?.command,{kind:'YIELD_SYMBOL',symbol:'÷'});assert.ok(psyche.memoryTags.some(m=>m.kind==='blackmailed_by_player'));
});
test('v3 intel saved directive sanitizer never retains concealed cards or foreign game instructions',()=>{
  const clean=readIntelDirectives([{id:'order',kind:'BLACKMAIL',gameId:'blindAuction',matchId:'run-1',targetId:'human',day:1,command:{kind:'YIELD_AUCTION',hiddenBid:99},hiddenDice:[6]}, {id:'bad',kind:'BLACKMAIL',gameId:'indianPoker',matchId:'run-1',targetId:'human',day:1,command:{kind:'READ_HAND'}}]);
  assert.equal(clean.length,1);assert.ok(!JSON.stringify(clean).includes('hidden'));assert.ok(!JSON.stringify(clean).includes('READ_HAND'));
});
test('v3 intel incomplete receipts are not trusted as fresh active directives',()=>{
  const c=context(),d={id:'forged-order',kind:'BLACKMAIL',gameId:'blindAuction',matchId:c.matchId,targetId:'human',day:2,command:{kind:'YIELD_AUCTION'}};
  assert.deepEqual(readIntelState({...c.intel,directives:[d]}).directives,[]);
});
test('v3 intel new memories generate precise dated dialogue without revealing numeric game secrets',()=>{
  const c=context('commonsPlunder'),out=applyIntelAction(c,{kind:'protect',chipId:card(c).id})!,actor=target(out),line=generateModularDialogue(actor,'CALM','NEGOTIATION',actor.psyche!.memoryTags,{day:3,round:1,gameId:'minorityGame',seed:8}).line;
  assert.ok(line.includes('第2天《公地掠夺》'));assert.ok(line.includes('封存'));assert.ok(memoryReminder(actor).includes('保密承诺'));assert.ok(!line.includes('底牌'));
});
