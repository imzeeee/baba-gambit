import type {BeatCard, BeatContext} from './coldroomBeats';

// The caller supplies a seeded order of living seats. Prefer the right voice
// for a scene without rolling again when the player reopens a pending knock.
const brokers = ['zhou-mingyuan', 'nine-lotus', 'lu-xiao', 'su-wan', 'fresh-lemon'];
const proud = ['lin-mo', 'golden-durian', 'red-lobster', 'lu-xiao'];

export function nightKnock(id:string, c:BeatContext):BeatCard|undefined {
  const {s, me, innocents, npcs, top, returning} = c;
  const judas = s.judas?.judasEliminatedEarly ? undefined : c.judas;
  const fresh = innocents.filter(p => !c.alibis?.includes(p.id));
  const prior=s.lastNight?.known;
  const topic=id==='N1-A'?'swap':id==='N1-B'?'coarse':id.startsWith('N3-')||id==='N4-A'?'price':'elder';
  const recall = (aside:string) => returning&&(!prior||prior.includes(topic)) ? aside : '';
  switch (id) {
    case 'N1-A': {
      const guest = fresh.find(p => p.id === 'gu-an') ?? fresh[0];
      if (!guest) return;
      return {
        id, title:'颤壳借光', actors:[guest.id],
        body:`${guest.name}拿半片蛋壳挡着眼。「借点光，照照你胸口。九号签底下怎么还有一层胶？」`
          + recall('又拿旧签糊弄我。'),
        choices:[
          {label:'挪挪灯，听它慢慢说', reply:`「点名前两小时？我在卸货口过磅。」${guest.name}抖出一张磅单，进出都盖了钟点。`,
            effect:{alibis:[guest.id], relations:[{id:guest.id,trust:8,panic:-6}], hint:'照一照纸箱里的裂镜，胶边上粘着东西。'}},
          {label:'借它一枚匹斯压压惊', disabled:me.pieces.length < 1 ? '兜里空了' : undefined,
            reply:'它把那枚匹斯扣进蛋壳，捂着走了。纸箱里总算听不见哒哒声。',
            effect:{pcs:[{from:me.id,to:guest.id,amount:1}], relations:[{id:guest.id,trust:14,panic:-10}],flags:{loanTo:guest.id}}},
          {label:'捂住号码，关灯', reply:'门缝底下，半个壳来回转了两圈。'},
        ],
      };
    }
    case 'N1-B': {
      const wiped = s.mystery?.revisited.includes('egg_rule_poster');
      return {
        id, title:'门外拖步声', actors:[],
        body:'擦，擦。脚步拖到大厅就停了。门缝里挤进一角餐巾纸，沾着白花花的冷猪油。'
          + recall('我连它要糊住哪个字都记得。'),
        choices:[
          {label:'捏住干净那头，抽进来', reply:wiped ? '纸上又沾了半个「粗」。刚擦完就有人来补。' : '折成四折，还剩一面能擦。',
            effect:{flags:{posterGrease:true},hint:wiped ? '留着油印，问问谁来补过墙。' : '拿纸去大厅擦一擦《入库须知》。'}},
          {label:'屏住气听', reply:'又响了两下。这回像是用勺背把油抹平。',effect:{hint:'明天去货架找张干净餐巾纸。'}},
        ],
      };
    }
    case 'N2-A': {
      // The first night, day-two incident and napkin can collectively clear
      // everyone left alive. Don't charge twice for the same slip.
      const prospects = fresh.length ? fresh : innocents;
      const sellers = npcs.filter(p => prospects.some(w => w.id !== p.id));
      const vendor = sellers.find(p => brokers.includes(p.id)) ?? sellers[0];
      const witness = prospects.find(p => p.id !== vendor?.id);
      if (!witness) return;
      if (!fresh.length || !vendor) return {
        id,title:'半夜卖消息',actors:[witness.id],
        body:'门缝底下一把干皮，夹着风口老头的出勤条。「先对名字。重样的，算我请。」',
        choices:[
          {label:'摊开账本对笔迹',reply:`搬冰那栏签着${witness.name}。进库和出库，各盖一个戳。`,
            effect:{alibis:[witness.id],hint:'留着两枚，下次再跟老头做买卖。'}},
          {label:'把纸条塞回去',reply:'门外响起扫帚刮地的声音。'},
        ],
      };
      return {
        id, title:'半夜卖消息', actors:[vendor.id,witness.id],
        body:`${vendor.name}拿两枚瓶盖敲箱板。「昨晚我翻到张出勤条。九号箱出事那会儿，有个家伙在外头搬冰。两枚，给你看名字。」`,
        choices:[
          {label:'递出两枚匹斯', disabled:me.pieces.length < 2 ? '还凑不齐两枚' : undefined,
            reply:`搬冰，从两点干到开库。${witness.name}的签名，底下还有门房的手印。`,
            effect:{pcs:[{from:me.id,to:vendor.id,amount:2}],alibis:[witness.id],relations:[{id:vendor.id,trust:5}]}},
          {label:'让它拿去垫桌脚',reply:'两枚瓶盖一齐停了。「那我问问隔壁。」'},
        ],
      };
    }
    case 'N2-B': {
      if (!judas) return;
      return {
        id, title:'热心邻座的“好意”',actors:[judas.id],
        body:`${judas.name}替我掖紧箱角。「货架背后净是耗子屎。尤其风口，别往那儿钻。」`
          + recall('怕我撞见你师父？'),
        choices:[
          {label:'随口问一句「哪个风口？」',reply:`${judas.name}朝老芽薯那头瞟了一眼。笑还挂着，眼皮先跳了。`,
            effect:{flags:{waryOf:judas.id},relations:[{id:judas.id,panic:10,grudge:5}],hint:'再去货架背后听听。'}},
          {label:'点头，装作睡熟',reply:'「懂事。」箱角被它捋平了三遍。',effect:{relations:[{id:judas.id,trust:6}]}},
        ],
      };
    }
    case 'N3-A': {
      const guest = npcs.find(p => proud.includes(p.id));
      const rich = me.pieces.length >= (s.players.length===6 ? 6 : 10) || (top.id===me.id && me.pieces.length>0);
      if (!guest || !rich) return;
      return {
        id,title:'肥羊的访客',actors:[guest.id],
        body:`${guest.name}拎来一块新抹布。「九号，钱多了不起啊？……坐这边，我刚擦过。」`
          + recall('这么爱坐上席，匀个位置给你。'),
        choices:[
          {label:'送它两枚匹斯，捧它上座',disabled:me.pieces.length<2?'凑不齐两枚':undefined,
            reply:'它把匹斯往胸口一别，特地转了个面，让后厨看清楚。',
            effect:{pcs:[{from:me.id,to:guest.id,amount:2}],flags:{pedestalTarget:guest.id},relations:[{id:guest.id,trust:10}]}},
          {label:'收下它的见面礼',disabled:guest.pieces.length<1?'它兜里一枚也没有':undefined,
            reply:'它把一枚匹斯推过来，抹布却揣回了兜。',
            effect:{pcs:[{from:guest.id,to:me.id,amount:1}],relations:[{id:guest.id,grudge:6}],flags:{loanFrom:guest.id}}},
          {label:'把抹布塞回去',reply:'「谁稀罕！」它把刚擦干净的凳子踢歪了。'},
        ],
      };
    }
    case 'N3-B':
      return {
        id,title:'风口滚来的干土豆皮',actors:[],note:'翻三天的账，防着抄箱！',
        body:'一截干皮贴在我脑门上。掰开，里头卷着老芽薯的字条。'
          + recall('上回收了钱，这回倒肯贴邮票了。'),
        choices:[
          {label:'把字条夹进账本',reply:s.day<3?'先把头两天的数抄上。第三栏，明早填。':'拿指甲沿着那几行数划过去，纸都快划破了。',
            effect:{hint:'翻见闻录的匹斯账本。谁一挨着头名，兜里就漏钱？',flags:{checkLedger:true}}},
          {label:'先把箱底压实',reply:'碎纸往板缝一塞。等人掀过板子，我就能看出来。',effect:{flags:{guardedBox:true}}},
        ],
      };
    case 'N4-A':
      if (!innocents.some(p => p.id===top.id)) return;
      return {
        id,title:'傻笑着告别的第一名',actors:[top.id],
        body:`${top.name}在箱口傻乐。「数过三遍啦，我头名！先来道个别。等领了免烹签，给你捎张明信片。」`
          + recall('明信片的背面，我见过，印着桌号。'),
        choices:[
          {label:'拉它一把，约好一起沾泥',reply:'我把泥分了一半。它用两张价签包好，小心塞进兜里。',
            effect:{flags:{mudAlly:top.id},relations:[{id:top.id,trust:25}],hint:'说好了，等到交接那晚才往身上抹。'}},
          {label:'让它走，泥留给自己',reply:'它还在门外练习签名。横一笔，竖一笔。'},
        ],
      };
    case 'N4-B':
      if (!judas) return;
      return {
        id,title:'领班的最后通牒',actors:[judas.id],
        body:`${judas.name}把半卷新条码搁在箱沿。「风口那位藏在哪儿？交张条子，往后你跟我贴号。要不，明早头盘归你。」`
          + recall('这回连油勺都带来了。'),
        choices:[
          {label:'假意妥协，先拿条码',reply:'「明早给你回话。」我把纸卷反扣在箱盖上。',
            effect:{flags:{ultimatum:'feign'},relations:[{id:judas.id,trust:7}]}},
          {label:'做这笔交易，供出藏身处',reply:'我在纸背画了风口。它撕下一张空白签，叫我收好。',
            effect:{flags:{ultimatum:'deal'},relations:[{id:judas.id,trust:16}]}},
          {label:'当场撕破脸',reply:'整卷条码滚下台阶。它没追，盯着我把箱门关上。',
            effect:{flags:{ultimatum:'defy'},relations:[{id:judas.id,trust:-20,grudge:25,panic:8}]}},
        ],
      };
    case 'N4-C':
      if (judas || top.id!==me.id) return;
      return {
        id,title:'一卷空白签',actors:[],
        body:'等到灯都熄了，没人来。门外一卷空白签，被风吹开老长。第一张朝上，粘着两粒泥。'
          + recall('上回敲门的那位，今晚没来。'),
        choices:[
          {label:'撕一张，包住泥',reply:'把边角折了又折。兜里多出个小纸包。',effect:{flags:{guardedBox:true}}},
          {label:'把纸卷推回去',reply:'纸卷碰到墙脚。嗒。'},
        ],
      };
    default: return undefined;
  }
}
