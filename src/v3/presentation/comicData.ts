import type {DebtMotivation} from './comicState';
export type ComicArtId='comic_debt'|'comic_freeze'|'comic_alley'|'comic_envelope'|'comic_contract';
export const DEBT_CHOICES:readonly {id:DebtMotivation;label:string;detail:string}[]=[
  {id:'surgery',label:'筹措至亲手术费',detail:'缴费窗口关门前，我必须回去。'},
  {id:'vindication',label:'洗清财务嫁祸冤案',detail:'别人的签名，成了我的债。'},
  {id:'inheritance',label:'赎回被吞并的家业',detail:'那扇门后，还有人等我开工。'},
];
export const OPENING_COMIC:readonly {art:ComicArtId;title:string;line:string}[]=[
  {art:'comic_debt',title:'01 / 逾期',line:'凌晨三点，手机又亮了。我已经不敢数未接来电。'},
  {art:'comic_freeze',title:'02 / 冻结',line:'账户里的最后一点钱，也不再属于我。'},
  {art:'comic_alley',title:'03 / 雨巷',line:'雨没有停。能求的人，我都已经求过。'},
  {art:'comic_envelope',title:'04 / 来信',line:'门缝里滑进一封信。收件处没有名字，只有我的清算编号。'},
];
