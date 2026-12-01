/** Optional paths are relative to Vite's base. Empty slots require no network or image assets. */
export type IntroPanelId='debt'|'invitation'|'transport'|'hall'|'wrist';
export type EndingKind='NORMAL'|'TRUE'|'MIRROR_DEFEAT';
export type IllustrationSlot=IntroPanelId|import('./comicData').ComicArtId|'ending_normal'|'ending_true'|'ending_mirror_defeat';
export const IMAGE_OVERRIDES:Partial<Record<IllustrationSlot,string>>={};
export const INTRO_PANELS:readonly {id:IntroPanelId;title:string;caption:string;detail:string}[]=[
  {id:'debt',title:'01 / 异常流水',caption:'灰鲸保理的四笔坏账，汇入同一个空壳账户。',detail:'11月14日22:40。陈砚正在复核老周失踪前留下的平账记录。'},
  {id:'invitation',title:'02 / 清算通知',caption:'无署名信封内装着通知单与NO.07参赛牌。',detail:'“封闭清算局。赢家全额代偿，输家抵债。明晚23:00，东区三号冷库。”'},
  {id:'transport',title:'03 / 冷库接驳',caption:'车辆驶入东区三号冷库的卸货通道。',detail:'登记员核对07号参赛牌，收走通讯设备。'},
  {id:'hall',title:'04 / 规则大厅',caption:'铁门合拢，七名参赛者已经坐在长桌旁。',detail:'“07号已到齐。第一日规则将在三分钟后公示。”'},
  {id:'wrist',title:'05 / 参赛账户',caption:'NO.07账户启用。匹斯余额：零。',detail:'陈砚核对参赛编号，开始记录清算所的资金流向。'},
];
export const ENDING_COPY:Readonly<Record<EndingKind,{label:string;title:string;monologue:string;detail:string}>>={
  NORMAL:{label:'DEBT CLEARED / 协议终结',title:'完美受试者',monologue:'两百四十万的担保注销了。老周的底账还得接着查。',detail:'冷库后门开放。离场回执已签发，带缺口的金属币随身保留。'},
  TRUE:{label:'OBSERVATION ENDED / 底账已取证',title:'打破黑箱',monologue:'底账已经拷走。前07号老周的失踪记录，也在里面。',detail:'镜像观测单元停机。东区天亮，导出的账页与人员记录进入取证清单。'},
  MIRROR_DEFEAT:{label:'OVERRIDE REJECTED / 覆写未遂',title:'底账仍封存',monologue:'担保已经核销。底账没拿到，先把现有证据带出去。',detail:'常规冠军与清算回执有效，镜像观测单元仍在运行。'},
};
