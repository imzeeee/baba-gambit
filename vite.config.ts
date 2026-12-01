import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {mkdirSync,writeFileSync} from 'node:fs';

export default defineConfig({
  plugins: [react(),{name:'qa-chunk-audit',generateBundle(_options,bundle){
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
        if(/\/src\/minigames\/[^/]+\/View\.tsx$/.test(path)||path.endsWith('/src/m3/MainGameView.tsx'))return 'game-tables';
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
