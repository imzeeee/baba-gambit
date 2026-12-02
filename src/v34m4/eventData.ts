type FinalEvent='SNIPE_HIT'|'SNIPE_ESCAPE'|'TERRITORY_SEALED'|'LAW_EXILE';
const text:Record<FinalEvent,readonly string[]>={SNIPE_HIT:['这副牌够大，偏偏落在准星上。','点数对上了，底池不归我。'],SNIPE_ESCAPE:['大牌被打掉，剩下的牌照样收钱。','准星盯得太高，漏了手边这一副。'],TERRITORY_SEALED:['这一面墙落下，里面的格子就分清了。','退路封住了，只能按领地算账。'],LAW_EXILE:['刚才那一推，把我送回了外圈。','白格的后果，我在这一步记清了。']};
export function m4EventLines(actorId:string,kind:string):readonly string[]|undefined{return Object.hasOwn(text,kind)?text[kind as FinalEvent].map(line=>actorId==='chen-yu'?line.replace('记清了','记住了'):line):undefined;}
