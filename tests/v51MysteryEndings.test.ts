import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig,type SeasonMode} from '../src/v2/types';
import {readMystery,type ColdroomMystery} from '../src/narrative/coldroomMystery';
import {startColdroom,syncColdroom,potatoContext} from '../src/story/campaign';
import {activePotatoScene,advancePotatoStory,createPotatoPreview,readPotatoStory} from '../src/story/potatoStory';
import {archivedMystery} from '../src/story/mysteryEndings';
import {MysteryCollection} from '../src/story/ColdroomArchive';
import {readColdroomLibrary,observeColdroom} from '../src/story/library';
import {archiveProgress} from '../src/v50/archiveData';
import {storyZone} from '../src/v50/location';
import type {SeasonState} from '../src/types/season';

function conclude(mode:SeasonMode,changes:Partial<ColdroomMystery>,skipStory=false){
  const config=createSeasonConfig(mode,'pro',510);
  const game=startColdroom(createConfiguredSeason('51-'+mode,config));
  const last=changes.decision==='report'?2:1;
  const state:SeasonState={
    ...game,phase:'SEASON_END',day:config.days,config:{...config,skipStory},
    players:game.players.map((p,i)=>({...p,isAlive:p.isHuman||last===2&&i===1})),
    endReason:last===1?'CHAMPION':null,championId:last===1?'human':null,
    storyState:{...game.storyState!,queue:[],seenFirstBlood:true,seenMidPressure:true,seenFinalEve:true},
    mystery:readMystery(changes)
  };
  return syncColdroom(state);
}
const exit:Partial<ColdroomMystery>={
  keys:['KEY_SOL12','KEY_MENU','KEY_PRICE'],seen:['egg_damp_soil'],revisited:['egg_damp_soil'],sprout:'timely'
};
const routes=[
  {changes:{keys:['KEY_PRICE']},id:'mystery_plated',zone:'Z06_tasting',title:'荣耀端盘'},
  {changes:{...exit,decision:'report'},id:'mystery_inspector',zone:'Z02_screening',title:'规则共谋'},
  {changes:exit,id:'mystery_exit',zone:'Z07_dock',title:'毒芽滚出冷链'},
  {changes:{...exit,sharedWith:'npc'},id:'mystery_exit_ally',zone:'Z07_dock',title:'毒芽滚出冷链'}
] as const;

