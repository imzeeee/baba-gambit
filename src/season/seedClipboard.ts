export interface SeedCopyEnvironment {
  clipboard?:Pick<Clipboard,'writeText'>;
  document?:Document;
}

/** Clipboard permission/API failures become an explicit false, never a false success. */
export async function copySeedShareText(text:string,environment?:SeedCopyEnvironment):Promise<boolean> {
  try{
    const clipboard=environment?environment.clipboard:typeof navigator!=='undefined'?navigator.clipboard:undefined;
    if(clipboard?.writeText){await clipboard.writeText(text);return true;}
    const doc=environment?environment.document:typeof document!=='undefined'?document:undefined;
    if(!doc?.body||typeof doc.execCommand!=='function')return false;
    const previous=doc.activeElement,selection=doc.getSelection(),ranges:Range[]=[];
    if(selection)for(let i=0;i<selection.rangeCount;i++)ranges.push(selection.getRangeAt(i).cloneRange());
    const input=doc.createElement('textarea');input.value=text;input.readOnly=true;
    input.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;padding:0;opacity:0;pointer-events:none';
    input.setAttribute('aria-label','复制冷库种子');
    try{doc.body.appendChild(input);input.focus({preventScroll:true});input.select();return doc.execCommand('copy')===true;}
    finally{input.remove();if(previous&&'focus'in previous)(previous as HTMLElement).focus({preventScroll:true});if(selection){selection.removeAllRanges();for(const range of ranges)selection.addRange(range);}}
  }catch{return false;}
}
