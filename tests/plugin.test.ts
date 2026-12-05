import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PixelAvatar from '../src/components/pixel/PixelAvatar';
import { createSeasonPlayers, getContestantPresentation } from '../src/data/npcs';
import BlackAndWhiteView from '../src/minigames/blackAndWhite/View';
import type { EmotionState, Player } from '../src/types/game';

function renderDuel(players: Player[], day = 1): string {
  return renderToStaticMarkup(createElement(BlackAndWhiteView, {
    players,
    contracts: [],
    day,
    onBurnPiece: () => { throw new Error('Rendering must not spend currency.'); },
    onComplete: () => { throw new Error('Rendering must not settle an unplayed duel.'); },
  }));
}

test('the duel plugin renders every season opponent without leaking the standalone opponent identity', () => {
  const roster = createSeasonPlayers();
  const human = roster.find((player) => player.isHuman)!;
  for (const opponent of roster.filter((player) => !player.isHuman)) {
    const participants = [human, opponent];
    const snapshot = structuredClone(participants);
    const markup = renderDuel(participants);
    const presentation = getContestantPresentation(opponent.id);
    assert.ok(markup.includes(`CAM_${opponent.codename}`));
    assert.ok(markup.includes(opponent.name));
    assert.ok(markup.includes(opponent.roleTitle));
    assert.ok(markup.includes(presentation.archetype));
    assert.ok(markup.includes(presentation.accent));
    if (opponent.id !== 'lu-xiao') assert.doesNotMatch(markup, /陆骁|CAM_02|疯赌徒/);
    assert.deepEqual(participants, snapshot);
    const tableCards = markup.match(/<div class="table-card [\s\S]*?<\/div>/g)!;
    assert.equal(tableCards.length, 2);
    assert.ok(tableCards.every((card) => !card.includes('card-number')));
  }
});

test('all preset portraits support four distinct expression layers and their configured accent', () => {
  const emotions: EmotionState[] = ['calm', 'smirk', 'sweat', 'tilt'];
  for (const player of createSeasonPlayers()) {
    const accent = getContestantPresentation(player.id).accent;
    const portraits = emotions.map((emotion) => renderToStaticMarkup(createElement(PixelAvatar, {
      seed: player.avatarSeed, name: player.name, emotion, accent,
    })));
    assert.equal(new Set(portraits).size, 4);
    for (let index = 0; index < emotions.length; index++) {
      assert.ok(portraits[index]!.includes(`data-emotion="${emotions[index]}"`));
      assert.ok(portraits[index]!.includes(accent));
      assert.ok(portraits[index]!.includes('viewBox="0 0 160 176"'));
    }
  }
});

test('a later season duel with no currency explains the current balance instead of claiming it is day one', () => {
  const roster = createSeasonPlayers();
  const human = roster.find((player) => player.isHuman)!;
  const opponent = roster.find((player) => player.id === 'chen-yu')!;
  const markup = renderDuel([human, opponent], 2);
  assert.ok(markup.includes('你当前没有匹斯。此局无法使用透视。'));
  assert.ok(markup.includes('data-emotion="tilt"'));
  assert.doesNotMatch(markup, /首日 0 匹斯起跑/);
});
