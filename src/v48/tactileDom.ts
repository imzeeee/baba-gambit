import {isImmediateTableActionLabel,isTableAuxiliaryLabel,isTableConfirmLabel} from './tactileState';

export const TABLE_ACTION_SELECTOR='button,[role="button"],input[type="radio"],input[type="checkbox"]';
export function tableActionLabel(node:Element):string{return (node.getAttribute('aria-label')??node.textContent??'').replace(/\s+/g,' ').trim();}
export function isTableActionAvailable(node:Element):boolean{
 if(!node.isConnected||node.hasAttribute('disabled')||node.getAttribute('aria-disabled')==='true'||node.closest('[hidden],[inert],[aria-hidden="true"]'))return false;
 const style=getComputedStyle(node),rect=node.getBoundingClientRect();
 return style.display!=='none'&&style.visibility!=='hidden'&&style.pointerEvents!=='none'&&rect.width>8&&rect.height>8&&rect.bottom>0&&rect.top<window.innerHeight&&rect.right>0&&rect.left<window.innerWidth;
}
/** Privileges never become an accidental numeric shortcut, even when their label is icon-only. */
export function isTableAuxiliaryAction(node:Element):boolean{
 // Public chart inspection remains keyboard-focusable, but never steals a hand/action digit.
 if(node.closest('.v3-main-panel,.sv3-dashboard,.v3-candidate-notes,.v3-lot-strip,.v3-chart-pair,.v3-dot-legend,.sv3-round-selector,.sv3-contact-node,.sv3-contact-cards'))return true;
 const tooltip=node.getAttribute('data-game-tooltip')??node.closest('[data-game-tooltip]')?.getAttribute('data-game-tooltip')??'';
 const hint=`${tooltip} ${node.getAttribute('data-testid')??''} ${node.className?.toString()??''}`;
 return isTableAuxiliaryLabel(tableActionLabel(node))||/(?:^|[.\s_-])(?:burn|peek|probe|privilege|parity|band|suggest|plan|tower|hold)(?:$|[.\s_-])/.test(hint)||Boolean(node.closest('[data-table-auxiliary],.main-privileges,.main-privilege'));
}
/** A legal cell is a destination choice, never an implicit request to play the first empty square. */
export function isTableBoardTarget(node:Element):boolean{
 return Boolean(node.closest('svg'))||/(?:^|[\s-])(?:cell|square)(?:$|[\s-])/.test(node.className?.toString()??'')||/^(?:落子到第|第\s*\d+\s*格|\d+列\d+行)/.test(node.getAttribute('aria-label')??'');
}
export function collectTableActions(stage:HTMLElement):{options:Element[];confirm:Element|null}{
 const all=[...stage.querySelectorAll(TABLE_ACTION_SELECTOR)].filter(node=>isTableActionAvailable(node)&&!isTableAuxiliaryAction(node));
 const controls=all.filter(node=>!isTableBoardTarget(node)&&!node.hasAttribute('aria-pressed'));
 const confirm=controls.find(node=>node.hasAttribute('data-round-continue'))??controls.find(node=>/(?:^|-)(?:submit|lock|seal|start|confirm|finish|next|draw|place|sow|select|exchange|nominate|pull|mark|play)$/.test(node.getAttribute('data-testid')??''))??controls.find(node=>isTableConfirmLabel(tableActionLabel(node))&&(node.className?.toString().includes('primary')||node.matches('[type="submit"]')))??controls.find(node=>node.className?.toString().includes('primary')&&!isTableAuxiliaryLabel(tableActionLabel(node)))??controls.find(node=>isTableConfirmLabel(tableActionLabel(node)))??null;
 const actionGroup='[class*="-locks"],[class*="-actions"],[class*="-bets"],[class*="-choices"],[class*="-options"],[role="group"]';
 const group=confirm?.closest(actionGroup);
 const groupedConfirm=Boolean(group&&all.some(node=>node!==confirm&&node.closest(actionGroup)===group));
 const options=all.filter(node=>node!==confirm||groupedConfirm||isImmediateTableActionLabel(tableActionLabel(node)));
 // Real hand/number groups precede other core actions; a lone toggle never hides their peers.
 const choice=(node:Element)=>node.matches('[role="radio"],input[type="radio"],input[type="checkbox"]')||/card|hand|choice|option|tile|symbol|point|axis|beads|locks/.test(node.className?.toString()??'')||Boolean(node.closest('[class*="-hand"],[class*="-cards"],[class*="-axis"],[class*="-locks"],[class*="-beads-row"],[class*="-choices"],[class*="-options"]'));
 const choices=options.filter(choice),other=options.filter(node=>!choice(node));
 return {options:[...choices,...other].slice(0,9),confirm};
}
export function activateTableAction(node:Element):void{
 if(!isTableActionAvailable(node))return;
 if(node instanceof HTMLElement)node.click();else node.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
}
export const isEditableTarget=(node:Element|null)=>Boolean(node?.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]'));
export const hasNativeKeyboardAction=(node:Element|null)=>Boolean(node?.closest('button,a[href],[role="button"],[role="checkbox"],[role="radio"],summary'));
