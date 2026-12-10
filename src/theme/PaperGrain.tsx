/** Static, local SVG fiber: one compositor layer, no image download or frame loop. */
export default function PaperGrain(){
 return <svg className="paper-fiber" aria-hidden="true" focusable="false" data-paper-fiber viewBox="0 0 500 500" preserveAspectRatio="none"><defs><filter id="riso-paper-fiber"><feTurbulence type="fractalNoise" baseFrequency=".76" numOctaves="2" stitchTiles="stitch" seed="9"/><feColorMatrix type="saturate" values="0"/></filter></defs><rect width="500" height="500" fill="var(--ink)" filter="url(#riso-paper-fiber)"/></svg>;
}
