import {createContext,useContext} from 'react';
import type {SeasonState} from '../types/season';
import {CHEF_MODIFIERS,readChefModifiers} from './chefModifiers';
import {registerTooltipDefinitions} from '../data/tooltipExtensions';
import SeedShare from './SeedShare';
import {getSeasonBackgroundPresentation} from '../v33/menuData';
if(typeof document!=='undefined')void import('./challenge.css');

export const ChallengeContext=createContext<SeasonState|null>(null);
registerTooltipDefinitions(Object.fromEntries(CHEF_MODIFIERS.map(item=>[`chef.${item.id}`,{title:item.name,tag:'主厨特调',effect:item.description,tip:'本赛季生效；不随倍速改变，不读取隐藏信息。'}])));
export function ChefBadges(){const season=useContext(ChallengeContext),ids=readChefModifiers(season?.config?.chefModifiers);if(!ids.length)return null;return <div className="chef-badges" aria-label="本局主厨特调">{ids.map(id=><span key={id} className="chef-badge" data-chef-modifier={id} data-game-tooltip={`chef.${id}`} tabIndex={0} aria-label={CHEF_MODIFIERS.find(item=>item.id===id)!.name}>{({overexposed:'曝',double_grudge:'仇',tight_pantry:'紧',master_chef_ai:'评',iron_stakes:'火'})[id]}</span>)}</div>;}
export function SeasonSeedShare(){const season=useContext(ChallengeContext);return season?.config?<div className="season-seed-share"><h3>同题清算</h3><p>把这份入库条件交给下一位。新开挑战时沿用相同的起始牌序。</p><SeedShare config={season.config} backgroundId={getSeasonBackgroundPresentation(season)?.id??'plain'}/></div>:null;}
