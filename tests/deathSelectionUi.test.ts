import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import DeathGameSelection,{deathSelectionCards} from '../src/components/social/DeathGameSelection';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {SeasonState} from '../src/types/season';

const games=GAME_CATALOGUE.filter(game=>game.kind==='knockout');
const seed=()=>createConfiguredSeason('choice-ui',createSeasonConfig('grand_5d','pro',609));
function fixture(humanFirst:boolean):SeasonState {
  const season=seed(),human=season.players.find(player=>player.isHuman)!,npc=season.players.find(player=>!player.isHuman)!;
  return {...season,phase:'DEATH_MATCH_SELECT',duelId:1,eliminationPair:humanFirst?[human.id,npc.id]:[npc.id,human.id],deathChooserId:humanFirst?npc.id:human.id,deathCandidates:games.slice(0,3).map(game=>game.id)};
}
const render=(season:SeasonState)=>renderToStaticMarkup(createElement(DeathGameSelection,{season,onChoose:()=>{}}));

for(const humanFirst of [true,false])test(`human ${humanFirst?'nomination':'challenged'} UI offers three enabled public game cards and a distinct confirmation`,()=>{
  const season=fixture(humanFirst),html=render(season);
  assert.ok(html.includes('data-manual-choice="true"'));
  assert.equal((html.match(/data-death-game-card=/g)??[]).length,3);
  assert.equal((html.match(/aria-pressed="false"/g)??[]).length,3);
  for(const id of season.deathCandidates!){const game=games.find(item=>item.id===id)!;assert.ok(html.includes(game.name));assert.ok(html.includes(game.archetype));assert.ok(html.includes(game.description));assert.ok(html.includes(`data-death-game-card="${id}"`));}
  assert.match(html,/<button[^>]*data-death-confirm="true"[^>]*disabled=""/);
  assert.match(html,/<button[^>]*data-death-recommend="true"/);
  assert.ok(html.includes('按对手性格自动推荐'));
  assert.ok(!html.includes('由对手依据性格钦点项目'));
});

test('NPC-only choice surface has no manual card or required player action',()=>{
  const season=fixture(true),npcs=season.players.filter(player=>!player.isHuman);
  const html=render({...season,eliminationPair:[npcs[0]!.id,npcs[1]!.id],deathChooserId:npcs[1]!.id});
  assert.ok(html.includes('data-death-auto="true"'));assert.ok(html.includes('data-manual-choice="false"'));
  assert.equal((html.match(/<button/g)??[]).length,0);
  assert.ok(!html.includes('data-death-confirm'));
});

test('every registered knockout can render its metadata without executing a runtime loader',()=>{
  assert.equal(games.length,30);
  for(const game of games){
    const cards=deathSelectionCards([game.id]);assert.equal(cards[0],game);
    const html=render({...fixture(true),deathCandidates:[game.id]});
    assert.ok(html.includes(`data-death-game-card="${game.id}"`));assert.ok(html.includes(game.archetype));assert.ok(html.includes(game.description));
  }
  assert.deepEqual(deathSelectionCards(['not-a-game','blindAuction']),[]);
});

test('rendering a saved NPC chooser with a human participant never mutates the old checkpoint',()=>{
  const season=fixture(true),before=JSON.stringify(season);render(season);assert.equal(JSON.stringify(season),before);
  assert.equal(season.deathChooserId,season.eliminationPair![1]);
});
