import {useRoundRecapPreferences} from './recapPreferences';
export default function RoundRecapToggle(){const enabled=useRoundRecapPreferences(s=>s.popupsEnabled),set=useRoundRecapPreferences(s=>s.setPopupsEnabled);return <label className="round-recap-toggle"><input type="checkbox" aria-label="小轮结算弹窗" checked={enabled} onChange={e=>set(e.target.checked)}/>小轮结算弹窗</label>;}
