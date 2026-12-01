import type { BlackBoxArchive } from '../types/meta';
import {ZHOU_LEDGER_ARCHIVES} from '../v33/archiveData';

/** Stable legacy catalogue labels remain available to old callers; readers use displayTitle. */
const LEGACY_ARCHIVE_TITLES=['道具异常报修单','01号受试者漂移记录','黑箱观测协议','管理员覆写指令'] as const;
export const BLACK_BOX_ARCHIVES:readonly (BlackBoxArchive&{displayTitle:string})[]=ZHOU_LEDGER_ARCHIVES.map((entry,index)=>({...entry,title:LEGACY_ARCHIVE_TITLES[index]!}));
