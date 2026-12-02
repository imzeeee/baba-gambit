import {SNIPER_RULES} from '../minigames/sniperPoker/data';
import {SIEGE_RULES} from '../minigames/siegeBlockade/data';
import {UNKNOWN_RULES} from '../minigames/unknownLaw/data';
export const M4_PRINTED_GAMES={sniperPoker:{name:'狙击扑克',rules:SNIPER_RULES},siegeBlockade:{name:'围城封锁',rules:SIEGE_RULES},unknownLaw:{name:'未知法则',rules:UNKNOWN_RULES}} as const;
