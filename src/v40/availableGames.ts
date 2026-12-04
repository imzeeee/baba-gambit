import {GAME_CATALOGUE,filterGames,type GameFilter} from './catalog';
import {listMainPlugins,listDeathPlugins} from './registry';
export function availableGames(filter:GameFilter={}){const actual=new Set([...listMainPlugins(),...listDeathPlugins()].map(p=>p.id));return filterGames(GAME_CATALOGUE.filter(g=>actual.has(g.id)),filter);}
