/** Authored dossier props; this module is split from the engine and contains no live game secrets. */
export const INTEL_SECRETS:Readonly<Record<string,{title:string;summary:string;resentedBy:readonly string[]}>>={
  'lin-mo':{title:'林晚的杠杆清算单',summary:'收益转负时，连盟约也会被计入可抛售资产。',resentedBy:['chen-yu','xia-zhi']},
  'lu-xiao':{title:'老K的连带欠条',summary:'他替弟弟背下赌债，残局夸大的筹码是最不愿示弱的软肋。',resentedBy:['lin-mo','chen-yu']},
  'su-wan':{title:'白露的封口档案',summary:'忠诚可以再次议价；负面档案的回购账仍未结清。',resentedBy:['xia-zhi','chen-yu']},
  'chen-yu':{title:'陆沉的事故责任书',summary:'事故赔偿耗尽积蓄；承诺与背叛比账面收益更难放下。',resentedBy:['xia-zhi','zhou-mingyuan']},
  'xia-zhi':{title:'苏晴的调查借据',summary:'为寻找兄长借下调查经费，证伪和报复有时压过自保。',resentedBy:['lin-mo','su-wan']},
  'zhou-mingyuan':{title:'周明远的欠薪账册',summary:'他替工人承担欠薪，看重义气，也容易被激将越过止损线。',resentedBy:['lin-mo','gu-an']},
  'gu-an':{title:'顾安的担保与休学书',summary:'家族担保债逼他休学；多人政治施压会扰乱独立推理。',resentedBy:['zhou-mingyuan','chen-yu']},
};
