import {createContext,useContext} from 'react';
import IngredientBanterStrip,{type IngredientBanterProps} from './IngredientBanterStrip';

/** Presentation only: seats never receive a runtime, hand, or private observation. */
export const IngredientBanterContext=createContext<IngredientBanterProps|null>(null);
export function IngredientBanterSlot(){const props=useContext(IngredientBanterContext);return <div data-ingredient-banter-slot className={props?'ingredient-banter-rail':undefined}>{props&&<IngredientBanterStrip {...props}/>}</div>;}
