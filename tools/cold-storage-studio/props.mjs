// Module-local frame: floor centre, +Y up, +Z faces the viewer. Boxes and
// beam endpoints use fractions of the footprint. Small details (fasteners,
// dishes, card pips) use metres to keep the same gauge on different furniture.
const sides = [-1, 1];
const quarter = Math.PI / 2;

export function buildProp(g, p) {
  const {w, h, d, type} = p;
  const b = (x,y,z,sx,sy,sz,t,...r) => g.box(x*w,y*h,z*d,sx*w,sy*h,sz*d,t,...r);
  const line = (a,c,thickness,tone,depth = thickness) =>
    g.beam([a[0]*w,a[1]*h,a[2]*d], [c[0]*w,c[1]*h,c[2]*d], thickness,depth,tone);
  const disk = (y,top,bottom,height,tone,n = 12) =>
    g.cyl(0,y*h,0,top,bottom,height*h,tone,n);
  const corners = (x,z,fn) => {
    for (const i of sides) for (const j of sides) fn(x*i,z*j);
  };

  function packingCase(x, y, z, width, height, depth, lid = false) {
    b(x,y+height/2,z,width,height,depth,'wood');
    if (lid) {
      b(x,y+height-.012,z,width+.009,.024,depth+.012,'plaster');
      b(x,y+height*.64,z+depth/2,.072,.016,.012,'ink');
    } else {
      for (const dy of [.10,.48,.86])
        b(x,y+height*dy,z+depth/2,width,.024,.026,'gold');
      for (const i of sides)
        b(x+i*(width/2-.022),y+height/2,z+depth/2+.018,.024,height,.018,'wood');
    }
  }

  function shelving() {
    // Shelf contents vary between adjacent bays, with no run-time randomness.
    const mirror = Number(p.id.slice(-1))%2 ? -1 : 1;
    corners(.478,.454,(x,z) => b(x,.5,z,.038,1,.078,'steel'));
    for (const y of [.04,.29,.535,.776]) {
      b(0,y,0,.972,.022,.92,'steel');
      b(0,y-.008,.459,.955,.026,.026,'dark');
    }
    line([-.46,.06,-.47],[.46,.77,-.47],.035,'dark');
    line([.46,.06,-.47],[-.46,.77,-.47],.035,'dark');
    packingCase(-.222*mirror,.051,0,.395,.199,.722,true);
    for (const i of [.098,.302]) {
      const r = Math.min(w*.09,d*.213);
      g.cyl(i*mirror*w,.13*h,.116*d,r*.85,r,.158*h,'paper',7);
      g.cyl(i*mirror*w,.23*h,.116*d,r*.25,r*.85,.042*h,'plaster',7);
    }
    for (const sign of sides) {
      packingCase(sign*.216,.301,.054,.392,.127,.591);
      for (const slot of [-1,0,1]) {
        const x = sign*(.216+.109*slot)*w, r = Math.min(w*.053,d*.17);
        g.cyl(x,.432*h,(slot===0 ? .02 : .125)*d,r*.68,r,.046*h,'gold',7);
      }
    }
    packingCase(.215*mirror,.546,.02,.376,.165,.67,true);
    for (let i=0;i<4;i++) {
      const x = (-.388+.101*i)*w*mirror, y = h*.546;
      const r = Math.min(w*.043,d*.141), height = h*(i<2 ? .139 : .106);
      g.cyl(x,y+height*.5,d*.188,r,r,height,i<2 ? 'plaster':'glass',8);
      g.cyl(x,y+height,d*.188,r*1.04,r*1.04,.034,'dark',8);
    }
    packingCase(-.252*mirror,.787,-.025,.333,.187,.62,true);
    packingCase(.135*mirror,.787,.055,.363,.132,.578,true);
  }

  function crate() {
    b(0,.5,0,.895,.966,.883,'plaster');
    for (const i of sides) {
      for (const y of [.068,.932]) {
        b(0,y,i*.46,.998,.136,.079,'wood');
        b(i*.466,y,0,.065,.136,.854,'wood');
      }
      for (const offset of [-.25,0,.25]) {
        b(offset,.5,i*.442,.009,.75,.004,'dark');
        b(i*.448,.5,offset,.004,.75,.009,'dark');
      }
      line([-.397,.16,i*.465],[.397,.84,i*.465],.097,'gold',.046);
      line([i*.471,.16,-.397],[i*.471,.84,.397],.044,'gold',.095);
      b(i*.19,.985,0,.01,.006,.82,'dark');
    }
    corners(.45,.45,(x,z) => b(x,.5,z,.1,.728,.1,'wood'));
  }

  function cardTable() {
    corners(.447,.422,(x,z) => {
      b(x,.455,z,.053,.91,.074,'wood');
      b(x,.044,z,.059,.088,.082,'dark');
    });
    for (const i of sides) {
      b(0,.814,i*.412,.895,.108,.047,'dark');
      b(.44*i,.814,0,.035,.108,.83,'wood');
      b(.44*i,.215,0,.036,.073,.83,'wood');
    }
    b(0,.92,0,.994,.102,.992,'wood');
    b(0,.968,0,.927,.041,.882,'paper');
    for (const i of sides) {
      b(0,.985,.47*i,1,.03,.06,'gold');
      b(.48*i,.985,0,.04,.03,.881,'gold');
    }
    // Inset felt, cut deck and a loose hand on the table, like frames 02/05.
    for (const i of [-2,-1,0,1,2]) {
      const x = .139*i, z = .019*i*i, turn = -.14*i;
      g.box(x,h*.989+.003,z,.118,.006,.174,'plaster',0,turn);
      g.box(x,h*.989+.007,z,.04,.003,.041,i%2 ? 'ink':'red',0,turn+.785);
    }
    for (const i of sides) {
      g.box(i*.262*w,h*.989+.024,-.133*d,.13,.048,.18,'plaster',0,i*.166);
      g.box(i*.262*w,h*.989+.049,-.133*d,.11,.003,.16,'red',0,i*.166);
    }
  }

  function lamp(alarm) {
    const r = Math.min(w,d)/2;
    const neck = alarm ? .69 : .486;
    const globe = r*(alarm ? .73 : .39);
    disk(.913,.113*r,.113*r,.174,'ink',8);
    disk((.828+neck)/2,.258*r,.355*r,.828-neck,'steel');
    disk(neck+.145,.37*r,.821*r,.141,'dark',16);
    disk(neck+.029,.821*r,r,.106,'dark',16);
    disk(neck-.037,r,r,.035,'steel',16);
    disk(neck-.055,.916*r,.916*r,.008,alarm ? 'red':'light');
    const length = neck-.055, t = alarm ? 'red':'light';
    disk(length*.648,globe,globe,length*.704,t);
    disk(length*.174,globe,.52*globe,length*.25,t);
    disk(length*.053,globe*.65,globe*.65,length*.106,'dark');
    // The wire guard on both lamps is actual geometry, including the bent tips.
    const gauge = alarm ? .011:.018;
    for (let i=0;i<6;i++) {
      const x = Math.cos(i*Math.PI/3)*(globe+gauge), z = Math.sin(i*Math.PI/3)*(globe+gauge);
      const knee = [x,.3*length*h,z];
      g.beam([x,length*h,z],knee,gauge,gauge,'dark');
      g.beam(knee,[x*.42,.035*length*h,z*.42],gauge,gauge,'dark');
    }
    disk(length*.54,globe+1.45*gauge,globe+1.45*gauge,gauge/h,'dark');
  }

  function chair() {
    for (const i of sides) {
      b(i*.421,.21,.402,.091,.42,.091,'wood');
      line([i*.421,0,-.336],[i*.421,1,-.446],.061,'wood');
      b(i*.421,.193,0,.07,.043,.78,'dark');
    }
    b(0,.196,-.34,.84,.04,.054,'wood');
    b(0,.432,.036,.98,.071,.912,'wood');
    b(0,.898,-.425,.843,.173,.067,'wood',-.06);
    b(0,.698,-.406,.843,.086,.067,'wood',-.06);
  }

  function chips() {
    const size = Math.min(w,d);
    for (const [x,z,n] of [[-.195,-.237,7],[.203,.038,4],[-.171,.215,2]]) {
      for (let i=0;i<n;i++) {
        const r = size*.181;
        g.cyl(w*x,h*(i+.5)/7,z*d,r,r,h*.141,i%2 ? 'paper':n===4 ? 'red':'gold',10);
      }
    }
  }

  function notice() {
    b(0,.5,-.178,1,1,.531,'wood');
    for (const i of sides) {
      b(i*.475,.5,.152,.05,1,.365,'dark');
      b(0,.5+i*.462,.152,.904,.076,.365,'dark');
    }
    for (const [x,y,angle] of [[-.254,.611,.062],[.025,.501,-.131],[.293,.646,-.014]]) {
      b(x,y,.22,.207,.404,.042,'paper',0,0,angle);
      b(x,y+.151,.264,.037,.029,.09,'red');
      for (const dy of [.085,.008,-.061])
        b(x,y+dy,.248,.125,.014,.018,'steel',0,0,angle);
    }
    b(-.248,.232,.226,.326,.11,.041,'gold',0,0,-.146);
  }

  function cage() {
    b(0,.05,0,1,.1,1,'steel');
    b(0,.98,0,1,.04,1,'dark');
    for (const i of sides) {
      for (let j=-4;j<=4;j++) b(j*.113,.53,i*.473,.019,.87,.023,'steel');
      for (let j=-3;j<=3;j++) b(i*.474,.53,j*.12,.021,.87,.021,'steel');
      b(0,.54,i*.486,.972,.026,.024,'dark');
      b(i*.485,.54,0,.029,.026,.984,'dark');
    }
    b(.218,.513,.494,.09,.09,.012,'gold');
  }

  function grate() {
    b(0,.178,0,.998,.33,.992,'ink');
    for (const i of sides) {
      b(0,.675,i*.467,1,.65,.066,'steel');
      b(i*.479,.675,0,.042,.65,.872,'steel');
    }
    for (let i=-7;i<=7;i++) b(i*.061,.588,0,.022,.544,.897,'dark');
    b(0,.83,0,.922,.32,.049,'steel');
    // Narrow, tapered cold-air trails are geometry, so the reference survives
    // a change of lens and can be selected along with the grate in Blender.
    for (const i of [-1,0,1]) {
      const at=t=>[i*w*.24+.076*Math.sin(6.28*t)+.14*t,h+t*(1.14-.23*Math.abs(i)),i*d*.13+.035*Math.sin(5*t)];
      for(let k=0;k<12;k++) g.beam(at(k/12),at((k+1)/12),.043-k*.0026,.018,'mist');
    }
  }

  function stove() {
    corners(.454,.423,(x,z) => b(x,.291,z,.037,.582,.075,'dark'));
    b(0,.333,0,.942,.476,.89,'steel');
    b(0,.561,0,1,.049,1,'plaster');
    b(0,.679,-.458,1,.195,.072,'steel');
    for (const i of sides) {
      b(i*.236,.275,.452,.435,.283,.038,'dark');
      b(i*.236,.275,.474,.381,.194,.017,'glass');
      b(i*.236,.388,.488,.337,.02,.024,'plaster');
      for (const j of [.094,.234,.374])
        g.cyl(i*j*w,.485*h,d*.47,.043,.043,.055,j===.094?'red':'dark',10,quarter);
      const x = i*.215*w, r = Math.min(.13*w,.32*d);
      const bottom = h*.616, height = h*(i===1 ? .138 : .284);
      g.cyl(x,h*.602,0,r*1.087,r*1.087,h*.031,'dark',12);
      g.cyl(x,bottom+height/2,0,r,r*.839,height,'plaster',14);
      g.cyl(x,bottom+height,0,r*1.045,r*1.045,.041,'steel',14);
      if (i===1) {
        g.cyl(x,bottom+height+.021,0,r*.9,r*.9,.004,'dark',14);
        g.beam([x+r*.7,bottom+height,0],[w*.477,bottom+height+.09,.108],.042,.065,'dark');
      } else {
        g.cyl(x,h*.929,0,r*.51,r,h*.045,'steel',14);
        g.cyl(x,h*.975,0,.065,.045,h*.05,'dark',8);
        for (const sign of sides) g.box(x+sign*r,h*.839,0,r*.536,.056,.142,'dark');
      }
    }
  }

  function hood() {
    b(0,.061,0,1,.122,.998,'steel');
    b(0,.285,-.082,.893,.336,.69,'steel');
    b(0,.714,-.242,.414,.572,.42,'dark');
    b(0,.253,.348,.955,.33,.076,'plaster',-.634);
    for (let i=-6;i<=6;i++) b(i*.068,.007,.041,.037,.017,.644,'dark');
    b(.393,.057,.488,.089,.052,.027,'red');
  }

  function juicer() {
    b(0,.046,0,.988,.092,.916,'dark');
    b(-.056,.268,0,.743,.365,.705,'steel');
    disk(.506,.311*d,.311*d,.126,'dark');
    disk(.654,.315*d,.235*d,.175,'glass');
    disk(.764,.323*d,.323*d,.055,'steel');
    disk(.853,.116*d,.116*d,.134,'dark');
    disk(.954,.349*d,.142*d,.092,'steel');
    b(-.044,.255,.37,.531,.223,.057,'ink');
    for (const i of sides) g.cyl(i*.115*w,h*.255,d*.431,.076,.076,d*.093,i===1?'red':'paper',10,quarter);
    b(.337,.48,.045,.33,.081,.186,'steel',0,0,-.292);
    g.cyl(.395*w,h*.209,.041*d,d*.134,d*.106,h*.231,'plaster',10);
  }

  function conveyor() {
    for (const i of sides) {
      for (const x of [-.399,0,.399]) {
        b(x,.404,.389*i,.016,.808,.062,'steel');
        b(x,.034,.389*i,.034,.068,.123,'dark');
      }
      b(0,.856,.464*i,.973,.238,.071,'steel');
      b(0,.963,.464*i,.988,.047,.071,'plaster');
      g.cyl(i*.468*w,.81*h,0,.147*h,.147*h,.997*d,'dark',14,quarter);
    }
    b(0,.9,0,.938,.121,.883,'dark');
    for (let i=-6;i<=6;i++) b(i*.072,.971,0,.004,.026,.879,'steel');
    for (const i of [-2,-1,0,1,2,3]) {
      const a = i*.89;
      b(.109*i,.984,Math.sin(a)*.231,.031,.031,.034,'gold',0,a);
    }
  }

  function slicer() {
    // Along +X, aligned with the take-away belt through the open throat.
    b(0,.215,0,.994,.43,1,'steel');
    for (const i of sides) {
      b(0,.529,.435*i,.986,.243,.13,'steel');
      b(.495,.511,.43*i,.009,.267,.109,'plaster');
    }
    b(-.305,.523,0,.381,.254,.749,'ink');
    b(0,.672,0,.999,.089,.999,'plaster');
    for (let i=-3;i<=3;i++) b(.302,.581,i*.088,.045,.11,.026,'steel');
    b(0,.847,0,.617,.264,.617,'steel');
    b(0,.976,0,.731,.048,.731,'dark');
    b(0,.231,.499,.784,.267,.012,'dark');
    for (let i=-3;i<=3;i++) b(i*.096,.237,.505,.044,.174,.008,'steel');
  }

  function fryer() {
    corners(.435,.396,(x,z) => b(x,.104,z,.039,.208,.063,'steel'));
    b(0,.362,0,.967,.43,.92,'steel');
    b(0,.576,0,1,.052,.998,'plaster');
    b(0,.604,.043,.927,.005,.775,'gold');
    b(0,.683,-.416,.985,.176,.122,'dark');
    b(0,.785,-.414,1,.046,.148,'steel');
    for (let i=-3;i<=3;i++) b(i*.127,.69,-.344,.047,.071,.027,'plaster');
    for (const i of sides) {
      b(i*.227,.361,.461,.416,.323,.047,'steel');
      b(i*.227,.452,.489,.189,.032,.019,'dark');
      for (const j of sides) {
        b(i*.219+j*.186,.643,.033,.009,.092,.625,'dark');
        b(i*.219,.643,.033+j*.311,.375,.092,.014,'dark');
      }
      for (let k=-3;k<=3;k++) b(i*.219+k*.045,.621,.033,.005,.016,.599,'steel');
      line([i*.219,.66,.34],[i*.219,.979,.459],.037,'dark');
      b(i*.219,.98,.46,.113,.04,.044,'dark');
    }
  }

  function wine() {
    b(0,.5,-.462,1,1,.076,'dark');
    for (const i of sides) b(i*.472,.5,0,.055,1,1,'wood');
    for (const y of [.03,.338,.647,.966]) b(0,y,0,.896,.05,.992,'wood');
    // Criss-cross wine bins and three rows of bottle ends.
    for (let k=0;k<3;k++) {
      const y = .186+.311*k;
      for (const sign of sides) {
        line([-.447,y+.138*sign,0],[.447,y-.138*sign,0],.045,'wood',d*.879);
      }
      for (const [x,dy] of [[-.317,0],[.317,0],[-.093,.083],[.073,-.075]]) {
        const r = Math.min(w*.049,d*.142);
        g.cyl(x*w,(y+dy)*h,d*.036,r,r,d*.692,'glass',8,quarter);
        g.cyl(x*w,(y+dy)*h,d*.425,r*.414,r*.414,d*.149,'gold',8,quarter);
      }
    }
  }

  function clothTable() {
    corners(.424,.383,(x,z) => b(x,.445,z,.047,.89,.068,'wood'));
    b(0,.932,0,.988,.136,.991,'paper');
    for (const i of sides) {
      b(0,.672,i*.481,.996,.438,.035,'paper',-i*.059);
      b(i*.484,.681,0,.024,.41,.946,'paper',0,0,i*.061);
      for (let j=-3;j<=3;j++) b(j*.134,.694,i*.497,.013,.465,.013,'plaster',-i*.073,0,.081*i*j);
    }
    const r = Math.min(w*.205,d*.312);
    g.cyl(0,h+.032,0,r,r*.719,.064,'plaster',24);
    g.cyl(0,h+.062,0,r*.785,r*.823,.012,'paper',24);
    for (const i of sides) {
      g.box(i*r*1.239,h+.023,.083,.073,.043,r*1.243,'dark');
      if (i===1) g.box(i*r*1.239-.033,h+.028,-r*.617,.131,.027,r*.582,'steel');
      else {
        g.box(i*r*1.239,h+.03,-r*.481,.175,.026,.073,'steel');
        for (let j=-1;j<=1;j++) g.box(i*r*1.239+j*.065,h+.031,-r*.684,.033,.029,r*.39,'steel');
      }
    }
  }

  function truck() {
    // Open cold-chain body: no decorative flat back plane hiding cargo.
    b(0,.231,0,.955,.108,.966,'dark');
    b(0,.283,.075,.975,.05,.844,'plaster');
    b(0,.965,.077,.995,.07,.835,'steel');
    b(0,.606,-.333,.958,.663,.026,'dark');
    for (const i of sides) {
      b(i*.476,.614,.078,.044,.652,.829,'steel');
      b(i*.464,.617,.483,.068,.657,.03,'paper');
      b(i*.355,.224,.491,.163,.058,.017,'red');
      for (const z of [-.318,.26,.404]) {
        g.cyl(i*w*.391,h*.127,z*d,.127*h,.127*h,w*.143,'ink',14,0,0,quarter);
        g.cyl(i*w*.468,h*.127,z*d,.062*h,.062*h,w*.019,'steel',10,0,0,quarter);
      }
    }
    b(0,.159,.469,.992,.047,.059,'steel');
    b(0,.222,.494,.19,.056,.009,'gold');
    // The cab faces the exterior shutter. Keep the lights, grille and
    // windscreen inside the same 5.16 m loading envelope as the chassis.
    b(0,.49,-.4,.945,.524,.152,'paper');
    b(0,.58,-.479,.87,.253,.012,'ink');
    for (const i of sides) {
      b(i*.211,.58,-.485,.4,.219,.004,'glass');
      b(i*.475,.58,-.397,.006,.204,.106,'glass');
      line([i*.335,.474,-.49],[i*.078,.532,-.49],.024,'ink');
      b(i*.356,.327,-.481,.174,.091,.014,'ink');
      b(i*.336,.327,-.489,.119,.064,.01,'light');
      b(i*.411,.327,-.489,.027,.064,.01,'gold');
    }
    b(0,.336,-.48,.48,.136,.012,'dark');
    for(let i=0;i<4;i++)b(0,.29+i*.029,-.488,.442,.01,.006,'steel');
    b(0,.207,-.481,.982,.087,.032,'steel');
    b(0,.224,-.494,.19,.056,.01,'gold');
    b(0,.848,-.423,.783,.181,.142,'steel');
    for(let i=0;i<4;i++)b(0,.8+i*.029,-.496,.655,.012,.005,'dark');
    for (const i of sides) packingCase(i*.216,.308,.31,.412,.183,.257,false);
    packingCase(.218,.491,.151,.36,.172,.408,true);
    packingCase(-.198,.308,-.126,.39,.424,.374,true);
    for (const x of [-.325,-.21,-.091]) g.cyl(x*w,.507*h,.332*d,.117,.165,.167,'gold',7);
  }

  function streetlight() {
    const r = w*.068;
    g.cyl(0,.44*h,-.352*d,r,r*1.36,.88*h,'dark',10);
    g.cyl(0,.063*h,-.352*d,r*1.78,r*2.76,.126*h,'steel',10);
    line([0,.87,-.352],[0,.977,-.194],r*2,'dark');
    line([0,.977,-.204],[0,.977,.237],r*2,'dark');
    line([0,.977,.237],[0,.91,.237],r*2,'dark');
    g.cyl(0,.907*h,.237*d,.123*w,.474*w,.066*h,'steel',16);
    g.cyl(0,.844*h,.237*d,.177*w,.106*w,.062*h,'light',12);
  }

  switch (type) {
    case 'rack': return shelving();
    case 'crate': return crate();
    case 'table':
    case 'duelTable': return cardTable();
    case 'chair': return chair();
    case 'chips': return chips();
    case 'notice': return notice();
    case 'cage': return cage();
    case 'beacon': return lamp(true);
    case 'pendant': return lamp(false);
    case 'grate': return grate();
    case 'stove': return stove();
    case 'hood': return hood();
    case 'juicer': return juicer();
    case 'conveyor': return conveyor();
    case 'slicer': return slicer();
    case 'fryer': return fryer();
    case 'wine': return wine();
    case 'clothTable': return clothTable();
    case 'truck': return truck();
    case 'streetlight': return streetlight();
    case 'barrel': {
      const r = Math.min(w,d)*.475;
      disk(.5,r,r,1,'steel',16);
      for (const y of [.025,.29,.71,.975]) disk(y,r*1.047,r*1.047,.05,'dark',16);
      break;
    }
    case 'pipe': {
      const r = Math.min(h,d)*.409;
      g.cyl(0,h/2,0,r,r,w,'steel',10,0,0,quarter);
      for (const i of sides) g.cyl(i*.441*w,h/2,0,r*1.204,r*1.204,.062*w,'dark',10,0,0,quarter);
      break;
    }
    case 'sack': {
      const r = Math.min(w,d)*.487;
      disk(.142,r,r*.731,.284,'wood',8);
      disk(.468,r*.812,r,.37,'plaster',8);
      disk(.746,r*.269,r*.812,.186,'plaster',8);
      disk(.84,r*.278,r*.278,.064,'dark',8);
      disk(.935,r*.49,r*.228,.13,'paper',8);
      b(.017,.426,.426,.315,.161,.033,'red',-.18,0,-.083);
      break;
    }
    default: throw new Error('Unknown prop module: '+type);
  }
}
