/** Complete responses to public audit/customs events, never role or hidden amount previews. */
type Kind='AUDIT_CAUGHT'|'AUDIT_DECEIVED'|'EMPTY_TRAP'|'SMUGGLE_CAUGHT'|'TIP_EXPOSED';
const LINES:Readonly<Record<string,Record<Kind,readonly string[]>>>= {
 human:{AUDIT_CAUGHT:['这两份核验单对不上，先核原始凭据。','口供可以改，盖过章的流水改不了。'],AUDIT_DECEIVED:['多数人认错，做账的人就能收钱。','我把证词当了凭据，这笔得重查。'],EMPTY_TRAP:['空箱也能带走赔偿，条款写得很清楚。','钱没有装进去，误查的保证金照算。'],SMUGGLE_CAUGHT:['装箱额和怀疑额都落在单子上了。','箱子扣下，这笔损失归我。'],TIP_EXPOSED:['放行的条件，是另一只箱子的区间。','阵营名单没变，交易记录变了。']},
 'lin-mo':{AUDIT_CAUGHT:['这份证词不能再计入可信资产。','原始凭据有差额，我撤回刚才的判断。'],AUDIT_DECEIVED:['我低估了同一份假口供的传播速度。','多数同意，也填不上凭据的缺口。'],EMPTY_TRAP:['你的箱内是零，我却付出了半笔怀疑额。','我核了金额，没核装箱动机。'],SMUGGLE_CAUGHT:['差额全被扣走了，没有回旋余额。','这次查扣按边界成立。'],TIP_EXPOSED:['有人把团队的风险折成了个人收益。','放行承诺的对价，现在对上了。']},
 'lu-xiao':{AUDIT_CAUGHT:['两张纸一块摆，你这话还怎么圆？','别再报别的数，就对着这条说。'],AUDIT_DECEIVED:['我跟着人多的押，倒让做账的收钱。','信了你这一口，赔的可不是嘴皮子。'],EMPTY_TRAP:['空着来的？我的赔偿倒装得挺满。','这一只空箱，真让我白交了钱。'],SMUGGLE_CAUGHT:['正好卡住，连一角都没给我留。','行，箱子给你，后头还有几轮。'],TIP_EXPOSED:['同桌吃饭，转身卖我的箱子？','你出去的路，是拿队友垫出来的。']},
 'su-wan':{AUDIT_CAUGHT:['既然口供冲突，那就别替谁留面子了。','我收回那句话，凭据比场面要紧。'],AUDIT_DECEIVED:['我们说得那么齐，恰好替人盖了假章。','赢的人没吵，吵的人替他押错了。'],EMPTY_TRAP:['你把空箱摆得这么重，我倒先失了分寸。','这份赔偿，是我自己报出来的。'],SMUGGLE_CAUGHT:['扣单既然盖了章，我另找退路。','当着全组的面，这次认账。'],TIP_EXPOSED:['嘴上叫队友，私底下早谈好了价。','你的放行许诺，原来用的是别人的箱子。']},
 'chen-yu':{AUDIT_CAUGHT:['原始凭据在这，别再换说法。','证词的署名我记住了。'],AUDIT_DECEIVED:['你靠我们的错账拿分，这事记上。','现在知道是谁把人往错边带了。'],EMPTY_TRAP:['空箱。赔偿我付，账也记着。','你这一手不是运钱，是收误查费。'],SMUGGLE_CAUGHT:['没收金额我核过了，后面再算。','这一箱落你手里，我认裁决。'],TIP_EXPOSED:['队友这两个字，以后别再叫我。','你拿我的箱子换自己的门票，我记清了。']},
 'xia-zhi':{AUDIT_CAUGHT:['两份相反证词，至少一份有伪造。','这条先留红印，回到原始凭据。'],AUDIT_DECEIVED:['交叉核验少做了一步，代价已经记上。','假账从来不靠多数人签字变成真账。'],EMPTY_TRAP:['零也在合法区间，我不该略过。','查扣失败与空箱的边界，这次核清了。'],SMUGGLE_CAUGHT:['怀疑额覆盖装载额，查扣成立。','判定边界没有问题，损失照单登记。'],TIP_EXPOSED:['这条区间不可能凭空出现在对面。','现在有公开回执，可以追查泄密人。']},
 'zhou-mingyuan':{AUDIT_CAUGHT:['假的盖再多章，也抵不上底稿这一行。','数字都撞在这儿了，还想往哪儿躲？'],AUDIT_DECEIVED:['我们挤在错边，倒让那边白收了一笔。','我看了人头，没看清那份底账。'],EMPTY_TRAP:['空箱也给我扣出一笔赔偿，真会算。','下回我先想想，你到底想运什么。'],SMUGGLE_CAUGHT:['这批扣下了，后面得省着运。','一箱的钱没了，别再跟我喊稳。'],TIP_EXPOSED:['同组的箱子，被你卖成了自己的退路。','我运的那笔，有人提前报给对面了。']},
 'gu-an':{AUDIT_CAUGHT:['同一条款不能同时相符又缺口，得重算。','两份证词的矛盾，已经足够缩小范围。'],AUDIT_DECEIVED:['多数错误的收益，都流向了少数人。','我把证词相关性，当成了独立证据。'],EMPTY_TRAP:['我的预期里少了空箱这一项。','零装载不等于零收益，我得修正估计。'],SMUGGLE_CAUGHT:['怀疑额刚好覆盖，没留下区间余量。','这次命中了，我的估计落在了另一边。'],TIP_EXPOSED:['区间交换发生后，放行概率就变了。','出卖者的收益和团队损失，已经分开记账。']},
};
export function m3EventLines(actorId:string,kind:string):readonly string[]|undefined {
 return ['AUDIT_CAUGHT','AUDIT_DECEIVED','EMPTY_TRAP','SMUGGLE_CAUGHT','TIP_EXPOSED'].includes(kind)?(LINES[actorId]??LINES.human)![kind as Kind]:undefined;
}
