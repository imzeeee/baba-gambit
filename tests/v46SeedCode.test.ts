import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SEED_CODE_ALPHABET,SEED_CHEF_MODIFIERS,encodeSeedCode,parseSeedCode,chefModifierMask,chefModifiersFromMask,readSeedChallenge,buildSeedChallengeLink,type SeedCodeData} from '../src/season/seedCode';
import {CHEF_MODIFIER_IDS} from '../src/season/chefModifiers';
import type {BackgroundId} from '../src/v32/backgrounds';

function decode(code:string):SeedCodeData {const result=parseSeedCode(code);assert.equal(result.ok,true,JSON.stringify(result));if(!result.ok)throw Error("种子码解析失败");return result.value;}
const seeds=[0,1,31,0x7fffffff,0x80000000,0xfffffffe,0xffffffff];
for(const seed of seeds)for(let mask=0;mask<32;mask++)test(`v4.6 seed uint32 ${seed} / chef mask ${mask} round trips exactly`,()=>{
  const code=encodeSeedCode({rngSeed:seed,modifierMask:mask}),value=decode(code);
  assert.match(code,new RegExp(`^BABA-[${SEED_CODE_ALPHABET}]{8}-[${SEED_CODE_ALPHABET}]{2}$`));
  assert.equal(value.rngSeed,seed);assert.equal(value.modifierMask,mask);
  assert.equal(chefModifierMask(value.chefModifiers),mask);assert.deepEqual(value.chefModifiers,chefModifiersFromMask(mask));
  assert.equal(value.config.seedCodeImported,true);assert.equal(value.config.rngSeed,seed);
  assert.equal(encodeSeedCode({...value.config,backgroundId:value.backgroundId}),code);
  for(const input of [code.toLowerCase(),` \t${code}\r\n `,code.replaceAll('-',''),` b a b a -- ${code.slice(5,13).toLowerCase()} - ${code.slice(-2)} `]){
    const parsed=parseSeedCode(input);assert.equal(parsed.ok,true);if(parsed.ok){assert.equal(parsed.code,code);assert.deepEqual(parsed.value,value);}
  }
});

test('v4.6 seed alphabet and chef bits remain unambiguous and compatible with the modifier registry',()=>{
  assert.equal(SEED_CODE_ALPHABET.length,32);assert.equal(new Set(SEED_CODE_ALPHABET).size,32);assert.doesNotMatch(SEED_CODE_ALPHABET,/[0O1I]/);
  assert.deepEqual(SEED_CHEF_MODIFIERS,CHEF_MODIFIER_IDS);
  for(let bit=0;bit<5;bit++){assert.equal(chefModifierMask([SEED_CHEF_MODIFIERS[bit]!]),1<<bit);assert.deepEqual(chefModifiersFromMask(1<<bit),[SEED_CHEF_MODIFIERS[bit]!]);}
  assert.equal(chefModifierMask(['iron_stakes','iron_stakes']),16);
});

for(const mode of ['grand_5d','compact_3d'] as const)for(const difficulty of ['rookie','pro','god'] as const)for(const backgroundId of ['plain','forensic_auditor','debt_broker','insolvency_risk'] as const)for(const modifierMode of ['off','random'] as const)test(`v4.6 seed preserves configuration ${mode}/${difficulty}/${backgroundId}/${modifierMode}`,()=>{
  const code=encodeSeedCode({rngSeed:1234567890,modifierMask:21,mode,difficulty,backgroundId,modifierMode}),value=decode(code);
  assert.equal(value.backgroundId,backgroundId);assert.equal(value.config.mode,mode);assert.equal(value.config.difficulty,difficulty);assert.equal(value.config.modifierMode,modifierMode);
  assert.equal(value.config.days,mode==='grand_5d'?5:3);assert.equal(value.config.initialPlayerCount,mode==='grand_5d'?8:6);
  assert.equal(encodeSeedCode({...value.config,backgroundId}),code);assert.equal(value.config.playMode,'story');
});

test('v4.6 default seed preserves the existing five-day, pro, standard origin and modifiers-off setup',()=>{
  const value=decode(encodeSeedCode({rngSeed:46}));
  assert.equal(value.config.mode,'grand_5d');assert.equal(value.config.difficulty,'pro');assert.equal(value.config.modifierMode,'off');
  assert.equal(value.backgroundId,'forensic_auditor');assert.deepEqual(value.config.chefModifiers,[]);
  assert.equal(decode(encodeSeedCode({rngSeed:46,ruleModifiers:true})).config.modifierMode,'random');
  assert.equal(decode(encodeSeedCode({rngSeed:46,ruleModifiers:true,modifierMode:'off'})).config.modifierMode,'off');
});

