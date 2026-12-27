import type {Player} from '../types/game';
import type {BeatCard, BeatContext, BeatEffect} from './coldroomBeats';
import {traceFor} from './judasRoster';

const premium = ['lin-mo','lu-xiao','red-lobster','golden-durian','blue-cheese'];
const count = (p:Player) => p.pieces.length;
const richest = (a:Player,b:Player) => count(b)-count(a);
const names = (people:Player[]) => people.map(p=>p.name).join('、');
const ids = (people:Player[]) => people.filter(p=>!p.isHuman).map(p=>p.id);

type Choice = BeatCard['choices'][number];
const take = (label:string, reply:string, effect?:BeatEffect, disabled?:string):Choice =>
  ({label, reply, effect, ...(disabled && {disabled})});

/** The supplied order is the seed's tie-break. A missing prop or visitor rejects
 * this draw before it can be shown or counted against the morning quota. */
export function eventCard(id:string,c:BeatContext):BeatCard|undefined {
  const {s,me,npcs,innocents,judas,top}=c;
  const prior=s.lastNight?.known;
  const returning=c.returning&&(!prior||prior.includes(id==='E16'?'coarse':id==='E17'||id==='E18'?'swap':'elder'));
  const card = (title:string,body:string,actors:Player[],choices:Choice[],note?:string):BeatCard =>
    ({id,title,body,actors:ids(actors),choices,...(note && {note})});
  const unknown = (p:Player) => !c.alibis?.includes(p.id);
  const witnesses = [...innocents].sort((a,b)=>Number(unknown(b))-Number(unknown(a)));
  const [first,second] = witnesses;

  switch(id) {
    case 'E01': {
      if(!first)return;
      const lost = count(me) ? me : npcs.find(p=>count(p)>0);
      const loss = lost ? (lost.isHuman?'我':lost.name)+'的一枚匹斯卡进了地漏。' : '空钱盒咣当摔进水槽。';
      return card('跳闸十五秒','啪。黑了十五秒。'+loss+'柜底滑出一本沾水的过磅簿。',
        lost && lost!==first ? [first,lost]:[first],[
          take('摊开湿簿子', '开赛前那两小时，'+first.name+'一直在磅房替人按秤。每一筐都有它的手印。',{
            pcs:lost?[{from:lost.id,amount:1}]:[],alibis:[first.id],hint:'磅房的印泥和老红秤上的一样。'
          })
        ]);
    }
    case 'E02': {
      const early=s.mystery?.sprout==='early';
      const charge=early&&count(me)>0;
      return card('帮厨突击复称','秤砣停在二百五十克。帮厨拿指甲敲敲盘底。'+
        (early?'「这颗冒绿了！谁把湿筐送进来的？」':'「差一克也不收。再垫块铁皮。」'),early?npcs:[],[
          take('从秤上下来',early?(charge?'一枚匹斯算洗筐钱。':'没钱洗筐。')+'旁边几筐往后挪了挪。':'磅单上，二百五十克那格印着个小盘子。',{
            pcs:charge?[{from:me.id,amount:1}]:[],
            relations:early?npcs.map(p=>({id:p.id,trust:-8})):[],
            hint:'回纸箱角撬开老秤盘，看看底下垫了什么。'
          })
        ]);
    }
    case 'E03':
      if(s.mystery?.keys.includes('KEY_SOL12'))return;
      return card('除霜水管漏水','一股水钻进纸箱底。风口打了个喷嚏。「给我留一口，算你便宜一枚。」',[],[
        take('拿碟子接水','纸板边泡软了，指头一勾就起。',{
          flags:{leakingPipe:true},hint:'去纸箱角掀板。风口那份口信少收一枚。'
        })
      ]);
    case 'E04': {
      const hot=npcs.find(p=>p.personality.vengeance>=.85 || p.personality.risk>=.8);
      if(!hot)return;
      return card('门缝飘进炸薯条香','一阵热盐味。'+hot.name+'把凳子拖到桌头。「谁再说一声香，我就跟谁押到底。」',[hot],[
        take('推过去一杯水','水没喝，杯子扣在了筹码上。',{relations:[{id:hot.id,aggression:.35,trust:4}]}),
        take('再撒把盐','「行，第一手就找你。」',{relations:[{id:hot.id,aggression:.45,grudge:12}]})
      ]);
    }
    case 'E05':
      return card('卷帘门早响三声','哐、哐、哐。东头卷帘底下滚进半张公交票。雨点砸在外头的窨井盖上。',[],[
        take('翻过车票','票背粘着半截封条，写着 D08 退筐口。',{hint:'贴着后厨磨砂门听，东边那道门通街。'})
      ]);

    case 'E06': {
      // The coins are public. A refusal is an observable gesture, not a role label.
      const refused=judas&&[me,...npcs].filter(p=>count(p)>count(judas)).length<2 ? judas
        : npcs.find(p=>p.personality.risk<.2 && p===top);
      const takers=npcs.filter(p=>p!==refused);
      if(!takers.length)return;
      const pick=(amount:number)=>Array.from({length:amount},(_,i)=>({to:takers[i%takers.length].id,amount:1}));
      const scoop=names(takers.slice(0,3));
      return card('滚进大厅的三枚无主匹斯','桌布一抖，三枚匹斯滚出来。'+
        (refused?refused.name+'把快到脚边的一枚踢开了。':'旁边几只手已经伸下桌。'),npcs,[
          take('踩住一枚','我捡一枚，'+names(takers.slice(0,2))+'捡走余下两枚。',{pcs:[{to:me.id,amount:1},...pick(2)]}),
          take('抬脚让开',scoop+'收走了三枚。',{pcs:pick(3)})
        ]);
    }
    case 'E07':
      if(!judas||!count(judas)||npcs.length<2)return;
      return card('估价榜红笔圈名','榜上头一行，'+top.name+'的名字外多了个红圈。帮厨又在第二行试了试笔。',[top],[
        take('抄下今早的数','熄灯后再数一遍。有人连钱袋的结都解开了。',{
          flags:{redCircle:judas.id},hint:'留心今夜谁往别筐里塞匹斯。'
        })
      ]);
    case 'E08': {
      if(!judas||!first)return;
      const donor=[...npcs].sort(richest)[0];
      if(!count(donor))return;
      const receiver=donor===judas ? first : judas;
      return card('桌底强制换筹','帮厨从'+donor.name+'的钱袋摸出一枚，塞进'+receiver.name+'的筐。「垫个脚，别叫桌子晃。」',
        [donor,receiver],[
          take('记下换筹',judas.name+'连数三遍。「'+(receiver===judas?'多':'少')+'这一枚，我排第几？」',{
            pcs:[{from:donor.id,to:receiver.id,amount:1}],
            relations:[{id:judas.id,panic:28},{id:donor.id,target:receiver.id,grudge:8}]
          })
        ]);
    }
    case 'E09': {
      const rivals=npcs.filter(p=>p!==top);
      if(!rivals.length)return;
      return card('餐巾纸匿名悬赏','一张餐巾纸从桌底传到我这儿。背面粘着'+top.name+'的秤码。',npcs,[
        take('压在杯底','开席前，椅子都朝头名那边偏了。',{
          flags:{bounty:top.id},relations:rivals.map(p=>({id:p.id,target:top.id,trust:-12,grudge:25}))
        })
      ],'谁挤下头名，赏一筐好菜。');
    }
    case 'E10': {
      const low=[me,...npcs].sort(richest).slice(-2).filter(p=>p!==top);
      return card('尾货保鲜补贴','保鲜柜里夹着一卷零钱。库管把最底下的号往前拨了拨。',low,[
        take('核对补贴',names(low)+'，每位补一枚匹斯。',{pcs:low.map(p=>({to:p.id,amount:1}))})
      ]);
    }

    case 'E11': {
      if(!first||!second)return;
      return card('撕成两半的密约','两片纸在茶缸底下合上了。'+first.name+'和'+second.name+'，一人按了半个印。',[first,second],[
        take('当众摊开','背面还有开赛前的守夜时辰。两边的印都没断过。',{
          alibis:[first.id,second.id],relations:[first,second].map(p=>({id:p.id,trust:-8,grudge:10}))
        }),
        take('讨一枚封口费',first.name+'把一枚匹斯往我脚下一扔。纸还是没拿回去。',{
          pcs:[{from:first.id,to:me.id,amount:1}],relations:[{id:first.id,grudge:20,trust:-12}]
        },count(first)?undefined:'钱袋空了'),
        take('把纸还回去',second.name+'拿来了后门签条。开赛前那两个钟头，'+first.name+'没离开过岗。',{
          alibis:[first.id],relations:[first,second].map(p=>({id:p.id,trust:9}))
        })
      ],'你盯后门，我守筐。');
    }
    case 'E12':
      if(!first||!second)return;
      return card('凌晨两点插销响',first.name+'怨'+second.name+'半夜踢门。两张寄存单倒是都写着同一只笼号。',[first,second],[
        take('把两张单子对起来','从点名前两小时起就锁在一起了。封条还是今早才割开的。',{
          alibis:[first.id,second.id],hint:'小黑屋墙根有一截断插销。'
        })
      ]);
    case 'E13': {
      const club=npcs.filter(p=>premium.includes(p.id)).slice(0,2);
      if(club.length<2)return;
      const outside=[me,...npcs.filter(p=>!premium.includes(p.id)).slice(0,1)];
      return card('精品菜闭门小会',names(club)+'把货架一挡。「有金边价签的往里坐。」',[...club,...outside],[
        take('隔着木箱听','里头传来碰杯声。外头有人把金边价签踩了个脚印。',{
          relations:[
            ...club.flatMap(p=>outside.map(t=>({id:p.id,target:t.id,trust:-9}))),
            ...outside.filter(p=>!p.isHuman).flatMap(p=>club.map(t=>({id:p.id,target:t.id,grudge:14})))
          ]
        })
      ]);
    }
    case 'E14':
      if(!judas||!s.mystery||s.mystery.seen.length<6)return;
      return card('针对 09 号的黑谣','「九号挨个翻筐，想给你们补刀。」说这话的，连我摸过几处都数清了。',npcs,[
        take('把鞋底的泥刮下来','传话那张纸背面印着领班用的点货格。',{
          relations:npcs.map(p=>({id:p.id,trust:-7,grudge:6})),hint:'去看镜框缝，传话人也蹭过那儿。'
        })
      ]);
    case 'E15':
      if(!first||!second)return;
      return card('盟约当场翻车','「讲好轮流守夜，你倒睡得香！」'+first.name+'把一床小被子从'+second.name+'筐里拽了出来。',[first,second],[
        take('翻翻守夜簿','两颗菜吵了一宿，倒把点名前一起守冰柜的旧账都抖干净了。',{
          alibis:[first.id,second.id],
          relations:[{id:first.id,target:second.id,trust:-19,grudge:14},{id:second.id,target:first.id,trust:-13,grudge:9}]
        })
      ]);

    case 'E16':
      if(!judas)return;
      return card('海报边的新油手印',returning?'这手印。又是拿勺背抹的。':'油手印旁边压着半个编号。点名册上，一共就'+(s.players.length===6?'六':'八')+'个号。',[],[
        take('拿纸拓下来','库管的手套没这么小。给海报补油的，也在这桌吃饭。',{hint:'翻回《入库须知》，对一对那层白油。'})
      ]);
    case 'E17':
      return card('风口吹出的空白条码纸',returning?'又是一张。旧胶还没干，下一张就备好了。':'一张没印号的签，粘住了我的脚。胸口的 09 号底下，怎么还有一层胶？',[],[
        take('比一比纸边','撕口正好接上。有人揭过我的号，又按了回去。',{hint:'去纸箱角，照照裂镜里的旧胶。'})
      ]);
    case 'E18':
      return card('垃圾道口的新鲜压痕',returning?'我把胸口的号往槽里一比。上回差的那半截，在这儿。':'铁槽里卡着半枚 09，下面还压了点黄皮。收货戳比我进门早两个小时。',[],[
        take('摸一摸槽底','一颗土豆宽的泥印，到闸刀底下断了。',{hint:'沿着泥印往回找，箱底还有块纸板。'})
      ]);
    case 'E19':
      return card('磨砂门后的碎念',returning?'「给领班续签。」又听到这句了。':'玻璃后头在清点围裙。「免烹的发几件？」「就领班一件，年年留着。」',[],[
        take('贴门听完','一只勺子敲了两下。「余下的，照菜单走。」',{hint:'门缝里还夹着一角蓝纸。'})
      ]);
    case 'E20': {
      if(!s.judas?.judasId)return;
      const trace=traceFor(s.judas.judasId);
      const candidates=witnesses.filter(unknown);
      const witness=candidates.find(p=>traceFor(p.id)===trace)
        ?? candidates.find(p=>['xia-zhi','zhou-mingyuan','solo-garlic'].includes(p.id));
      if(!witness||count(me)<2)return;
      return card('老芽薯的半价急话',returning?'老芽薯又把掌心摊开了。这回只竖两根指头。':'风口有人咳了一声。「有个号你白盯了。两枚，卖你一张旧工单。」',[witness],[
        take('塞进去两枚','开赛前，'+witness.name+'一直在外头卸冰。出入戳都在。',{
          pcs:[{from:me.id,amount:2}],alibis:[witness.id]
        }),
        take('捂住钱袋','风口里响了一声长长的哈欠。')
      ]);
    }
  }
}

