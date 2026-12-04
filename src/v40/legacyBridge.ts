import type {GameRegistry} from '../v2/pluginTypes';
/** Historical synchronous entry for migration tools and older clients. */
let legacy:GameRegistry|null=null;
export const installLegacyRegistry=(registry:GameRegistry)=>{legacy=registry;};
export const legacyRegistry=()=>legacy;
export const selectLazyCatalogue=()=>{legacy=null;};
