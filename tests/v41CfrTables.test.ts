import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {CFR_GAME_IDS} from '../src/ai/cfr/catalog';
import {validateCfrTable,cfrTableKeys,cfrTableRow,type CfrTable} from '../src/ai/cfr/resolver';

for(const id of CFR_GAME_IDS)test(`CFR ${id} compact integer table has normalized complete rows below25kB`,()=>{
 const bytes=readFileSync(new URL(`../src/ai/cfr/tables/${id}.cfr.json`,import.meta.url)),table=JSON.parse(bytes.toString()) as CfrTable;
 assert.ok(bytes.length<25000,`${id}: ${bytes.length} bytes`);assert.ok(validateCfrTable(table,id));assert.ok(cfrTableKeys(table).length>10);
 for(const key of cfrTableKeys(table)){const row=cfrTableRow(table,key)!;assert.equal(row.reduce((a,b)=>a+b,0),100);assert.ok(Math.abs(row.reduce((a,b)=>a+b/100,0)-1)<1e-3);}
 const model=readFileSync(new URL(`../tools/cfr/models/${id}.ts`,import.meta.url),'utf8');assert.match(model,/abstraction/);assert.match(model,/iterations/);
});
test('CFR table imports are limited to the corresponding lazy game adapters',()=>{
 const directory=new URL('../src/ai/cfr/games/',import.meta.url);
 for(const id of CFR_GAME_IDS){const adapter=readFileSync(new URL(`${id}.ts`,directory),'utf8');assert.match(adapter,new RegExp(`tables/${id}\\.cfr\\.json`));const imports=[...adapter.matchAll(/tables\/([^/'"]+)\.cfr\.json/g)].map(r=>r[1]);assert.deepEqual(imports,[id]);}
 for(const file of ['../src/ai/cfr/resolver.ts','../src/ai/cfr/catalog.ts','../src/ai/kernel/index.ts'])assert.doesNotMatch(readFileSync(new URL(file,import.meta.url),'utf8'),/import[^\n]*\.cfr\.json/);
 const files=readdirSync(new URL('../src/ai/cfr/tables/',import.meta.url)).filter(f=>f.endsWith('.cfr.json'));assert.equal(files.length,10);
});
test('offline CFR source has no nondeterministic RNG, eval, network or browser training hook',()=>{
 function scan(url:URL){for(const entry of readdirSync(url,{withFileTypes:true})){const child=new URL(entry.name+(entry.isDirectory()?'/':''),url);if(entry.isDirectory())scan(child);else if(entry.name.endsWith('.ts'))assert.doesNotMatch(readFileSync(child,'utf8'),/Math\s*\.\s*random\s*\(|\beval\s*\(|new\s+Function\s*\(|\bfetch\s*\(/,child.pathname);}}
 scan(new URL('../tools/cfr/',import.meta.url));scan(new URL('../src/ai/cfr/',import.meta.url));
});
