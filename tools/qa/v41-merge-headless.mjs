import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../../artifacts/v4.1-qa/',import.meta.url),game=process.argv.find(a=>a.startsWith('--game='))?.slice(7)??'buckshotRoulette',sizes=['1280x720','1280x800','1440x900','320x844','390x844'];
if(!/^[a-zA-Z]+$/.test(game))throw Error('Invalid game ID.');
const reports=sizes.map(size=>JSON.parse(readFileSync(new URL(`play-report-${game}-${size}.json`,root),'utf8')));
for(let i=0;i<reports.length;i++){const r=reports[i];if(!r.ok||!r.headless||!r.isolatedStorage||r.completions.length!==1||r.completions[0].name!==`${game}-${sizes[i]}`||r.consoleErrors.length||r.failures.length||r.layouts.some(l=>l.issues.length)||r.checks.some(c=>!c.ok))throw Error(`Incomplete real viewport shard: ${game}/${sizes[i]}`);}
const merged={version:'4.1.0',milestone:'v4.1-M3',headless:true,isolatedStorage:true,checks:reports.flatMap(r=>r.checks),layouts:reports.flatMap(r=>r.layouts),completions:reports.flatMap(r=>r.completions),failures:[],consoleErrors:[],ok:true};
writeFileSync(new URL(`play-report-${game}.json`,root),JSON.stringify(merged,null,2));console.log(JSON.stringify({ok:true,game,completions:merged.completions.length,checks:merged.checks.length,layouts:merged.layouts.length}));
