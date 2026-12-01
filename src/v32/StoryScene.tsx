import PanelArt,{ChenPortrait} from './PanelArt';
import type {StoryPanel} from './storyData';

export default function StoryScene({panel,visible=true,index=0}:{panel:StoryPanel;visible?:boolean;index?:number}){
  return <article className={`v32-story-scene v32-scene-${panel.id} ${visible?'revealed':'unread'}`} aria-hidden={!visible} aria-label={visible?panel.label:undefined} data-story-panel={index}>
    {visible?<><div className="v32-panel-window"><PanelArt id={panel.id}/></div>{panel.portrait&&<ChenPortrait/>}<div className="v32-scene-copy">{panel.narration&&<p className="v32-narration">{panel.narration}</p>}{panel.warning&&<p className="v32-scene-warning">{panel.warning}</p>}{panel.dialogue&&<p className={`v32-dialogue ${panel.broadcast?'broadcast':''}`}>{panel.dialogue}</p>}</div><span className="v32-panel-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span></>:<div className="v32-unopened-frame" aria-hidden="true"/>}
  </article>;
}
