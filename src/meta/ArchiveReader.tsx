import { useEffect, useRef, useState } from 'react';
import { BLACK_BOX_ARCHIVES } from '../data/archives';
import { useMetaStore } from '../store/useMetaStore';
import type { ArchiveId } from '../types/meta';
import { playSfx } from '../utils/sfx';

export default function ArchiveReader({ onClose, onResetAll }: { onClose: () => void; onResetAll?: () => void }) {
  const unlocked = useMetaStore((state) => state.unlockedArchives);
  const [active, setActive] = useState<ArchiveId | null>(unlocked[0] ?? null);
  const selected = unlocked.includes(active!) ? BLACK_BOX_ARCHIVES.find((archive) => archive.id === active) : null;
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      if (event.key !== 'Tab') return;
      const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)');
      if (!controls?.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
      if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.removeEventListener('keydown', keyboard); previous?.focus(); };
  }, [onClose]);
  return <div className="modal-backdrop meta-backdrop" onClick={onClose}>
    <section className="meta-modal archive-reader panel" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="archive-reader-title" onClick={(event) => event.stopPropagation()}>
      <header className="meta-header"><div><span className="section-label">BLACK BOX ARCHIVE / 离线存储</span><h2 id="archive-reader-title">黑箱档案库 <small>{unlocked.length} / 4</small></h2></div><button autoFocus className="text-button" onClick={onClose} aria-label="关闭黑箱档案库">关闭 ×</button></header>
      <p className="meta-copy">每次成功破译一份检修逻辑锁，恢复一份实验记录。已解锁档案会保存在此浏览器的本地存档中。</p>
      <nav className="archive-list" aria-label="实验日志目录">{BLACK_BOX_ARCHIVES.map((archive) => <button className={`archive-entry ${selected?.id === archive.id ? 'active' : ''}`} key={archive.id} disabled={!unlocked.includes(archive.id)} onClick={() => { setActive(archive.id); playSfx('card'); }}>
        <span>#{archive.id}</span><b>{unlocked.includes(archive.id) ? archive.title : '加密记录'}</b><small>{unlocked.includes(archive.id) ? '可阅读' : '未恢复'}</small>
      </button>)}</nav>
      {selected ? <article className="archive-document"><span className="section-label">EXPERIMENT LOG / {selected.id}</span><h3>{selected.title}</h3><p>{selected.content}</p><footer>本文件保留至下一次循环。最终协议仍然封存。</footer></article>
        : <div className="archive-empty"><h3>没有可以读取的档案。</h3><p>翻转匹斯，拼合电路，在夜间检修终端中寻找第一份记录。</p></div>}
      {onResetAll && <footer className="archive-storage-settings"><p>本机存档管理</p><button className="text-button danger-text" onClick={onResetAll}>彻底重置全部存档</button><small>需要二次确认，取消不会改变存档。</small></footer>}
    </section>
  </div>;
}
