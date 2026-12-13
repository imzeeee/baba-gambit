import type {PotatoNodeId} from './potatoStory';

export const ENDING_GALLERY=[
 {id:'ending_solanine',nodeId:'victory',title:'龙葵素反杀',hint:'赢到最后，看看免烹金牌背面写了什么。',acts:4},
 {id:'ending_eliminated',nodeId:'eliminated',title:'风味处理',hint:'第二日以后，失手的人会留下另一份回执。',acts:1},
 {id:'hidden_uprising',nodeId:'hidden_uprising',title:'冷库大起义：掀翻油锅',hint:'全程不背刺，与伙伴保持信任并夺冠。',acts:2},
 {id:'hidden_forgotten_root',nodeId:'hidden_forgotten_root',title:'墙角生根：被遗忘的真梦',hint:'常规阶段避开全部淘汰赛，保持低调直至夺冠；终局决赛不计。',acts:2},
 {id:'hidden_speedrun_fries',nodeId:'hidden_speedrun_fries',title:'极速薯条优等生',hint:'也许第一日就交卷，会收到不一样的回执。',acts:1},
] as const satisfies readonly {id:string;nodeId:PotatoNodeId;title:string;hint:string;acts:number}[];
export type GalleryEndingId=typeof ENDING_GALLERY[number]['id'];
