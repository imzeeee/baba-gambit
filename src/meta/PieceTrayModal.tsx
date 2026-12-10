import { useEffect, useRef, useState } from 'react';
import type { PieceItem } from '../types/game';
import type { PuzzleGlyphId } from '../types/meta';
import { useMetaStore } from '../store/useMetaStore';
import { playSfx } from '../utils/sfx';
import { GLYPH_ORDER, isCircuitClosed, isPuzzleGlyph } from './pieces';

export interface PieceTrayModalProps {
  pieces: PieceItem[];
  onClose: () => void;
  onPieceChange?: (piece: PieceItem) => void;
}

/** The lines join neighboring quadrants at the target orientations to form one closed loop. */
export function CircuitGlyph({ glyph, rotation = 0 }: { glyph: PuzzleGlyphId; rotation?: number }) {
  const path = glyph === 'A' || glyph === 'B' ? 'M32 16H16V32' : glyph === 'C' ? 'M0 16H16V32' : 'M16 0V16H32';
  return <svg viewBox="0 0 32 32" aria-hidden="true" shapeRendering="crispEdges" className="piece-circuit" style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }}>
    <rect width="32" height="32" fill="var(--paper-recess)" />
    <g transform={`rotate(${rotation} 16 16)`}>
      <path d={path} stroke="var(--riso-blue)" strokeWidth="2" fill="none" />
      <path d="M12 12H20V20H12Z" fill="var(--riso-blue)" opacity=".7" />
      <rect x="15" y="15" width="2" height="2" fill="var(--ink)" />
      <path d="M4 5H8M24 27H28" stroke="var(--ink-muted)" strokeWidth="1" />
    </g>
    <text x="3" y="29" fontSize="5" fill="var(--ink-muted)" fontFamily="monospace">{glyph}</text>
  </svg>;
}

function CoinFace({ piece, flipped, label, selected, onClick }: {
  piece: PieceItem; flipped: boolean; label: string; selected?: boolean; onClick: () => void;
}) {
  const special = isPuzzleGlyph(piece.glyphId);
  return <button type="button" className={`piece-button ${selected ? 'selected' : ''}`} onClick={onClick} aria-label={label} aria-pressed={selected}
    style={{ perspective: 500 }}>
    <span className={`piece-3d ${flipped ? 'flipped' : ''}`} style={{ display: 'block', position: 'relative', width: 76, height: 76, margin: 'auto', transformStyle: 'preserve-3d', transition: 'transform .5s', transform: flipped ? 'rotateY(180deg)' : undefined }}>
      <span className="piece-side piece-front" style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', border: '2px solid var(--ink)', background: 'var(--riso-yellow)', color: 'var(--ink)', display: 'grid', placeItems: 'center', fontSize: 36 }}>
        ◇{special && <i className="piece-notch" aria-hidden="true" style={{ position: 'absolute', top: -2, right: 12, width: 2, height: 2, background: 'var(--paper-card)' }} />}
      </span>
      <span className="piece-side piece-back" style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)', border: '2px solid var(--ink)', background: 'var(--paper-recess)', display: 'grid', placeItems: 'center' }}>
        {special ? <CircuitGlyph glyph={piece.glyphId as PuzzleGlyphId} /> : <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>标准模具</span>}
      </span>
    </span>
    <span className="piece-caption">{flipped ? special ? `暗纹 ${piece.glyphId}` : '普通匹斯' : '点击翻转'}</span>
  </button>;
}

