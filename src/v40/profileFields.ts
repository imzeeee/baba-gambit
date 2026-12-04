/** Aggregate counters only: never retain a deal, shell sequence or another seat's secret. */
export const V40_PROFILE_FIELDS = [
 'airRounds','airRaises','airFolds','airCalamities','airPeeks','airCalamityWins',
 'handHalves','handChecks','handFailures','handInjections','handLeapTraps','handPeeks','handRealtime',
 'dottyHands','dottyGuesses','dottyTowers','dottyTowerBluffs','dottyPeeks','dottyWins',
 'bw2Rounds','bw2Wins','bw2Spent','bw2Peeks','bw2WhiteBids','bw2LampBluffs',
 'mateRounds','mateTricks','mateZeroBids','mateAssassinations','matePeeks','numberRounds','numberPairs','numberOwnHits','numberEnemyHits','numberTraits','numberEquations','numberAbstentions','zombieRounds','zombieInfections','zombieShotguns','zombieVaccines','zombieScans','zombieSuits','zombiePeace','rpsChessMoves','rpsChessCaptures','rpsChessRolls','rpsChessChanges','rpsChessHolds','rpsChessParityWins',
 'predictionRaceRounds','predictionRaceLoads','predictionRaceSabotage','predictionRaceHits','predictionRacePeeks','horrorRounds','horrorCoins','horrorTies','horrorHitchhikes','horrorPuddles','horrorPeeks','fruitRounds','fruitUndercuts','fruitCartels','fruitSecrets','fruitChanges','fruitDueChecks','fruitRevenue','bingoRounds','bingoBids','bingoWins','bingoSpent','bingoLines','bingoScouts','bingoSmallWins',
 'janggiHands','janggiMoves','janggiCaptures','janggiOrders','janggiPeeks','janggiRushes',
 'grassPlacements','grassRotations','grassMirrors','grassStones','grassRefreshes','grassPowers','grassBorders','threeOmokPlays','threeOmokStacks','threeOmokTowers','threeOmokRadars','threeOmokForks','cardChessMoves','cardChessCaptures','cardChessQueens','cardChessCastleWins','cardChessSwaps','cardChessBoards','cardChessPasses',
 'mancalaMoves','mancalaAngels','mancalaDemons','mancalaAttacks','mancalaPreviews','omokRounds','omokPointsSpent','omokStones','omokPeeks','monorailTurns','monorailLaid','monorailChallenges','monorailFalseChallenges','monorailDiagnoses','wallGo2Moves','wallGo2Turns','wallGo2Breaks','wallGo2Territory',
 'pointTurns','pointChecks','pointPrivateChecks','pointRotations','pointTampers','pointHits','pointPeeks','r24Actions','r24Pulls','r24Skips','r24Hits','r24Peeks','r24Pools','hitStayRounds','hitStayHits','hitStayStays','hitStayFolds','hitStayRaises','hitStayMinus','hitStayPeeks','hitStayBluffs','choicePokerHands','choicePokerRaises','choicePokerLows','choicePokerHighs','choicePokerPeeks','choicePokerSwaps','choicePokerLowWins',
 'farmRounds','farmFoxes','farmDoubleFoxWins','farmOffers','farmPeeks','abRounds','abAlly','abBetray','abPromisedBetrayals','abEscapes','abScans','edenRounds','edenRedVotes','edenGoldVotes','edenSilverVotes','edenSoloReds','edenPeeks','edenShouts','edenBetrayals','gradationRounds','gradationWins','gradationTies','gradationPeeks','gradationUpsets','gradationLowSums',
 'stockRounds','stockTrades','stockVolume','stockSecrets','stockBurns','zooRounds','zooBids','zooBidSpent','zooPlacements','zooLines','zooPeeks','negativeRounds','negativePasses','negativeCards','negativeRunSavings','negativeGapPeeks','zeroNimHands','zeroNimPlays','zeroNimZeros','zeroNimRaises','zeroNimFolds','zeroNimPeeks','zeroNimBursts','zeroNimLocks',
 'liarRounds','liarPlays','liarChallenges','liarCorrect','liarDevils','liarPeeks',
 'doublePokerHands','doublePokerRaises','doublePokerFolds','doublePokerDoubleBets','doublePokerDoubleWins','doublePokerPeeks',
 'onePokerHands','onePokerRaises','onePokerFolds','onePokerPeeks','onePokerTwoAceWins','onePokerDownBluffs',
 'eCardRounds','eCardDuels','eCardAcePlays','eCardSlaveWins','eCardBetTotal','eCardPeeks',
  'buckshotRounds','buckshotShots','buckshotSelfShots','buckshotItems','buckshotPeeks',
  'heavyRounds','heavyPasses','heavyExplosions','heavyPenalties','heavyPeeks','heavyBetrayals',
  'choiceHands','choiceRaises','choiceFolds','choicePeeks',
] as const;



