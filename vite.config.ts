import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {mkdirSync,writeFileSync} from 'node:fs';

export default defineConfig({
  plugins: [react(),{name:'qa-chunk-audit',generateBundle(_options,bundle){
    // The release budget is enforced for future registrations, not merely hidden by a warning limit.
    const chunks=Object.values(bundle).filter(c=>c.type==='chunk');
    for(const c of chunks)if(Buffer.byteLength(c.code,'utf8')>=500_000)this.error(`Chunk ${c.fileName} reached the 500 kB release budget.`);
    const files=new Set(chunks.map(c=>c.fileName)),edges=new Map(chunks.map(c=>[c.fileName,c.imports.filter(i=>files.has(i))]));
    const visiting=new Set<string>(),visited=new Set<string>();
    const visit=(id:string)=>{if(visiting.has(id))this.error(`Circular chunk dependency: ${id}`);if(visited.has(id))return;visiting.add(id);for(const child of edges.get(id)??[])visit(child);visiting.delete(id);visited.add(id);};
    for(const file of files)visit(file);
    if(!process.env.QA_CHUNKS)return;
    const directory=`artifacts/${process.env.QA_SUITE??'v3.2-qa'}`;
    mkdirSync(directory,{recursive:true});
    writeFileSync(`${directory}/chunks.json`,JSON.stringify(Object.values(bundle).filter(c=>c.type==='chunk').map(c=>({file:c.fileName,imports:c.imports,bindings:c.importedBindings,modules:Object.keys(c.modules)})),null,2));
  }}],
  base: './',
  build: {
    rollupOptions: {
      output: { manualChunks(id) {
        const path=id.replaceAll('\\','/');
        if(path.includes('/node_modules/'))return 'vendor';
        if(/\/src\/v341\/(recapTypes|recapState|recapPreferences)\.ts$/.test(path))return 'round-recap-contracts';
        if(/\/src\/v341\/[^/]+\.tsx$/.test(path))return 'round-recap-views';
        if(path.includes('/src/v341/')&&path.endsWith('.ts'))return 'round-recap-data';
        if(/\/src\/minigames\/(sniperPoker|siegeBlockade|unknownLaw)\/(engine|ai|geometry)\.ts$/.test(path))return 'final-death-engines';
        if(/\/src\/minigames\/(sniperPoker|siegeBlockade|unknownLaw)\/(data|rules)\.ts$/.test(path)||/\/src\/v34m4\/(ruleData|loopholeData|eventData)\.ts$/.test(path))return 'final-death-data';
        if(/\/src\/minigames\/(sniperPoker|siegeBlockade|unknownLaw)\/[^/]+\.tsx$/.test(path))return 'final-death-tables';
        if(/\/src\/minigames\/(auditLedger|smuggling)\/(engine|ai|money)\.ts$/.test(path))return 'audit-customs-engines';
        if(/\/src\/minigames\/(auditLedger|smuggling)\/(data|metadata|rules)\.ts$/.test(path))return 'audit-customs-data';
        if(/\/src\/minigames\/(auditLedger|smuggling)\/[^/]+\.tsx$/.test(path))return 'audit-customs-tables';
        if(/\/src\/v34m3\/(ruleData|loopholeData|eventData)\.ts$/.test(path))return 'audit-customs-data';
        if(/\/src\/minigames\/(uniqueMinimum|lifetimeAuction)\/(engine|ai|charge)\.ts$/.test(path))return 'new-main-engines';
        if(/\/src\/minigames\/(uniqueMinimum|lifetimeAuction)\/(data|metadata|rules)\.ts$/.test(path))return 'new-main-data';
        if(/\/src\/minigames\/(uniqueMinimum|lifetimeAuction)\/[^/]+\.tsx$/.test(path))return 'new-main-tables';
        if(/\/src\/v34m2\/(ruleData|loopholeData|eventData)\.ts$/.test(path))return 'new-main-data';
        if(path.endsWith('/src/v34m2/publicPacts.ts'))return 'plugin-contracts';
        if(path.endsWith('/src/minigames/catalog.ts')||path.endsWith('/src/v34/runtimeRegistry.ts'))return 'plugin-contracts';
        if(/\/src\/v33\/(mainlineData|archiveData|menuData)\.ts$/.test(path))return 'case-story-data';
        if(/\/src\/v33\/.*\.tsx$/.test(path))return 'launch-views';
        if(/\/src\/v33\/mainline\.ts$/.test(path))return 'game-engines';
        if(/\/src\/release\/(GlobalDebugOverlay\.tsx|globalDebug\.ts|debug\.ts|DebugPreviewContext\.ts)$/.test(path))return 'debug-console';
        if(/\/src\/v32\/(backgrounds|storyData|storyState)\.ts$/.test(path))return 'case-files';
        if(/\/src\/v32\/[^/]+\.tsx$/.test(path))return 'case-book';
        if(path.endsWith('/src/v32/psychePerks.ts')||path.endsWith('/src/v32/backgroundCampaign.ts'))return 'game-engines';
        if(/\/src\/v3\/presentation\/(comicState|comicData)\.ts$/.test(path))return 'comic-script';
        if(/\/src\/v3\/presentation\/(ManualIntro|ComicArt|EndingEpilogue|IntroIllustration)\.tsx$/.test(path))return 'comic-book';
        if(path.endsWith('/src/v3/psychology/eventDialogueData.ts'))return 'table-voices';
        if(path.endsWith('/src/v3/presentation/comicAudio.ts'))return 'audio-engine';
        if(path.endsWith('/src/minigames/minorityGame/control.ts'))return 'game-engines';
        if(path.endsWith('/src/m2/persistence.ts'))return 'game-engines';
        // Renderers are independent leaves; pure settlement engines keep their shared dependency spine.
        if(/\/src\/minigames\/(blindAuction|minorityGame|formulaRush)\/[^/]+\.tsx$/.test(path))return 'main-tables-a';
        if(/\/src\/minigames\/(darkHorseRace|silentContact)\/[^/]+\.tsx$/.test(path)||path.endsWith('/src/m3/MainGameView.tsx'))return 'main-tables-b';
        if(/\/src\/minigames\/(blackAndWhite|indianPoker|limitedRps|liarsDice)\/[^/]+\.tsx$/.test(path))return 'death-tables-a';
        if(/\/src\/minigames\/(dualCipher|twelveShogi|nineGridFlip)\/[^/]+\.tsx$/.test(path))return 'death-tables-b';
        if(/\/src\/minigames\/[^/]+\/View\.tsx$/.test(path))return 'additional-tables';
        if(/\/src\/v31\/(quicklookData|quicklook|drawerState|focusState|seats)\.ts$/.test(path))return 'table-guide-data';
        if(/\/src\/v31\/(BattleDrawer|BattleDock|QuickLookPanel)\.tsx$/.test(path))return 'table-drawers';
        if(/\/src\/v3\/presentation\/audio(Types|Synth|Director)\.ts$/.test(path)||path.endsWith('/src/utils/sfx.ts')||path.endsWith('/src/v3/presentation/reveal.ts'))return 'audio-engine';
        if(path.endsWith('/src/v3/presentation/visualData.ts'))return 'cinematic-art';
        if(/\/src\/v3\/presentation\/(visualState|campaign|atmosphere)\.ts$/.test(path))return 'cinematic-state';
        if(/\/src\/v3\/presentation\/(CinematicOverlay|EndingCG|ScreenFilters)\.tsx$/.test(path))return 'cinematic-views';
        if(/\/src\/v3\/intrigue\/(rulebookData|intelData|intelTypes|loopholeTypes)\.ts$/.test(path))return 'intrigue-archives';
        if(path.includes('/src/v3/intrigue/')&&path.endsWith('.tsx'))return 'intrigue-views';
        if(path.includes('/src/v3/intrigue/')&&path.endsWith('.ts'))return 'game-engines';
        if(/\/src\/v3\/psychology\/(habits|dialogueData)\.ts$/.test(path))return 'npc-personas';
        if(/\/src\/v3\/psychology\/(engine|decision|dialogue|mindReading)\.ts$/.test(path))return 'npc-cognition';
        if(/\/src\/v3\/(MainPanels|DeathPanels|StrategicPanels)\.tsx$/.test(path))return 'battlefield-views';
        // Keep the pure game engines together; UI registration stays in the entry chunk.
        if(path.includes('/src/minigames/')&&/\/(engine|ai|parser)\.ts$/.test(path)||path.includes('/src/m3/mainEngine.ts'))return 'game-engines';
        if(path.includes('/src/override/')&&/\/(engine|mirror|progression)\.ts$/.test(path))return 'game-engines';
      } },
    },
  },
});
