import {createContext,useContext} from 'react';
import type {PotatoStage} from './potatoStory';
export const PotatoAppearanceContext=createContext<{stage:PotatoStage}>({stage:0});
export const usePotatoAppearance=()=>useContext(PotatoAppearanceContext);