test('v4.6 malformed user seed input never throws and always returns a readable Chinese error',()=>{
  for(const value of [undefined,null,{},[],1,NaN,true,'','  ','BABA','ABAB-23456789-23','BABA-2345678-23','BABA-234567890-23','BABA-23456789-0O','BABA-23456789-1I','BABA-2345678!-23','BABA-23456789-中文','BABA-23456789-💥','x'.repeat(10000)]){
    let result:ReturnType<typeof parseSeedCode>|undefined;assert.doesNotThrow(()=>{result=parseSeedCode(value);});assert.equal(result!.ok,false,String(value));if(!result!.ok)assert.match(result!.error,/[\u4e00-\u9fff]/);
  }
  for(const seed of [-1,0x100000000,.5,NaN,Infinity])assert.throws(()=>encodeSeedCode({rngSeed:seed}),/32 位/);
  for(const mask of [-1,32,.5,NaN,Infinity]){assert.throws(()=>encodeSeedCode({rngSeed:1,modifierMask:mask}));assert.throws(()=>chefModifiersFromMask(mask));}
  assert.throws(()=>encodeSeedCode({rngSeed:1,modifierMask:0,chefModifiers:['overexposed']}),/不一致/);
  assert.throws(()=>encodeSeedCode({rngSeed:1,backgroundId:'unknown' as BackgroundId}));
  assert.throws(()=>chefModifierMask(['unknown'] as never));
});

test('v4.6 CRC rejects every single-symbol replacement across body, chef mask and checksum',()=>{
  const code=encodeSeedCode({rngSeed:0xfedcba98,modifierMask:31,mode:'compact_3d',difficulty:'god',backgroundId:'insolvency_risk',modifierMode:'random'}),payload=code.replaceAll('-','').slice(4);
  for(let index=0;index<10;index++)for(const symbol of SEED_CODE_ALPHABET){if(payload[index]===symbol)continue;const broken=`BABA-${payload.slice(0,index)}${symbol}${payload.slice(index+1)}`,result=parseSeedCode(broken);assert.equal(result.ok,false,`${index}: ${symbol}`);if(!result.ok)assert.match(result.error,/校验/);}
});

test('v4.6 query/hash URL imports are read-only, normalized and support direct and router links',()=>{
  const code=encodeSeedCode({rngSeed:0xffffffff,modifierMask:31}),query=`seed=${encodeURIComponent(` ${code.toLowerCase()} `)}`;
  for(const location of [`?${query}`,`#${query}`,`#?${query}`,`#/?${query}`,`https://imzeeee.github.io/baba-gambit/?${query}`,`https://imzeeee.github.io/baba-gambit/#/?${query}`,{search:`?debug=1&${query}`,hash:'#archives'},{search:'',hash:`#/?${query}`},{href:`https://site.example/subpath/?${query}`}]){
    const before=structuredClone(location),result=readSeedChallenge(location);assert.ok(result?.ok,JSON.stringify(result));if(result?.ok)assert.equal(result.code,code);assert.deepEqual(location,before);
  }
  const same=readSeedChallenge({search:`?seed=${code}`,hash:`#/?seed=${code.toLowerCase()}`});assert.ok(same?.ok);
  for(const location of ['https://site.example/?qa=1','#archives','?seeded=1',{},null])assert.equal(readSeedChallenge(location as string),null);
});

test('v4.6 URL parser rejects duplicate, conflicting, empty, malformed and unsafe challenges',()=>{
  const code=encodeSeedCode({rngSeed:46}),other=encodeSeedCode({rngSeed:47});
  for(const location of [`?seed=${code}&seed=${code}`,`#/?seed=${code}&seed=${other}`,{search:`?seed=${code}`,hash:`#/?seed=${other}`},'?seed=','?seed=%ZZ','?seed=%E0%A4%A','javascript:alert(1)','data:text/html,seed=hello','?seed='+('x'.repeat(10000))]){
    const result=readSeedChallenge(location);assert.ok(result&&!result.ok,JSON.stringify(location));if(result&&!result.ok)assert.match(result.error,/[\u4e00-\u9fff]/);
  }
});

test('v4.6 challenge links preserve GitHub Pages path and never propagate debug/QA/hash/credentials',()=>{
  const code=encodeSeedCode({rngSeed:0,modifierMask:1});
  for(const base of ['https://imzeeee.github.io/baba-gambit/?debug=1&qa=1#/archives','https://site.example/dir/sub/index.html?x=y#/?seed=old','http://127.0.0.1:4173/baba-gambit/']){
    const before=new URL(base),result=new URL(buildSeedChallengeLink(code.toLowerCase(),base));
    assert.equal(result.origin,before.origin);assert.equal(result.pathname,before.pathname);assert.equal(result.hash,'');assert.deepEqual([...result.searchParams],[['seed',code]]);
  }
  assert.equal(new URL(buildSeedChallengeLink(code,'https://user:secret@site.example/game/')).username,'');
  for(const base of ['javascript:alert(1)','data:text/html,hi','file:///C:/game/index.html','./relative','invalid'])assert.throws(()=>buildSeedChallengeLink(code,base));
  assert.throws(()=>buildSeedChallengeLink('bad','https://site.example/'));
});

test('v4.6 seed codec has no runtime config/engine imports or storage/history side effects',()=>{
  const source=readFileSync('src/season/seedCode.ts','utf8');
  assert.doesNotMatch(source,/localStorage|sessionStorage|replaceState|pushState|createConfiguredSeason|createSeasonConfig|from ['"][^'"]*store\//);
  for(const line of source.split('\n').filter(line=>line.startsWith('import ')))assert.match(line,/^import type /);
});
