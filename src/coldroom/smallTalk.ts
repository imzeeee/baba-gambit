import {createSeededRng} from '../utils/rng';
import type {PersonalityVector} from '../types/game';
/** Only public identity and public mood enter idle chat. It has no game-state side effects. */
export function coldroomSmallTalk(id:string,day:number,visit:number,mood:string,personality?:Readonly<PersonalityVector>):string {
 const temperament=personality?.vengeance&&personality.vengeance>.75?['谁把我的编号划了一道，我记得。纸上没写不等于没发生。','那张餐巾纸上有三处划痕。我数过，不是两处。']:personality?.risk&&personality.risk>.7?['要不把这张长椅也摆上桌？我看它比抽签板吉利。','坐靠门那头，轮到我的时候省两步。']:personality?.logic&&personality.logic>.8?['这秤每次都停在同一个数。先别夸自己瘦了。','顶灯亮了几次我都记着，别拿感觉当数。']:['长椅给你留了一半。别把泥蹭到我这边就行。','说好的事先记在纸上，省得回头各算各的。'];
 const lines=mood==='sweat'||mood==='tilt'?['我在这儿坐一会儿。抽签板上的字看久了晃眼。','灯又亮了一档。你帮我看看，皮上没多什么吧？','先不谈条件。让我把这口气喘匀。']:[...temperament,'货架最底下那格不直，坐的时候往里挪一点。','这里的编号贴得挺牢，想揭下来还得另找办法。','刚才那张餐巾纸不是我的。上面的字倒是眼熟。'];
 return lines[Math.floor(createSeededRng(`coldroom-chat:${id}:${day}:${visit}`)()*lines.length)];
}
