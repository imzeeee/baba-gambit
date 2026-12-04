/** IDs only; never import policy JSON or game engines into this lightweight catalog. */
export const CFR_GAME_IDS=['eCard','onePoker','indianPoker','doubleSidedPoker','blackAndWhite','blackWhite2','choiceHoldem','zeroNim','gradation','dotty'] as const;
export type CfrGameId=typeof CFR_GAME_IDS[number];
