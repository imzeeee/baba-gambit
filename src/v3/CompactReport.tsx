export default function CompactReport({lines,title='精简战报'}:{lines:readonly string[];title?:string}){
  if(!lines.length)return null;
  return <MatchRegion target="records"><details className="v3-report"><summary>{title} · {lines.length}条（展开查看）</summary>{lines.map((line,i)=><p key={i}>{line}</p>)}</details></MatchRegion>;
}
import {MatchRegion} from '../v31/BattleDock';
