import {V2_CONTESTANT_PRESETS} from '../data/npcs';
import {getVisibleDossierStages,type DossierProgress} from '../m2/dossiers';
import {protagonistRoster} from '../v32/backgrounds';

/** Current ingredient copy uses the historic roster and unlock keys. */
export function getCollectionRoster(background?:unknown) {
  return protagonistRoster(V2_CONTESTANT_PRESETS.map(player=>player.isHuman?{...player,background}:player));
}

export function getCollectionDossierStages(characterId:string,progress:DossierProgress,background?:unknown) {
  const character=getCollectionRoster(background).find(player=>player.id===characterId);
  return getVisibleDossierStages(characterId,progress).map(stage=>character?.isHuman?{
    ...stage,
    title:stage.stage==='surface'?'入库履历':stage.stage==='weakness'?'品相暗痕':'封存遗物',
    condition:stage.stage==='surface'?'公开入库记录。':stage.condition,
    ...(stage.unlocked?{text:character.profileStages?.[stage.stage]}:{}),
  }:stage);
}
