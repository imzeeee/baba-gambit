/** Optional paths are relative to Vite's base. Empty slots require no network or image assets. */
export type IntroPanelId='debt'|'invitation'|'transport'|'hall'|'wrist';
export type EndingKind='NORMAL'|'TRUE'|'MIRROR_DEFEAT';
export type IllustrationSlot=IntroPanelId|import('./comicData').ComicArtId|'ending_normal'|'ending_true'|'ending_mirror_defeat';
export const IMAGE_OVERRIDES:Partial<Record<IllustrationSlot,string>>={};
export const INTRO_PANELS:readonly {id:IntroPanelId;title:string;caption:string;detail:string}[]=[
  {id:'debt',title:'01 / 催款通知',caption:'医院的预约单，被催款通知盖住了。',detail:'催收日期不断提前。你可以推迟接电话，却不能推迟下一次治疗。'},
  {id:'invitation',title:'02 / 豁免邀请',caption:'一封没有寄件人的邀请函，承诺注销全部债务。',detail:'“自愿参赛。唯一胜者。永久豁免。”细小的条款，挤在签名栏旁边。'},
  {id:'transport',title:'03 / 雨夜移送',caption:'黑色车辆驶过最后一盏路灯。',detail:'车窗没有倒影。登记员收走手机，把你的名字换成编号。'},
  {id:'hall',title:'04 / 规则大厅',caption:'所有椅子，都朝着同一个出口。',detail:'冷白灯亮起。这里不讨论债务是否公平，只核对谁还能继续支付。'},
  {id:'wrist',title:'05 / 账户启用',caption:'腕上的编号亮起。匹斯余额：零。',detail:'“协议已生效。请在规则允许的范围内，证明你值得被保留。”'},
];
export const ENDING_COPY:Readonly<Record<EndingKind,{label:string;title:string;monologue:string;detail:string}>>={
  NORMAL:{label:'DEBT CLEARED / 观测完成',title:'完美受试者',monologue:'他们注销了我的债，却还没有删除我的编号。',detail:'清算单落在桌上。出口已经打开，监控仍然亮着。'},
  TRUE:{label:'OBSERVATION ENDED / 自由变量',title:'打破黑箱',monologue:'这一次，屏幕没有替我写下下一步。',detail:'电缆垂落。第一次，没有人催促你在倒计时结束前作出选择。'},
  MIRROR_DEFEAT:{label:'OVERRIDE REJECTED / 覆写未遂',title:'循环仍在',monologue:'门后的那个人，仍在使用我的习惯。',detail:'冠军记录并未被收回。未完成的出口，留给下一次循环。'},
};
