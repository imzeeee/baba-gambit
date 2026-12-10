import {auctionClueMatches, describeAuctionClue, type buildAuctionPublicView} from './engine';

/** Receives a public projection, never the engine's lot schedule. */
export default function AuctionValuation({data}: {data: ReturnType<typeof buildAuctionPublicView>}) {
  const revealed = data.currentValue !== null;
  const settled = data.history.find(record => record.round === data.round);
  const winningBid = settled?.winnerId ? settled.bids[settled.winnerId] : null;
  const profit = winningBid === null || data.currentValue === null ? null : data.currentValue - winningBid;
  return <section className={`auction-valuation ${revealed ? 'revealed' : ''}`} aria-label="拍品私有估值线索">
    <div className="auction-lot-seal"><small>LOT {String(data.round).padStart(2, '0')}</small><svg viewBox="0 0 96 70" aria-hidden="true"><path d="M25 8h46l17 19-40 37L8 27Z" fill="currentColor" fillOpacity=".12" stroke="currentColor"/><path d="m25 8 12 19L48 64 60 27 71 8M8 27h80" fill="none" stroke="currentColor"/><text x="48" y="42" textAnchor="middle" fill="currentColor" fontSize="25">{revealed ? data.currentValue : '?'}</text></svg><b>{revealed ? `真值 ${data.currentValue}` : '真值封存'}</b></div>
    <div className="auction-local-clue"><small>仅你可见 · 一条真实线索</small><h3>{describeAuctionClue(data.ownClue)}</h3><svg viewBox="0 0 360 55" role="img" aria-label={`真值范围 10 至 50，${describeAuctionClue(data.ownClue)}${revealed ? `，揭晓真值 ${data.currentValue}` : ''}`}>
      <line x1="15" x2="345" y1="18" y2="18" stroke="currentColor" opacity=".2"/>
      {Array.from({length: 41}, (_, i) => i + 10).map(value => <circle key={value} cx={15 + (value - 10) * 8.25} cy="18" r={auctionClueMatches(data.ownClue, value) ? 3 : 1.5} fill="currentColor" opacity={auctionClueMatches(data.ownClue, value) ? 1 : .18}/>)}
      {[10,20,30,40,50].map(value => <text key={value} x={15 + (value - 10) * 8.25} y="48" textAnchor="middle" fill="currentColor" fontSize="11">{value}</text>)}
      {revealed && <path d={`M${15 + (data.currentValue! - 10) * 8.25} 3v28`} stroke="var(--ink)" strokeWidth="2"/>}
    </svg>{revealed && <p className="auction-profit" role="status">{winningBid === null ? '本轮流拍 · 全员照付暗标' : `中标价 ${winningBid} · ${profit! >= 0 ? '赚' : '超付'} ${Math.abs(profit!)}（真值 − 中标价）`}</p>}<p>{revealed ? '真值计分；赚亏仅供复盘。' : '亮点表示线索允许的真值；每位对手只知道自己的线索。'}</p></div>
  </section>;
}
