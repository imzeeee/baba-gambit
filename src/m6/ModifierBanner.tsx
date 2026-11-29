import type {MatchModifier} from '../v2/pluginTypes';
export default function ModifierBanner({modifier}:{modifier?:MatchModifier}){
  if(!modifier)return null;
  return <aside className="m6-modifier-banner main-notice" aria-label="本场规则词条"><strong>RULE / {modifier.name}</strong><p>{modifier.description}</p></aside>;
}
