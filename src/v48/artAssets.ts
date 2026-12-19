/** Existing public files are supplied by Vite, so empty illustration slots never issue requests. */
declare const __PIXEL_PUBLIC_ART__: readonly string[];
export const PIXEL_PUBLIC_ART:readonly string[]=typeof __PIXEL_PUBLIC_ART__==='undefined'?[]:__PIXEL_PUBLIC_ART__;
export function resolvePublicArtPath(candidates:readonly string[],available:readonly string[]=PIXEL_PUBLIC_ART,base=import.meta.env?.BASE_URL??'./'):string|undefined {
 const found=candidates.find(path=>/^art\/(?:cover|(?:title|story|origins)\/[a-zA-Z0-9_-]+)\.(?:jpg|jpeg|png)$/.test(path)&&available.includes(path));
 return found?`${base.endsWith('/')?base:`${base}/`}${found}`:undefined;
}
export const TITLE_PIXEL_PATHS=['art/cover.jpg','art/cover.jpeg','art/title/title_bg.jpg','art/title/title_bg.jpeg','art/title/title_bg.png'] as const;
/** Numbered hand-off contract. Titles and summaries are descriptive art notes, not new script. */
export const PIXEL_STORY_SLOTS=[
 {id:'prologue_fall',path:'art/story/story_01.jpg',title:'序幕 · 滚落',summary:'雨夜路灯下，破塑料袋里的黄皮土豆滚过积水，落向冒冷气的铁格栅。'},
 {id:'prologue_coldroom',path:'art/story/story_02.jpg',title:'序幕 · 特级食材筛选室',summary:'NO.09站在冷库货架与顶灯之间；远景保留空转榨汁机和油锅。'},
 {id:'intermission_first_blood',path:'art/story/story_03.jpg',title:'幕间 · 风味处理',summary:'朱红警灯、工作台与热雾；土豆躲在前景角落，把泥土盖在头上。'},
 {id:'intermission_mid_pressure',path:'art/story/story_04.jpg',title:'幕间 · 强光',summary:'顶灯光束直落，土豆表皮微绿，头顶冒出一点嫩芽。'},
 {id:'intermission_final_eve',path:'art/story/story_05.jpg',title:'幕间 · 最后两人',summary:'长桌两端的终局对峙。左右留出前景席位，运行时叠加NO.09与真实最后对手。'},
 {id:'ending_false_victory',path:'art/story/story_06.jpg',title:'尾声 · 免烹金牌',summary:'冷库厚门开启，暖光照进来；白手套机械臂托起土豆。'},
 {id:'ending_michelin',path:'art/story/story_07.jpg',title:'尾声 · 最高级风味',summary:'白桌布、银刀叉与瓷盘，狂热高帽主厨站在餐桌后方。'},
 {id:'ending_solanine',path:'art/story/story_08.jpg',title:'尾声 · 龙葵素',summary:'前景缺角土豆切口幽绿、新芽直立；背景主厨扼喉倒下。'},
 {id:'ending_dealer',path:'art/story/story_09.jpg',title:'尾声 · 下一局',summary:'半开的后厨门外停着冷链货车，车内蔬菜探头；发芽土豆留在走廊前景。'},
 {id:'ending_eliminated',path:'art/story/story_10.jpg',title:'尾声 · 筛选不合格',summary:'薯条传送带与冒泡油锅，土豆蚊香眼，朱红风味处理印章。'},
] as const;
export function pixelStorySource(sceneId:string,available:readonly string[]=PIXEL_PUBLIC_ART,base=import.meta.env?.BASE_URL??'./'):string|undefined {
 const slot=PIXEL_STORY_SLOTS.find(item=>item.id===sceneId);
 return slot?resolvePublicArtPath([slot.path,slot.path.replace(/\.jpg$/,'.jpeg')],available,base):undefined;
}

export const ORIGIN_PIXEL_PATHS={forensic_auditor:['art/origins/origin_01.jpg','art/origins/origin_01.jpeg'],debt_broker:['art/origins/origin_02.jpg','art/origins/origin_02.jpeg'],insolvency_risk:['art/origins/origin_03.jpg','art/origins/origin_03.jpeg']} as const;
export function originPixelSource(id:string){return id in ORIGIN_PIXEL_PATHS?resolvePublicArtPath(ORIGIN_PIXEL_PATHS[id as keyof typeof ORIGIN_PIXEL_PATHS]):undefined;}
