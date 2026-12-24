import {useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {usePreferencesStore} from '../store/usePreferencesStore';
import type {SeasonState} from '../types/season';
import {ColdStorageMap} from './ColdStorageMap';
import {storyZone} from './location';
import {ZONE_NAMES, zoneCode, type ZoneId} from './mapData';
if(typeof document!=='undefined')void import('./location.css');

interface Props {
  season: SeasonState;
  inStory?: boolean;
}

/** Show only the foreground story's zone when a frame overlays the classic lobby. */
export function SeasonLocation({season, inStory = false}:Props) {
  const [open, setOpen] = useState(false);
  if (!season.coldroom || season.config?.playMode === 'pure' || season.backgroundPending ||
    Boolean(season.storyState?.queue.length) !== inStory) return null;
  const zone = storyZone(season);
  return <div className="b1-location" data-b1-location data-zone={zone}>
    <span className="b1-floor">B1</span>
    <span className="b1-address">{zoneCode(zone)} {ZONE_NAMES[zone]}</span>
    <button type="button" data-b1-open aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)}>查看剧情区位</button>
    {open && createPortal(<LocatorDialog zone={zone} close={() => setOpen(false)}/>, document.body)}
  </div>;
}

function LocatorDialog({zone, close}:{zone:ZoneId; close:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = usePreferencesStore(s => s.reducedMotion);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} data-b1-dialog data-zone={zone} data-reduced-motion={reduced}
    role="dialog" aria-modal="true" aria-label="B1 冷库平面 · 当前剧情区位"
    onKeyDown={event => event.stopPropagation()}
    onCancel={event => {event.preventDefault(); close();}}
    onClick={event => {if (event.target === event.currentTarget) close();}}>
    <article className="b1-locator">
      <header>
        <span className="b1-floor">B1</span>
        <h2>当前剧情区位</h2>
        <button type="button" data-b1-close onClick={close}>收起平面 ×</button>
      </header>
      <ColdStorageMap mode="locator" selected={zone}/>
      <footer>
        <strong>{zoneCode(zone)} {ZONE_NAMES[zone]}</strong>
      </footer>
    </article>
  </dialog>;
}
