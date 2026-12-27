import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {mkdirSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {offlineBuildPlugin} from './tools/pwa/offlineBuild';

export default defineConfig({
  // Optional art is probed at build time, never by issuing missing-image requests.
  define:{__PIXEL_PUBLIC_ART__:JSON.stringify([...['cover.jpg','cover.jpeg'].filter(file=>existsSync(`public/art/${file}`)).map(file=>`art/${file}`),...['title','story','origins'].flatMap(folder=>{
    const directory=`public/art/${folder}`;
    return existsSync(directory)?readdirSync(directory,{withFileTypes:true}).filter(entry=>entry.isFile()&&/\.(?:jpe?g|png)$/i.test(entry.name)).map(entry=>`art/${folder}/${entry.name}`):[];
  })])},
  plugins: [react(),offlineBuildPlugin(),{name:'qa-chunk-audit',generateBundle(_options,bundle){
    // The release budget is enforced for future registrations, not merely hidden by a warning limit.
    for(const asset of Object.values(bundle))if(asset.type==='asset'&&asset.fileName.endsWith('.css')&&Buffer.byteLength(asset.source)>=500_000)this.error(`CSS ${asset.fileName} reached the 500 kB release budget.`);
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
      output: { onlyExplicitManualChunks: true, manualChunks(id) {
        const path=id.replaceAll('\\','/');
        if(path.includes('/src/v49/'))return 'intake-visuals';
        if(path.includes('/node_modules/'))return 'vendor';
        if(path.endsWith('/src/v48/artAssets.ts'))return 'pixel-public-art';
        if(path.endsWith('/src/v48/storyArtLayout.ts'))return 'pixel-story-layout';
        if(path.includes('/src/v48/'))return path.endsWith('.tsx')?'table-touch-views':path.endsWith('.ts')?'table-touch-contracts':undefined;
        if(/\/src\/coldroom\/(coldroomMap|exploreState|roomPlacement|preferences|smallTalk|viewSignals)\.ts$/.test(path))return 'explore-contracts';
        if(/\/src\/coldroom\/(coldroomSecrets|secretStore)\.ts$/.test(path))return 'explore-secret-data';
        if(/\/src\/coldroom\/(pixelAssets|pixelRendering)\.ts$/.test(path))return 'explore-pixel-assets';
        if(path.endsWith('/src/coldroom/MysteryPapers.tsx'))return 'case-papers';
        // The ledger, witness cards and final ballot share the same strokes.
        if(path.endsWith('/src/coldroom/PencilMark.tsx'))return 'case-pencil';
        if(path.endsWith('/src/coldroom/pixelRooms.ts'))return 'explore-navigation';
        if(path.endsWith('/src/coldroom/rpgDialogueState.ts'))return 'explore-dialogue-contracts';
        if(/\/src\/coldroom\/(PixelCanvasRoom|PixelPortrait|PixelMiniMap)\.tsx$/.test(path))return 'explore-pixel-stage';
        if(path.endsWith('/src/coldroom/formalActions.ts'))return 'explore-formal';
        if(path.includes('/src/coldroom/')&&path.endsWith('.tsx'))return path.endsWith('/ColdroomSandbox.tsx')?'explore-sandbox':path.endsWith('/ColdroomNpcCard.tsx')?'explore-dialogue':path.endsWith('/ColdroomExploreView.tsx')?'explore-view':'explore-reading';
        if(path.endsWith('/src/season/chefModifiers.ts'))return 'chef-contracts';
        if(/\/src\/season\/(seedCode|seedClipboard)\.ts$/.test(path))return 'seed-contracts';
        if(/\/src\/season\/(ChallengeHud|SeedShare)\.tsx$/.test(path))return 'challenge-hud';
        if(path.endsWith('/src/season/ChallengeSandbox.tsx'))return 'challenge-sandbox';
        if(path.endsWith('/src/data/tooltipExtensions.ts'))return 'tooltip-extension-contracts';
        if(path.includes('/src/archive/')&&path.endsWith('.tsx'))return path.endsWith('/StickerSessionContext.tsx')?'sticker-context':'sticker-views';
        if(path.includes('/src/archive/')&&path.endsWith('.ts'))return 'sticker-contracts';
        if(path.includes('/src/audio/'))return 'warm-bgm';
        if(path.endsWith('/src/store/usePreferencesStore.ts'))return 'preferences-contracts';
        if(path.includes('/src/tempo/'))return path.endsWith('.tsx')?'tempo-views':path.endsWith('.ts')?'tempo-contracts':undefined;
        if(path.includes('/src/pwa/'))return path.endsWith('.tsx')?'pwa-views':path.endsWith('.ts')?'pwa-contracts':undefined;
        if(path.endsWith('/src/components/MasterSoundButton.tsx'))return 'playback-controls';
        if(path.endsWith('/src/art/risoArt.tsx')||path.endsWith('/src/art/foodMood.ts'))return 'riso-contracts';
        if(path.endsWith('/src/art/foodDesigns.tsx'))return 'riso-food-designs';
        if(path.endsWith('/src/art/storyScenes.tsx'))return 'riso-scenes';
        const hiddenScene=path.match(/\/src\/art\/hidden\/([^/]+)\.tsx$/)?.[1];
        if(hiddenScene)return `riso-hidden-${hiddenScene}`;
        if(path.endsWith('/src/art/ArtGallery.tsx'))return 'riso-gallery';
        if(path.endsWith('/src/components/GameTooltip.tsx'))return 'tooltip-views';
        if(path.endsWith('/src/components/tooltipState.ts')||path.endsWith('/src/data/tooltipCatalog.ts'))return 'tooltip-contracts';
        if(path.endsWith('/src/data/tooltips/gamesA.ts'))return 'tooltip-data-a';
        if(path.endsWith('/src/data/tooltips/gamesB.ts'))return 'tooltip-data-b';
        if(path.endsWith('/src/data/tooltips/global.ts'))return 'tooltip-data-global';
        const gameDirectory=path.match(/\/src\/minigames\/([^/]+)\//)?.[1];
        // Every registered directory owns its runtime; shared contracts never absorb engines.
        if(path.endsWith('/src/minigames/minorityGame/control.ts'))return 'minority-control';
        if(path.endsWith('/src/minigames/blackAndWhite/ai.ts'))return 'mirror-ai';
        if(/\.(css|svg)$/.test(path))return;
        if(path.endsWith('/src/utils/rng.ts'))return 'rng-contracts';
        if(path.endsWith('/src/story/foodRoster.ts'))return 'coldroom-roster';
        if(path.endsWith('/src/narrative/judasRoster.ts'))return 'judas-roster';
        if(path.endsWith('/src/narrative/judasAi.ts'))return 'judas-ai';
        if(path.endsWith('/src/narrative/finale.ts'))return 'mystery-rules';
        if(/\/src\/narrative\/(coldroomMystery|judasCase|judasLedger|coldroomEvents|coldroomBeats|nightKnocks)\.ts$/.test(path))return 'mystery-rules';
        if(path.endsWith('/src/story/mysteryEndings.ts')||path.endsWith('/src/story/potatoStory.ts'))return 'coldroom-script';
        if(path.endsWith('/src/story/hiddenPotatoStory.ts'))return 'coldroom-hidden-script';
        if(path.endsWith('/src/story/ingredientBanter.ts')||path.endsWith('/src/story/banterTiming.ts'))return 'coldroom-banter-data';
        if(path.endsWith('/src/story/IngredientBanterStrip.tsx')||path.endsWith('/src/story/BanterContext.tsx'))return 'coldroom-banter-views';
        if(path.endsWith('/src/story/endingGallery.ts'))return 'coldroom-ending-catalog';
        if(path.endsWith('/src/story/seasonEndings.ts'))return 'coldroom-telemetry';
        if(path.endsWith('/src/story/QualityBadge.tsx'))return 'quality-art';
        if(path.endsWith('/src/story/QualityIdentity.tsx'))return 'quality-identity';
        if(path.endsWith('/src/v2/collectionDossiers.ts'))return 'quality-archives';
        if(path.endsWith('/src/story/appearance.tsx'))return 'coldroom-appearance';
        if(path.endsWith('/src/story/library.ts'))return 'coldroom-archive-state';
        if(path.endsWith('/src/story/campaign.ts'))return 'campaign-core';
        if(path.endsWith('/src/story/FoodPortrait.tsx'))return 'riso-portrait-views';
        if(path.endsWith('/src/story/StorySceneArt.tsx'))return 'riso-story-views';
        if(path.endsWith('/src/story/ColdroomArchive.tsx'))return 'coldroom-archive';
        if(path.endsWith('/src/story/FoodFarewell.tsx'))return 'coldroom-receipts';
        if(path.endsWith('/src/components/StoryOverlay.tsx'))return 'coldroom-story';
        const ismctsGame=path.match(/\/src\/ai\/ismcts\/games\/([^/]+)\.ts$/)?.[1];
        if(ismctsGame)return `ismcts-${ismctsGame}`;
        if(path.includes('/src/ai/ismcts/'))return 'ismcts-core';
        const cfrTable=path.match(/\/src\/ai\/cfr\/tables\/([^/]+)\.cfr\.json$/)?.[1];
        if(cfrTable)return `cfr-${cfrTable}`;
        const cfrGame=path.match(/\/src\/ai\/cfr\/games\/([^/]+)\.ts$/)?.[1];
        if(cfrGame)return cfrGame==='bFeatures'?'cfr-features':`cfr-${cfrGame}-adapter`;
        if(path.includes('/src/ai/cfr/'))return 'cfr-contracts';
        if(path.includes('/src/ai/kernel/'))return path.endsWith('.tsx')?'ai-inspector':'ai-kernel';
        if(gameDirectory){
          // Shared hand/board arithmetic must not pull its owning View or engine into an adapter cycle.
          if(/\/(evaluation|geometry|money)\.ts$/.test(path))return `game-${gameDirectory}-rules`;
          if(/\/(data|metadata|rules)\.ts$/.test(path))return `game-${gameDirectory}-data`;
          if(/\/(engine|ai|parser|geometry|money|control|charge)\.ts$/.test(path))return `game-${gameDirectory}-engine`;
          return `game-${gameDirectory}`;
        }
        if(path.endsWith('/src/v2/engineRuntimeRegistry.ts')||path.endsWith('/src/v40/profileFields.ts'))return 'plugin-contracts';
        if(path.endsWith('/src/v40/reading.ts')||/\/src\/v40\/docs\/(clauseIndex|loopholeIndex)\.ts$/.test(path))return 'reading-contracts';
        const readingDirectory=path.match(/\/src\/v40\/docs\/([^/]+)\.ts$/)?.[1];
        if(readingDirectory)return `game-${readingDirectory}-reading`;
        if(/\/src\/v40\/(extensions|legacyBridge)\.ts$/.test(path))return 'runtime-extension-contracts';
        if(path.includes('/src/v40/publicHelpers/'))return 'public-reading-contracts';
        if(path.endsWith('/src/v40/catalog.ts'))return 'game-catalogue';
        if(path.endsWith('/src/v40/registry.tsx'))return 'runtime-loader';
        if(/\/src\/v40\/(GameFilters|RulesLibrary|RuntimeBoundary)\.tsx$/.test(path))return 'game-lobby-views';
        if(/\/src\/v341\/(recapTypes|recapState|recapPreferences)\.ts$/.test(path))return 'round-recap-contracts';
        if(/\/src\/v341\/[^/]+\.tsx$/.test(path))return 'round-recap-views';
        if(path.includes('/src/v341/')&&path.endsWith('.ts'))return 'round-recap-data';
        if(/\/src\/v34m3\/(ruleData|loopholeData|eventData)\.ts$/.test(path))return 'audit-customs-data';
        if(/\/src\/v34m2\/(ruleData|loopholeData|eventData)\.ts$/.test(path))return 'new-main-data';
        if(path.endsWith('/src/v34m2/publicPacts.ts'))return 'plugin-contracts';
        if(path.endsWith('/src/minigames/catalog.ts')||path.endsWith('/src/v34/runtimeRegistry.ts'))return 'plugin-contracts';
        if(/\/src\/v33\/(mainlineData|archiveData|menuData)\.ts$/.test(path))return 'case-story-data';
        if(/\/src\/v33\/.*\.tsx$/.test(path))return 'launch-views';
        if(/\/src\/v33\/mainline\.ts$/.test(path))return 'campaign-core';
        if(/\/src\/release\/(GlobalDebugOverlay\.tsx|globalDebug\.ts|debug\.ts|DebugPreviewContext\.ts)$/.test(path))return 'debug-console';
        if(/\/src\/v32\/(backgrounds|storyData|storyState)\.ts$/.test(path))return 'case-files';
        if(/\/src\/v32\/[^/]+\.tsx$/.test(path))return 'case-book';
        if(path.endsWith('/src/v32/psychePerks.ts')||path.endsWith('/src/v32/backgroundCampaign.ts'))return 'campaign-core';
        if(/\/src\/v3\/presentation\/(comicState|comicData)\.ts$/.test(path))return 'comic-script';
        if(/\/src\/v3\/presentation\/(ManualIntro|LegacyManualIntro|ComicArt|EndingEpilogue|LegacyEndingEpilogue|IntroIllustration)\.tsx$/.test(path))return 'comic-book';
        if(path.endsWith('/src/v3/psychology/eventDialogueData.ts'))return 'table-voices';
        if(path.endsWith('/src/v3/presentation/comicAudio.ts'))return 'audio-engine';
        if(path.endsWith('/src/m2/persistence.ts'))return 'campaign-core';
        if(path.endsWith('/src/m3/MainGameView.tsx'))return 'game-commons-golden';
        if(path.endsWith('/src/m3/mainEngine.ts'))return 'game-commons-golden-engine';
        if(/\/src\/v31\/(quicklookData|quicklook|drawerState|focusState|seats)\.ts$/.test(path))return 'table-guide-data';
        if(/\/src\/v31\/(BattleDrawer|BattleDock|QuickLookPanel)\.tsx$/.test(path))return 'table-drawers';
        if(/\/src\/v3\/presentation\/audio(Types|Synth|Director)\.ts$/.test(path)||path.endsWith('/src/utils/sfx.ts')||path.endsWith('/src/v3/presentation/reveal.ts'))return 'audio-engine';
        if(path.endsWith('/src/v3/presentation/visualData.ts'))return 'cinematic-art';
        if(/\/src\/v3\/presentation\/(visualState|campaign|atmosphere)\.ts$/.test(path))return 'cinematic-state';
        if(/\/src\/v3\/presentation\/(CinematicOverlay|EndingCG|ScreenFilters)\.tsx$/.test(path))return 'cinematic-views';
        if(/\/src\/v3\/intrigue\/(rulebookData|intelData|intelTypes|loopholeTypes)\.ts$/.test(path))return 'intrigue-archives';
        if(path.includes('/src/v3/intrigue/')&&path.endsWith('.tsx'))return 'intrigue-views';
        if(path.includes('/src/v3/intrigue/')&&path.endsWith('.ts'))return 'campaign-core';
        if(/\/src\/v3\/psychology\/(habits|dialogueData)\.ts$/.test(path))return 'npc-personas';
        if(/\/src\/v3\/psychology\/(engine|decision|dialogue|mindReading)\.ts$/.test(path))return 'npc-cognition';
        if(/\/src\/v3\/(MainPanels|DeathPanels|StrategicPanels)\.tsx$/.test(path))return 'battlefield-views';
        if(path.endsWith('/src/override/mirror.ts'))return 'mirror-ai';
        if(path.includes('/src/override/')&&/\/(engine|progression)\.ts$/.test(path))return 'override-engine';
      } },
    },
  },
});
