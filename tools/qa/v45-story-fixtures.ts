import {readFileSync,writeFileSync} from 'node:fs';
import {ALL_POTATO_STORY_SCENES} from '../../src/story/potatoStory';
import {ENDING_GALLERY} from '../../src/story/endingGallery';
import {INGREDIENT_BANTER} from '../../src/story/ingredientBanter';
import {readColdroomLibrary} from '../../src/story/library';
const root=new URL('../../artifacts/v4.5-qa/',import.meta.url);
const fixture=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')).fixtures.lobby;
const gallery=readColdroomLibrary({nodes:['prologue','first_blood','mid_pressure','final_eve',...ENDING_GALLERY.map(e=>e.nodeId)],unlockedBanterIds:INGREDIENT_BANTER.map(e=>e.id)});
writeFileSync(new URL('story-fixtures.json',root),JSON.stringify({fixture,scripts:Object.fromEntries(ALL_POTATO_STORY_SCENES.map(s=>[s.id,s.lines.map(l=>l.text)])),gallery,endings:ENDING_GALLERY},null,2));
