import { useEffect, useRef, useState } from 'react';

/** Two explicit confirmations, scoped to this app's save; opening/cancelling never deletes. */
export default function EraseSaveDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const [reviewed, setReviewed] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const dialogRef = useRef<HTMLElement>(null);
  const submitted = useRef(false);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLElement>('button')?.focus();
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); }
      if (event.key !== 'Tab') return;
      const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keys);
    return () => { document.removeEventListener('keydown', keys); document.body.style.overflow = previousOverflow; previous?.focus(); };
  }, [onCancel]);
  useEffect(() => { if (reviewed) dialogRef.current?.querySelector('input')?.focus(); }, [reviewed]);
  return <div className="modal-backdrop erase-backdrop" onClick={onCancel}>
    <section className="rule-dialog panel erase-save-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="erase-save-title" onClick={(event) => event.stopPropagation()}>
      <span className="section-label">LOCAL STORAGE / 永久清除</span>
      <h2 id="erase-save-title">{reviewed ? '第二次确认：从零开始' : '彻底重置全部存档？'}</h2>
      <p className="muted">此操作会清除本游戏的全部档案、收集进度、徽章、行为统计、音效偏好和当前对局，重新建立空白存档。清除后无法恢复。</p>
      {!reviewed ? <div className="erase-actions"><button className="button" onClick={onCancel}>取消，保留存档</button><button className="button danger-button" onClick={() => setReviewed(true)}>继续，进行第二次确认</button></div>
        : <form onSubmit={(event) => { event.preventDefault(); if (confirmation !== '重置' || submitted.current) return; submitted.current = true; onConfirm(); }}>
          <label className="erase-confirmation">输入“重置”以确认<input aria-label="输入重置以确认" value={confirmation} autoComplete="off" onChange={(event) => setConfirmation(event.target.value)} /></label>
          <div className="erase-actions"><button type="button" className="button" onClick={onCancel}>取消，保留存档</button><button type="submit" className="button danger-button" disabled={confirmation !== '重置'}>确认清除全部存档</button></div>
        </form>}
    </section>
  </div>;
}
