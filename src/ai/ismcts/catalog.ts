/** Engine routing metadata only. Runtime adapters are imported by their owning game, never here. */
export const ISMCTS_GAME_IDS=['buckshotRoulette','liarsDeck','hitStay','sniperPoker','choicePoker','airPoker','roulette24','pointRoulette'] as const;
export const CFR_GAME_IDS=['eCard','onePoker','indianPoker','doubleSidedPoker','blackAndWhite','blackWhite2','choiceHoldem','zeroNim','gradation','dotty'] as const;
export function aiEngineTier(gameId:string):'ismcts'|'cfr'|'utility' {return (ISMCTS_GAME_IDS as readonly string[]).includes(gameId)?'ismcts':(CFR_GAME_IDS as readonly string[]).includes(gameId)?'cfr':'utility';}
