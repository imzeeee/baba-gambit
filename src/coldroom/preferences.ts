import {create} from 'zustand';
export const EXPLORE_PREFERENCE_KEY='black-box-coldroom-view-v1';
export type ColdroomView='roam'|'classic';
function read():ColdroomView {try{return globalThis.localStorage?.getItem(EXPLORE_PREFERENCE_KEY)==='classic'?'classic':'roam';}catch{return 'roam';}}
export const useExplorePreferences=create<{view:ColdroomView;setView:(view:ColdroomView)=>void;reset:()=>void}>(set=>({view:read(),setView:view=>{try{globalThis.localStorage?.setItem(EXPLORE_PREFERENCE_KEY,view);}catch{/* storage is optional */}set({view});},reset:()=>{try{globalThis.localStorage?.removeItem(EXPLORE_PREFERENCE_KEY);}catch{}set({view:'roam'});}}));
