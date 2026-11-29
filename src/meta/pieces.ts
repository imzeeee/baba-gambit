import type { PieceItem } from '../types/game';
import type { PuzzleGlyphId, PuzzleSlot } from '../types/meta';

export const GLYPH_ORDER: readonly PuzzleGlyphId[] = ['A', 'B', 'C', 'D'];
export const GLYPH_TARGET_ROTATIONS: Readonly<Record<PuzzleGlyphId, PieceItem['rotation']>> = {
  A: 0, B: 90, C: 180, D: 270,
};

export function isPuzzleGlyph(value: unknown): value is PuzzleGlyphId {
  return typeof value === 'string' && GLYPH_ORDER.includes(value as PuzzleGlyphId);
}

export function isPieceRotation(value: unknown): value is PieceItem['rotation'] {
  return value === 0 || value === 90 || value === 180 || value === 270;
}

export function emptyPuzzleSlots(): PuzzleSlot[] {
  return Array.from({ length: 4 }, () => ({ pieceId: null, glyphId: null, rotation: 0 }));
}

/** Stable save-specific identity, with no time or random input during code verification. */
export function generateOverrideCode(saveId: string): string {
  if (!saveId.trim()) throw new Error('存档标识不能为空。');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let hash = 2166136261;
  for (const symbol of `black-box-terminal-v1:${saveId}`) hash = Math.imul(hash ^ symbol.charCodeAt(0), 16777619);
  let state = hash >>> 0;
  let code = '';
  for (let index = 0; index < 4; index++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    code += alphabet[(state >>> 0) % alphabet.length];
  }
  return code;
}

export function isCircuitClosed(slots: readonly PuzzleSlot[]): boolean {
  return slots.length === 4
    && new Set(slots.map((slot) => slot.pieceId)).size === 4
    && slots.every((slot, index) => Boolean(slot.pieceId)
      && slot.glyphId === GLYPH_ORDER[index]
      && slot.rotation === GLYPH_TARGET_ROTATIONS[slot.glyphId]);
}

function validSlotIndex(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index > 3) throw new Error('拼图槽位无效。');
}

/** Repositioning removes an existing copy first; one imprint cannot occupy two slots. */
export function placePuzzlePiece(slots: readonly PuzzleSlot[], piece: PieceItem, index: number): PuzzleSlot[] {
  validSlotIndex(index);
  if (slots.length !== 4 || !isPuzzleGlyph(piece.glyphId) || !piece.isFlipped) throw new Error('请先翻转一枚特殊匹斯，辨认背面暗纹。');
  return slots.map((slot, slotIndex) => slotIndex === index
    ? { pieceId: piece.id, glyphId: piece.glyphId as PuzzleGlyphId, rotation: piece.rotation }
    : slot.pieceId === piece.id || slot.glyphId === piece.glyphId
      ? { pieceId: null, glyphId: null, rotation: 0 }
      : { ...slot });
}

export function rotatePuzzleSlot(slots: readonly PuzzleSlot[], index: number): PuzzleSlot[] {
  validSlotIndex(index);
  if (slots.length !== 4 || !slots[index]?.pieceId || !slots[index]?.glyphId) throw new Error('请先放入残片。');
  return slots.map((slot, slotIndex) => slotIndex === index
    ? { ...slot, rotation: ((slot.rotation + 90) % 360) as PieceItem['rotation'] } : { ...slot });
}

export function removePuzzleSlot(slots: readonly PuzzleSlot[], index: number): PuzzleSlot[] {
  validSlotIndex(index);
  if (slots.length !== 4) throw new Error('拼图盘需要四个槽位。');
  return slots.map((slot, slotIndex) => slotIndex === index
    ? { pieceId: null, glyphId: null, rotation: 0 } : { ...slot });
}
