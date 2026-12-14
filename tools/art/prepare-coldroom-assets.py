"""Build runtime crops without altering supplied masters; audit every transformation."""
from pathlib import Path
import hashlib,json
import numpy as np
from PIL import Image
from scipy import ndimage
ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'public/art'; OUT=ART/'processed'; REPORT=ROOT/'artifacts/v4.7-pixel-qa'; REPORT.mkdir(parents=True,exist_ok=True)
NAMES=['wagyu','truffle','onion','chili','radish','ginger','egg','saury','potato','lobster','bittermelon','garlic','durian','tofu','cheese','lotus','lemon']
audit=[]; sprites={}; active_sources=set()

def source_record(path):
 """Record user-supplied bytes before any runtime transformation."""
 with Image.open(path) as image:
  size=image.size
 return {'source':path.relative_to(ROOT).as_posix(),'sourceSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'size':size}

def room_source(room_id):
 """Prefer .jpg if supplied; existing room uploads use .jpeg."""
 for extension in ['jpg','jpeg']:
  candidate=ART/'rooms'/f'{room_id}.{extension}'
  if candidate.is_file():return candidate
 raise FileNotFoundError(f'Missing room master: {room_id}.jpg or .jpeg')
def prepare(path,out):
 active_sources.add(path)
 record=source_record(path)
 im=Image.open(path).convert('RGBA'); a=np.array(im); h,w=a.shape[:2]; corners=[a[y,x].tolist() for x,y in [(0,0),(w-1,0),(0,h-1),(w-1,h-1)]]
 removed=0
 # Existing alpha is authoritative. Only repair an opaque perimeter background.
 if all(p[3]>245 for p in corners):
  rgb=a[:,:,:3].astype(np.int16); l=rgb.mean(2); chroma=rgb.max(2)-rgb.min(2)
  samples=np.array([p[:3] for p in corners]); diff=np.min(np.max(np.abs(rgb[:,:,None,:]-samples[None,None,:,:]),axis=3),axis=2)
  candidate=(a[:,:,3]>0)&((diff<48)|((chroma<34)&(l>105)))
  seed=np.zeros((h,w),bool);seed[0]=candidate[0];seed[-1]=candidate[-1];seed[:,0]=candidate[:,0];seed[:,-1]=candidate[:,-1]
  exterior=ndimage.binary_propagation(seed,mask=candidate);removed=int(exterior.sum());a[exterior,3]=0
 mask=a[:,:,3]>12;ys,xs=np.where(mask)
 if not len(xs):raise ValueError('Empty foreground '+str(path))
 box=(int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1));crop=Image.fromarray(a).crop(box)
 # Keep crisp source pixels; the supplied masters are much larger than any viewport sprite.
 crop.thumbnail((768,512),Image.Resampling.NEAREST)
 padded=Image.new('RGBA',(crop.width+8,crop.height+8),(0,0,0,0));padded.alpha_composite(crop,(4,4));out.parent.mkdir(parents=True,exist_ok=True);padded.save(out,optimize=True)
 alpha=np.array(padded.getchannel('A'));ys,xs=np.where(alpha>12);bottom=int(ys.max())
 # Both feet, rather than the last pixel of a single shoe or cast shadow.
 last=np.where(alpha[max(0,bottom-round(padded.height*.10)):bottom+1].max(0)>32)[0];footx=float((last.min()+last.max())/2)
 metric={'path':str(out.relative_to(ROOT/'public')).replace('\\','/'),'width':padded.width,'height':padded.height,'footX':footx,'footY':bottom+1}
 audit.append({**record,'cornersRGBA':corners,'exteriorPixelsRemoved':removed,'contentBox':box,'runtime':metric,'runtimeBytes':out.stat().st_size,'alreadyTransparent':all(p[3]==0 for p in corners)})
 return metric
for i,name in enumerate(NAMES,1):
 file=f'no{i:02}_{name}.png';sprites[f'{i:02}']=prepare(ART/'sprites'/file,OUT/'sprites'/file)
table=prepare(ART/'props/main_table.png',OUT/'props/main_table.png')
rooms={}
for id in ['central_hall','potato_box','shelf_alcove','waiting_room','kitchen_door']:
 path=room_source(id);active_sources.add(path);record=source_record(path)
 rooms[id]={'path':path.relative_to(ROOT/'public').as_posix(),'width':record['size'][0],'height':record['size'][1]}
 # Every room uses its original bytes, without a patch or re-encoding.
 audit.append({**record,'readable':True,'runtimeUsesOriginal':True})
# Backups stay preserved and audited outside the 23 active runtime assets.
extras=[]
for directory in ['rooms','sprites','props']:
 for path in sorted((ART/directory).iterdir()):
  if path.is_file() and path.suffix.lower() in ['.png','.jpg','.jpeg'] and path not in active_sources:
   extras.append({**source_record(path),'active':False,'role':'backup'})
for entry in [*audit,*extras]:
 if hashlib.sha256((ROOT/entry['source']).read_bytes()).hexdigest()!=entry['sourceSha256']:
  raise RuntimeError('Source master changed during preprocessing: '+entry['source'])
manifest={'version':1,'rooms':rooms,'sprites':sprites,'table':table}
(OUT/'metrics.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'tools/art/coldroom-assets.audit.json').write_text(json.dumps({'sourceFiles':len(active_sources),'extraSourceFiles':len(extras),'mastersUntouched':True,'entries':audit,'extraSources':extras},ensure_ascii=False,indent=2),encoding='utf-8')
(REPORT/'asset-audit.json').write_bytes((ROOT/'tools/art/coldroom-assets.audit.json').read_bytes())
# Source metadata is small and deterministic, independently chunked by Vite.
code="import type {ColdroomRoomId} from './coldroomMap';\nexport interface PixelAsset {path:string;width:number;height:number;footX:number;footY:number}\n"
code+="export function assetUrl(path:string):string {const base=import.meta.env?.BASE_URL??'./';return `${base}${path.replace(/^\\/+/, '')}`;}\n"
code+='export const ROOM_ASSETS='+json.dumps(rooms,ensure_ascii=False)+' satisfies Record<ColdroomRoomId,{path:string;width:number;height:number}>;\n'
code+='export const SPRITE_ASSETS='+json.dumps(sprites,ensure_ascii=False)+' satisfies Record<string,PixelAsset>;\n'
code+='export const TABLE_ASSET='+json.dumps(table,ensure_ascii=False)+' satisfies PixelAsset;\n'
(ROOT/'src/coldroom/pixelAssets.ts').write_text(code,encoding='utf-8')
print(json.dumps({'sources':len(active_sources),'extraSources':len(extras),'sprites':len(sprites),'opaqueRepaired':sum(e.get('exteriorPixelsRemoved',0)>0 for e in audit),'runtimeSpriteBytes':sum(e.get('runtimeBytes',0) for e in audit),'mastersUntouched':True}))
