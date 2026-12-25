import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import '../src/v40/bootstrap';
import ColdroomJournal from '../src/coldroom/ColdroomJournal';
import {PcsLedger} from '../src/coldroom/PcsLedger';
import {emptyColdroomSecrets} from '../src/coldroom/secretStore';
import {investigate,questionSuspect} from '../src/narrative/coldroomMystery';
import {TRACE_GROUPS,traceFor} from '../src/narrative/judasRoster';
import {TraceFile} from '../src/narrative/TraceFile';
import {createConfiguredSeason} from '../src/season/engine';
import {startColdroom} from '../src/story/campaign';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from '../src/story/foodRoster';
import {FoodStudyCard} from '../src/art/ArtGallery';
import type {SeasonState} from '../src/types/season';
import {createSeasonConfig} from '../src/v2/types';

const open=()=>startColdroom(createConfiguredSeason('file',createSeasonConfig('grand_5d','pro',952)));
const journal=(season:SeasonState,preview=false)=>renderToStaticMarkup(createElement(ColdroomJournal,{season,data:emptyColdroomSecrets(),preview}));
const roster=(season:SeasonState)=>renderToStaticMarkup(createElement(TraceFile,{season}));
const ledger=(season:SeasonState)=>renderToStaticMarkup(createElement(PcsLedger,{season}));

test('M2 · receipt labels appear only on discovered pages, preview never inherits campaign findings',()=>{
  const game=open(), poster=investigate(game,'egg_rule_poster','look');
  assert.doesNotMatch(journal(poster),/data-mystery-note/);
  const note=investigate(poster,'egg_alliance_napkin','look');
  assert.match(journal(note),/data-mystery-note="egg_rule_poster"/);
  assert.doesNotMatch(journal(note),/data-mystery-note="egg_box_mirror"/);
  assert.match(journal(note),/data-secret-count="true">2 \/ 12/);
  assert.doesNotMatch(journal(note,true),/data-mystery-note|data-journal-tab/);
  assert.doesNotMatch(journal({...poster,judas:{judasId:null,ledger:[],statements:[]}}),/data-interview-mark|data-mystery-note|data-journal-tab/);
});

test('M2 · all sixteen archive opponents carry exactly their own material label, not an eligibility flag',()=>{
  const all=renderToStaticMarkup(createElement(TraceFile,{allFoods:true}));
  assert.equal(all.match(/data-journal-suspect=/g)?.length,16);
  assert.equal(all.match(/data-trace-group=/g)?.length,16);
  assert.doesNotMatch(all,/内鬼|清白|data-interview-mark/);
  for(const food of [FOOD_PROTAGONIST,...FOOD_NPC_PRESETS]){
    const card=renderToStaticMarkup(createElement(FoodStudyCard,{food,appearances:0,eliminations:0}));
    const group=traceFor(food.id);
    if(food.id==='human') assert.doesNotMatch(card,/data-trace-group/);
    else {
      assert.ok(group);
      assert.ok(card.includes(TRACE_GROUPS[group].label));
      assert.ok(card.includes(`data-trace-group="${group}"`));
    }
  }
});

test('M2 · only heard words get filed, including the exact suspicious line even after elimination',()=>{
  const s=open(), id=s.judas!.judasId!, innocent=s.players.find(p=>!p.isHuman&&p.id!==id)!.id;
  const withoutOil=investigate(s,'egg_rule_poster','look');
  const armed=investigate(investigate(withoutOil,'egg_alliance_napkin','look'),'egg_rule_poster','wipe');
  const first=questionSuspect(armed,innocent,'A');
  assert.match(roster(first),/data-testimony="A"/);
  assert.doesNotMatch(roster(first),/data-interview-mark/);
  const second=questionSuspect(first,id,'A');
  const html=roster({...second,players:second.players.map(p=>p.id===id?{...p,isAlive:false}:p)});
  assert.equal(html.match(/data-interview-mark=/g)?.length,1);
  for(const entry of second.judas!.statements) assert.ok(html.includes(entry.quote));
  assert.match(html,/已出局/);
  assert.doesNotMatch(html,/真凶|破译了|确认内鬼/);
});

test('M2 · trace and alibis require their sources, changing the private role does not identify a suspect',()=>{
  const s=open(), first=s.judas!.ledger[0]!, seats=s.players.slice(1);
  const id=seats.find(p=>p.id!==s.judas!.judasId)!.id;
  const later={...s,day:2,judas:{...s.judas!,ledger:[first,{...first,day:2,alibis:[seats[1]!.id,seats[2]!.id]}]}};
  assert.doesNotMatch(roster(later),/trace-alibi|trace-sample/);
  assert.equal(roster(later),roster({...later,judas:{...later.judas,judasId:id}}));
  const napkin=investigate(later,'egg_alliance_napkin','look');
  assert.equal(roster(napkin).match(/trace-alibi/g)?.length,2);
  assert.doesNotMatch(roster(napkin),/trace-sample/);
  const mirror=investigate(investigate(napkin,'egg_box_mirror','look'),'egg_box_mirror','inspect');
  assert.match(roster(mirror),/trace-sample/);
});

test('M2 · ledger highlights public daily swings, conceals private PCS transfer partners and close calls',()=>{
  const s=open(), first=s.judas!.ledger[0]!;
  const standings=first.standings.map((row,index)=>({...row,pcs:index===1?7:3}));
  const next={...first,day:2,standings:standings.map((row,index)=>index===1?{...row,pcs:5}:row)};
  const later={...s,day:2,judas:{...s.judas!,ledger:[{...first,standings},next]}};
  const html=ledger(later);
  assert.match(html,/data-change="loss"/);
  assert.ok(html.includes(s.players[1]!.name+' 少了 2 枚'));
  const from=s.players[1]!.id,to=s.players[2]!.id;
  const altered={...next,closeCall:from,transfers:[{from,to,amount:9}]};
  assert.equal(html,ledger({...later,judas:{...later.judas,ledger:[later.judas.ledger[0]!,altered]}}));
});
