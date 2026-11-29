import { useEffect, useRef, useState } from 'react';
import PixelAvatar from '../components/pixel/PixelAvatar';
import { playSfx } from '../utils/sfx';
import type { StoryEvent } from './story';
import './dossiers.css';

export interface StoryOverlayProps { event: StoryEvent; onComplete: (eventId: string) => void }

/** Dialogue advances no game time and never submits a match decision. */
export default function StoryOverlay({event, onComplete}: StoryOverlayProps) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLElement>(null), advanceButton = useRef<HTMLButtonElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  useEffect(() => {
    setIndex(0);
    const previous = document.activeElement as HTMLElement | null;
    advanceButton.current?.focus();
    const keyboard = (key: KeyboardEvent) => {
      if (key.key === 'Escape') { key.preventDefault(); key.stopPropagation(); onCompleteRef.current(event.id); }
      if (key.key === 'ArrowRight') { key.preventDefault(); advanceButton.current?.click(); }
      if (key.key !== 'Tab') return;
      const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      if (!buttons?.length) return;
      if (key.shiftKey && document.activeElement === buttons[0]) { key.preventDefault(); buttons[buttons.length - 1].focus(); }
      if (!key.shiftKey && document.activeElement === buttons[buttons.length - 1]) { key.preventDefault(); buttons[0].focus(); }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.removeEventListener('keydown', keyboard); previous?.focus(); };
  }, [event.id]);
  const active = event.lines[Math.min(index, event.lines.length - 1)];
  if (!active) return null;
  const last = index >= event.lines.length - 1;
  return <div className="modal-backdrop m2-story-backdrop">
    <section ref={dialog} className="panel m2-story-dialog" role="dialog" aria-modal="true" aria-labelledby="m2-story-title">
      <header><div><span className="section-label">DEBT REGISTER / 行为观测片段</span><h2 id="m2-story-title">{event.title}</h2></div><span className="m2-story-counter">{Math.min(index + 1, event.lines.length)} / {event.lines.length}</span></header>
      <div className="m2-story-scene"><div className="m2-story-portrait"><PixelAvatar key={`${event.id}-${index}`} seed={active.avatarSeed} emotion={active.emotion} name={active.speakerName} accent={active.accent} speaking /></div><div className="m2-story-line" aria-live="polite"><b>{active.speakerName}</b><p>{active.text}</p></div></div>
      <footer><button className="text-button" onClick={() => onComplete(event.id)}>跳过这段对话</button><div><button className="text-button" disabled={last} onClick={() => { setIndex(event.lines.length - 1); playSfx('click'); }}>快进至末句</button><button ref={advanceButton} className="button button-primary" onClick={() => { playSfx('click'); if (last) onComplete(event.id); else setIndex((value) => Math.min(event.lines.length - 1, value + 1)); }}>{last ? '继续赛季 →' : '下一句 →'}</button></div></footer>
    </section>
  </div>;
}
