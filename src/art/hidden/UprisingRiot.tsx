import {HiddenPrint,HiddenKitchen,HiddenActor,type HiddenArtProps} from './hiddenPrint';
import {INK,PAPER,STOCK,RED,YELLOW,GREEN,BLUE,TINT,RisoShape,RisoLine,RisoDot,RisoSticker} from '../risoArt';

/** A crowded kitchen revolt: every ingredient keeps its established portrait silhouette. */
export default function UprisingRiot({uid}:HiddenArtProps){return <HiddenPrint sceneId="ending_uprising_riot" uid={uid}>
 <HiddenKitchen/>
 <g data-riso-layer="midground">
  <RisoShape d="M245 49Q365 37 475 49L483 289Q363 302 241 291Z" fill={TINT(BLUE,40)}/><RisoShape d="M247 55Q294 67 320 89L311 281L246 289Z" fill={STOCK}/><RisoLine d="M326 71L313 107M448 72L461 111M306 158L284 163M452 165L475 171" width={3}/>
  <g transform="translate(80 290) rotate(-23)"><RisoShape d="M-39-39Q74-50 189-39L195-17Q69-7-41-17Z" fill={TINT(BLUE,45)}/><RisoShape d="M-21-17Q72-8 173-15L169 64Q77 72-18 63Z" fill={STOCK}/><RisoLine d="M-15 19Q71 24 171 16M0 63L-7 91M149 67L157 91" width={4}/><path d="M-16 83C-32 72-44 94-29 104C-12 114 0 91-16 83ZM161 82C144 72 132 93 148 105C164 113 178 91 161 82Z" fill={INK}/></g>
  <RisoShape d="M773 207Q833 195 891 208L912 295Q849 321 780 297Z" fill={TINT(BLUE,35)}/><RisoShape d="M789 149Q833 138 878 152L874 211Q833 225 793 210Z" fill={PAPER}/><RisoLine d="M802 162Q827 153 862 161M811 180L833 191L854 174M798 242Q837 229 881 241"/>
  <RisoLine d="M811 135C781 111 821 94 796 74M839 130C861 107 827 94 846 68M869 140C891 121 869 103 886 85" stroke={TINT(INK,70)} width={4}/>
  <RisoShape d="M958 49Q925 114 882 126L765 137L700 181L679 160L743 107L863 91Q902 65 903 11Z" fill={TINT(BLUE,55)}/><RisoLine d="M916 36Q907 89 866 108L751 122M752 109L765 137M875 95L882 126" stroke={PAPER} width={3}/>
  <RisoShape d="M688 152Q674 134 650 142L615 165Q598 171 592 160Q578 147 570 163Q572 191 602 197L636 184Q659 189 675 176Z" fill={PAPER}/><RisoLine d="M611 178Q625 179 636 166M648 153L658 173"/>
  <path d="M567 236C549 194 615 169 644 206C671 178 715 208 700 236C740 236 752 278 719 290C748 319 709 348 680 323C644 347 610 329 618 303C574 318 544 287 567 262Z" fill={TINT(GREEN,29)}/>
 </g>
 <g data-riso-layer="foreground">
  <HiddenActor number={5} x={138} y={195} scale={1.05} angle={-12}/>
  <RisoShape d="M251 257Q271 172 291 97L302 101Q287 182 266 263Z" fill={TINT(BLUE,58)}/><RisoShape d="M285 98C263 90 269 52 292 49C319 45 327 80 308 99Q297 105 285 98Z" fill={PAPER}/><RisoLine d="M287 86Q278 66 295 60" stroke={BLUE}/>
  <HiddenActor number={4} x={342} y={195} scale={1.08} angle={-9}/>
  <path d="M460 256C466 220 505 228 511 205Q521 220 515 235Q543 217 551 228Q543 256 519 266Q545 272 529 287Q491 290 460 276Z" fill={TINT(RED,68)} stroke={INK} strokeWidth="1.45"/><RisoLine d="M475 263Q504 249 521 239M514 276L533 278" stroke={YELLOW} width={4}/>
  <HiddenActor number={12} x={550} y={237} scale={1.05} angle={12}/>
  <HiddenActor number={13} x={702} y={241} scale={1.08} angle={24}/>
  <RisoLine d="M816 297L842 282L839 312L867 316M840 269L854 252M861 291L882 281" stroke={RED} width={3}/>
  <HiddenActor number={3} x={25} y={321} scale={.72} angle={-7}/><HiddenActor number={14} x={258} y={337} scale={.64}/>
  <HiddenActor number={9} x={398} y={315} scale={.85} angle={8}/><HiddenActor number={7} x={601} y={347} scale={.6} emotion="sweat"/>
  <RisoLine d="M52 329Q34 313 25 317M58 352Q34 345 20 350M728 382Q718 394 710 395M770 416Q786 405 804 411M320 405Q332 396 344 401" stroke={TINT(INK,60)}/>
  <RisoSticker label="后厨反水" x={66} y={56}/><RisoDot x={517} y={201} fill={RED}/><RisoDot x={545} y={202} fill={YELLOW}/><RisoDot x={708} y={122} fill={GREEN}/>
 </g>
 </HiddenPrint>;}
