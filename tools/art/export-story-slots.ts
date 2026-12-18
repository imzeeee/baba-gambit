import {mkdirSync,writeFileSync} from 'node:fs';
import {PIXEL_STORY_SLOTS} from '../../src/v48/artAssets';

// Art hand-off only: no engine, player save or generated image is modified.
const target=new URL('../../artifacts/v4.8-qa/',import.meta.url);
mkdirSync(target,{recursive:true});
writeFileSync(new URL('story-art-brief.json',target),JSON.stringify({version:'4.8.0',ratio:'2:1',slots:PIXEL_STORY_SLOTS},null,2)+'\n');
writeFileSync(new URL('story-art-brief.md',target),'# v4.8.0 十幅主线分镜出图对齐表\n\n**包含终局剧透，仅供美术制作。** 所有路径相对于部署 BASE_URL；未放入的图继续使用原生绘本，不发送缺图请求。建议 2:1，文字与主要动作保留安全区。第五幅预留左右人物位，由程序绘制本局真实对手，勿把固定食材画死。\n\n| 文件 | 章节标题 | 画面摘要 |\n| --- | --- | --- |\n'+PIXEL_STORY_SLOTS.map(slot=>`| \`${slot.path}\` | ${slot.title} | ${slot.summary} |`).join('\n')+'\n');
console.log(`Exported ${PIXEL_STORY_SLOTS.length} story slots to artifacts/v4.8-qa/story-art-brief.{json,md}`);