for(const mode of ['grand_5d','compact_3d'] as const){
  for(const {changes,id,zone,title} of routes){
    test('B1 · '+mode+' · '+id+' 存档恢复、季末位置、回执与独立回放',()=>{
      const season=conclude(mode,{...changes,keys:[...changes.keys!]});
      const state=season.storyState!,scene=activePotatoScene(state)!;
      assert.equal(scene.sceneId,id);
      assert.ok(scene.title.includes(title));
      assert.equal(storyZone(season),zone);
      assert.equal(potatoContext(season).outcome,id==='mystery_inspector'?null:'win');
      const cursor=advancePotatoStory(state,scene.id);
      const restored=readPotatoStory(JSON.parse(JSON.stringify(cursor)),potatoContext(season));
      assert.equal(activePotatoScene(restored)?.line,1);
      const finished=syncColdroom({...season,storyState:advancePotatoStory(restored,scene.id,true)});
      assert.equal(storyZone(finished),zone);
      assert.deepEqual(finished.storyState?.queue,[]);
      assert.equal(archivedMystery(finished.storyState?.unlockedStoryNodes)?.id,id);
      const library=readColdroomLibrary(JSON.parse(JSON.stringify(observeColdroom(readColdroomLibrary(null),finished))));
      assert.ok(library.nodes.includes(id));
      // The synthetic winner has zero prior duels and zero aggressive moves.
      // The old low-profile award is collectible without interrupting the new chapter.
      assert.deepEqual(library.unlockedEndingIds, id==='mystery_inspector'?[]:
        zone==='Z07_dock'?['ending_solanine','hidden_forgotten_root']:['hidden_forgotten_root']);
      const progress=archiveProgress({library,trueEnding:false,chefUnlocked:false});
      assert.equal(progress.losses,0);
      assert.equal(progress.wins,id==='mystery_inspector'?0:1);
      assert.equal(progress.cards.Z07_dock.action,zone==='Z07_dock'?'finale':'sealed');
      if(zone==='Z07_dock'){
        assert.equal(progress.dockNode,id);
        assert.match(scene.currentLine.text,/SOL-12 阳性强制退仓/);
        assert.match(scene.lines[1].text,/D08 卷帘门/);
        assert.equal(scene.lines.some(l=>l.text.includes('盟友')),id==='mystery_exit_ally');
      }
      assert.deepEqual(activePotatoScene(createPotatoPreview(id))?.lines,scene.lines);
    });
  }
}
test('B1 · 跳过剧情仍保存 D08 许可，其他结局不覆盖已签许可',()=>{
  const skipped=conclude('compact_3d',exit,true);
  assert.deepEqual(skipped.storyState?.queue,[]);
  const library=observeColdroom(readColdroomLibrary(null),skipped);
  const next=observeColdroom(library,conclude('grand_5d',{keys:['KEY_PRICE']}));
  const progress=archiveProgress({library:readColdroomLibrary(next),trueEnding:false,chefUnlocked:true});
  assert.equal(progress.cleared,true);
  assert.equal(progress.dockNode,'mystery_exit');
  assert.equal(archiveProgress({library:readColdroomLibrary({nodes:['victory']}),trueEnding:false,chefUnlocked:true}).dockNode,'victory');
});
test('B1 · 新回执未留档不露结局名，同逃与独行均可回放',()=>{
  const render=(nodes:Parameters<typeof MysteryCollection>[0]['nodes'])=>renderToStaticMarkup(createElement(MysteryCollection,{nodes,onReplay:()=>assert.fail()}));
  assert.doesNotMatch(render([]),/荣耀端盘|规则共谋|毒芽滚出冷链|同逃篇/);
  assert.match(render(['mystery_exit_ally']),/1 \/ 3/);
  const html=render(['mystery_exit','mystery_exit_ally']);
  assert.match(html,/data-food-chapter="mystery_exit"/);
  assert.match(html,/data-food-chapter="mystery_exit_ally"/);
});
test('B1 · 无新字段的已留档结局与专属结局保持不变',()=>{
  const {mystery,...old}=conclude('grand_5d',exit);
  assert.ok(mystery);
  const withLegacy={...old,storyState:createPotatoPreview('victory',old.sessionId)};
  assert.equal(activePotatoScene(syncColdroom(withLegacy).storyState!)?.nodeId,'victory');
  const quiet=conclude('grand_5d',{});
  assert.equal(activePotatoScene(quiet.storyState!)?.nodeId,'hidden_forgotten_root');
});
for(const ending of ['NORMAL','MIRROR_DEFEAT','TRUE'] as const){
  test('B1 · 低匹斯逆转仅在镜像覆写成功时保留旧通关许可 / '+ending,()=>{
    const fresh=startColdroom(createConfiguredSeason('late-win',createSeasonConfig('compact_3d','pro',511)));
    const result=syncColdroom({...fresh,day:3,phase:'SEASON_END',ending,championId:'human',endReason:'CHAMPION',
      players:fresh.players.map(p=>({...p,isAlive:p.isHuman})),mystery:readMystery(),
      seasonTelemetry:{playerDeathMatchCount:1,aggressiveActionCount:1,cooperationCount:0,betrayalCount:0,roundsSurvived:3}});
    const library=observeColdroom(readColdroomLibrary(null),result);
    assert.equal(library.nodes.includes('victory'),ending==='TRUE');
    assert.equal(library.nodes.includes('mystery_plated'),ending!=='TRUE');
    assert.equal(archiveProgress({library,trueEnding:false,chefUnlocked:true}).cleared,ending==='TRUE');
  });
}
