import {deriveScreenFilters,type FilterInput} from './visualState';

export default function ScreenFilters(props:FilterInput){
  const state=deriveScreenFilters(props);
  return <div className={`presentation-filters${state.reduced?' presentation-reduced':''}${state.shake?' presentation-shock':''}`} aria-hidden="true" data-reduced-motion={state.reduced}>
    {state.vignette&&<i className="presentation-vignette" data-filter="desperation_vignette"/>}
    {state.grain&&<i className="presentation-grain" data-filter="memory_grain"/>}
    {state.glitch&&<i className="presentation-glitch" data-filter="broadcast_glitch"/>}
  </div>;
}
