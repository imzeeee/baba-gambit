import {createContext,useContext} from 'react';
import type {BackgroundId} from '../v32/backgrounds';
import type {PotatoStage} from './potatoStory';
export const PotatoAppearanceContext=createContext<{stage:PotatoStage;qualityId?:BackgroundId}>({stage:0});
export const usePotatoAppearance=()=>useContext(PotatoAppearanceContext);
