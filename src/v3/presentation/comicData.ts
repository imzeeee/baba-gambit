import type {DebtMotivation} from './comicState';
export type ComicArtId='comic_debt'|'comic_freeze'|'comic_alley'|'comic_envelope'|'comic_contract';
export const DEBT_CHOICES:readonly {id:DebtMotivation;label:string;detail:string}[]=[
  {id:'surgery',label:'筹措至亲手术费',detail:'历史档案：手术费筹款记录。'},
  {id:'vindication',label:'洗清财务嫁祸冤案',detail:'历史档案：财务担保争议记录。'},
  {id:'inheritance',label:'赎回被吞并的家业',detail:'历史档案：资产清算记录。'},
];
export const OPENING_COMIC:readonly {art:ComicArtId;title:string;line:string}[]=[
  {art:'comic_debt',title:'01 / 复核',line:'四笔坏账全进了同一个账户。我把流水单另存一份。'},
  {art:'comic_freeze',title:'02 / 冻结',line:'权限被吊销。我核对了冻结通知，账户尾号4912。'},
  {art:'comic_alley',title:'03 / 接驳',line:'我按通知抵达东区三号冷库，入口有专人核验编号。'},
  {art:'comic_envelope',title:'04 / 来信',line:'我拆开信封：一张封闭清算局通知单，一块07号参赛牌。'},
];