export default function PieceTrayModal({ pieces, onClose, onPieceChange }: PieceTrayModalProps) {
  const { imprints, puzzleSlots, puzzleSolved, overrideCode, observePieces, flipImprint, placeImprint, rotateSlot, removeSlot } = useMetaStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [faces, setFaces] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');
  const dialogRef = useRef<HTMLElement>(null);
  const hadSolved = useRef(puzzleSolved);
  const closed = isCircuitClosed(puzzleSlots);
  useEffect(() => { observePieces(pieces); }, [pieces, observePieces]);
  useEffect(() => {
    if (puzzleSolved && !hadSolved.current) { playSfx('latch'); setNotice('机械卡扣闭合。检修覆写码已从电路中恢复。'); }
    hadSolved.current = puzzleSolved;
  }, [puzzleSolved]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      if (event.key !== 'Tab') return;
      const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]');
      if (!controls?.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
      if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
    };
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('keydown', close); previous?.focus(); };
  }, [onClose]);

  function interactPiece(piece: PieceItem, imprint: boolean) {
    const shown = faces[piece.id] ?? piece.isFlipped;
    setFaces((current) => ({ ...current, [piece.id]: !shown }));
    if (imprint) {
      flipImprint(piece.id);
      setSelectedId(piece.id);
    } else {
      onPieceChange?.({ ...piece, isFlipped: true });
      observePieces([{ ...piece, isFlipped: true }]);
      if (isPuzzleGlyph(piece.glyphId)) setSelectedId(`imprint-${piece.glyphId}`);
    }
    setNotice(''); playSfx('chip');
  }

  function operateSlot(index: number) {
    try {
      if (selectedId) { placeImprint(selectedId, index); setSelectedId(null); }
      else rotateSlot(index);
      setNotice(''); playSfx('click');
    } catch (error) { setNotice(error instanceof Error ? error.message : '电路连接失败。'); playSfx('error'); }
  }

  return <div className="modal-backdrop meta-backdrop" onClick={onClose}>
    <section className="meta-modal piece-tray panel" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="piece-tray-title" onClick={(event) => event.stopPropagation()}>
      <header className="meta-header"><div><span className="section-label">MATERIAL INSPECTION / 道具检修</span><h2 id="piece-tray-title">匹斯鉴赏盘</h2></div><button className="text-button" onClick={onClose} autoFocus aria-label="关闭匹斯鉴赏盘">关闭 ×</button></header>
      <p className="meta-copy">金属边缘有些细小缺口。翻过来，看看主办方遗漏了什么。</p>
      <h3>本局实体匹斯 <span className="gold">{pieces.length} 枚</span></h3>
      {pieces.length ? <div className="piece-inventory">{pieces.map((piece, index) => <CoinFace key={piece.id} piece={piece} flipped={faces[piece.id] ?? piece.isFlipped}
        label={`翻转实体匹斯 ${index + 1}`} onClick={() => interactPiece(piece, false)} />)}</div> : <p className="meta-copy">本局尚无匹斯。已记录的暗纹拓印仍可在下方使用。</p>}

      <h3>跨周目暗纹拓印 <span>{imprints.length} / 4</span></h3>
      <p className="meta-copy">拓印不计入货币，不增加匹斯数量。原币花掉或赛季结束后，已记录的电路仍留在本存档。</p>
      {imprints.length ? <div className="piece-imprints">{imprints.map((piece, index) => <CoinFace key={piece.id} piece={piece} flipped={faces[piece.id] ?? piece.isFlipped}
        label={piece.isFlipped ? `翻转并选择残片 ${piece.glyphId}` : `翻转暗纹拓印 ${index + 1}`}
        selected={selectedId === piece.id} onClick={() => interactPiece(piece, true)} />)}</div> : <p className="meta-copy">赢得淘汰赛、守约获胜、低资源翻盘或交易战利品，会留下不同的残片。</p>}
      <p className="meta-instruction">{selectedId ? `已选残片 ${imprints.find((piece) => piece.id === selectedId)?.glyphId ?? ''}：点击一个槽位放入。` : '先翻转并选择残片，再点击槽位放入；未选择残片时，点击已占用槽位顺时针旋转 90°。'}</p>

      <div className={`circuit-tray ${closed ? 'circuit-closed' : ''}`} role="group" aria-label="2×2 暗纹拼图槽">
        {puzzleSlots.map((slot, index) => <div key={index} className="circuit-slot-wrap">
          <button className="circuit-slot" onClick={() => operateSlot(index)} aria-label={`拼图槽 ${index + 1}${slot.glyphId ? `，残片 ${slot.glyphId}，${slot.rotation} 度` : '，空槽'}`}>
            {slot.glyphId ? <CircuitGlyph glyph={slot.glyphId} rotation={slot.rotation} /> : <span>{['左上', '右上', '左下', '右下'][index]}<small>{index + 1}</small></span>}
          </button>
          <div className="slot-tools"><small>{slot.pieceId ? `${slot.rotation}°` : '待连接'}</small><button className="text-button" disabled={!slot.pieceId} aria-label={`移除槽 ${index + 1} 残片`} onClick={() => { removeSlot(index); playSfx('click'); }}>移除</button></div>
        </div>)}
      </div>
      {notice && <p className="meta-notice" role="status">{notice}</p>}
      <div className={`override-code ${puzzleSolved ? 'unlocked' : ''}`} aria-live="polite">
        <span>{puzzleSolved ? closed ? '电路闭合 / 当前存档覆写码' : '已记录的存档覆写码' : '等待四段电路闭合'}</span>
        <strong>{puzzleSolved ? overrideCode : '▰ ▰ ▰ ▰'}</strong>
        {puzzleSolved && <p>请在夜间 CRT 检修终端输入这 4 位字符。</p>}
      </div>
      <p className="meta-copy">每枚残片只有两处接点。让四个象限的线路接成一圈。已辨认残片：{GLYPH_ORDER.filter((glyph) => imprints.some((piece) => piece.glyphId === glyph && piece.isFlipped)).join(' / ') || '无'}。</p>
    </section>
  </div>;
}
