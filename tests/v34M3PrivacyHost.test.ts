import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import '../src/m6/bootstrap';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createAuditLedger,burnAuditCheck,getAuditPublicView} from '../src/minigames/auditLedger/engine';
import {createSmuggling,advanceSmugglingRound,lockSmugglingLoad,resolveNpcSmuggling,burnSmugglingScan,currentSmugglingPlan} from '../src/minigames/smuggling/engine';
import {createSeededRng} from '../src/utils/rng';
import {publicSeats} from '../src/v31/seats';
import {buildRuntimeLedgerFrame} from '../src/v3/adapters';
import RuntimeDashboard from '../src/v3/RuntimeDashboard';
import {publicPsychFacts} from '../src/v3/psychology/runtime';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
const context=():MainMatchInitContext=>{const s=createConfiguredSeason('m3-private',createSeasonConfig('grand_5d','pro',343));return {players:s.players.map(p=>({...p,pieces:[{id:`piece-${p.id}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]})),contracts:[],relationships:s.relationships,socialSignals:[],day:1,matchId:'m3-private-main-1',rngSeed:343,difficulty:'pro',m2Enabled:true};};
const wrap=(id:string,state:unknown):PluginRuntimeSnapshot=>({pluginId:id,matchId:'m3-private-main-1',state,rngStep:1,profileDelta:{},ui:{hiddenNeverRender:'PRIVATE_SENTINEL'}});
function inaccessible(o:object,key:string){Object.defineProperty(o,key,{configurable:true,enumerable:true,get(){throw Error(`unauthorized read: ${key}`);}});}
function projections(r:PluginRuntimeSnapshot,c:MainMatchInitContext){return {seats:publicSeats(r,c.players),ledger:buildRuntimeLedgerFrame(r,c.players,'human'),facts:publicPsychFacts(r,c.players),markup:renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:r,players:c.players,humanId:'human'}))};}
function noPayload(v:unknown){const text=JSON.stringify(v);for(const token of ['PRIVATE_SENTINEL','authorizedTruth','fakerIds','privateLoad','willHonor','willExpose','plannedBetrayerIds'])assert.ok(!text.includes(token),token);}

test('audit generic host hooks do not inspect the judge answer, role list, other fragments or current bets',()=>{
 const c=context(),s=createAuditLedger(c),b=s.briefs[0]!;for(const key of ['truth','actual','fakerIds'])inaccessible(b,key);for(const p of s.players.filter(p=>!p.isHuman))inaccessible(b.fragments,p.id);inaccessible(s,'bets');
 const output=projections(wrap('auditLedger',s),c);assert.match(output.markup,/审计简报/);assert.deepEqual(output.facts,[]);assert.equal(output.ledger.events.length,0);noPayload(output);
});
test('paid audit identity is read from one receipt without rereading hidden identities or answer',()=>{
 const c=context();let s=createAuditLedger(c);const id=s.briefs[0]!.fakerIds[0]!;s=burnAuditCheck(s,'human',id);for(const key of ['truth','actual','fakerIds'])inaccessible(s.briefs[0]!,key);
 const view=getAuditPublicView(s);assert.deepEqual(view.paidCheck,{round:1,targetId:id,isFaker:true});assert.equal('truth' in view,false);noPayload(projections(wrap('auditLedger',s),c));
});
test('unverified audit identities and future brief answers cannot alter a public projection',()=>{
 const c=context(),a=createAuditLedger(c),b=structuredClone(a);b.briefs[0]!.fakerIds=[b.players.at(-1)!.id,b.players.at(-2)!.id];b.briefs[0]!.truth=!a.briefs[0]!.truth;b.briefs[0]!.actual=[1,2,3,4];for(let i=1;i<4;i++)inaccessible(b.briefs[i]!,'truth');
 assert.deepEqual(projections(wrap('auditLedger',a),c),projections(wrap('auditLedger',b),c));
});
function inspection(){const c=context(),rng=createSeededRng(343);let s=createSmuggling(c);s=resolveNpcSmuggling(lockSmugglingLoad(s,'human',0),rng);s=advanceSmugglingRound(s,rng);assert.equal(currentSmugglingPlan(s).inspectorId,'human');return {c,s};}
test('smuggling inspector generic host hooks never read the current sealed cargo or private promise decisions',()=>{
 const {c,s}=inspection();inaccessible(s,'privateLoad');for(const id of s.players.filter(p=>!p.isHuman).map(p=>p.id))inaccessible(s.teamClues,id);const out=projections(wrap('smuggling',s),c);assert.match(out.markup,/封箱/);noPayload(out);
});
test('smuggling paid scale receipt gives only a band and cannot reread exact current cargo',()=>{
 const {c,s}=inspection(),paid=burnSmugglingScan(s,'human');inaccessible(paid,'privateLoad');const out=projections(wrap('smuggling',paid),c);assert.match(out.markup,/合法称重/);assert.ok(!out.markup.includes('privateLoad'));noPayload(out);
});
test('changing an unscanned enemy load changes no public host projection or public psychology',()=>{
 const {c,s}=inspection(),other=structuredClone(s);other.privateLoad=s.privateLoad===10?80:10;assert.deepEqual(projections(wrap('smuggling',s),c),projections(wrap('smuggling',other),c));
});
