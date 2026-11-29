/** Small recursive-descent parser. Input is data: no execution or dynamic code construction. */
export function evaluateFormula(source:string):number {
  if(typeof source!=='string'||!source.trim()||source.length>200)throw new Error('算式为空或过长。');
  const tokens=source.match(/\d+(?:\.\d+)?|[+\-×÷*/()]/g)??[];
  if(tokens.join('')!==source.replace(/\s/g,'')||tokens.length>100)throw new Error('算式含非法字符。');
  let index=0,depth=0;
  function factor():number {
    const token=tokens[index++];
    if(token==='('){if(++depth>16)throw new Error('括号嵌套过深。');const value=sum();if(tokens[index++]!==')')throw new Error('括号不匹配。');depth--;return value;}
    if(token===undefined||!/^\d+(?:\.\d+)?$/.test(token))throw new Error('数字与运算符必须交替。');
    const value=Number(token);if(!Number.isFinite(value)||value>1e9)throw new Error('数字超出范围。');return value;
  }
  function product():number {let value=factor();while(['×','÷','*','/'].includes(tokens[index]??'')){const op=tokens[index++]!,right=factor();if((op==='÷'||op==='/')&&right===0)throw new Error('不能除以零。');value=op==='×'||op==='*'?value*right:value/right;if(!Number.isFinite(value)||Math.abs(value)>1e12)throw new Error('计算结果超出范围。');}return value;}
  function sum():number {let value=product();while(tokens[index]==='+'||tokens[index]==='-'){const op=tokens[index++]!,right=product();value=op==='+'?value+right:value-right;}return value;}
  const result=sum();if(index!==tokens.length)throw new Error('算式语法不完整。');if(!Number.isFinite(result))throw new Error('计算结果无效。');return result;
}
export function previewFormula(source:string):{ok:true;value:number}|{ok:false;error:string}{try{return {ok:true,value:evaluateFormula(source)};}catch(error){return {ok:false,error:error instanceof Error?error.message:'非法算式。'};}}
