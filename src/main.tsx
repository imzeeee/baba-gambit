import {preloadSavedGames} from './v40/bootstrap';
import React from 'react';
import ReactDOM from 'react-dom/client';

import './styles.css';
import './release/release.css';
import './minigames/blindAuction/auction.css';
import './minigames/formulaRush/formulaDraft.css';
import './minigames/dualCipher/tactics.css';
import './minigames/uniqueMinimum/unique.css';
import './minigames/lifetimeAuction/lifetime.css';
import './minigames/auditLedger/audit.css';
import './minigames/smuggling/smuggling.css';
import './minigames/sniperPoker/sniper.css';
import './minigames/siegeBlockade/siege.css';
import './minigames/unknownLaw/unknown.css';
import './v34m4/endingFocus.css';
import './v341/recap.css';
import './v40/hall.css';
import './components/gameTooltip.css';
import './theme/tokens.css';
import './v49/visual.css';
import PaperGrain from './theme/PaperGrain';
import {registerPwa} from './pwa/register';

const applicationRoot=ReactDOM.createRoot(document.getElementById('root')!);
async function startApplication(){
 applicationRoot.render(<section className="game-loading" role="status"><p>正在核对清算卷宗…</p></section>);
 let storage:Storage|null=null;try{storage=window.localStorage;}catch{/* Session play remains available. */}
 try{await preloadSavedGames(storage);}catch{applicationRoot.render(<section className="game-loading" role="alert"><p>卷宗调取暂未完成，现有记录仍封存。</p><button className="button" onClick={()=>void startApplication()}>重新调取</button></section>);return;}
 const [{default:App},{GameTooltipLayer}]=await Promise.all([import('./App'),import('./components/GameTooltip')]);
 applicationRoot.render(<React.StrictMode><App /><GameTooltipLayer /><PaperGrain /></React.StrictMode>);
}
void startApplication();
void registerPwa();
