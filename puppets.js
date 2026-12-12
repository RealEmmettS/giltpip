// Positions, pivots and lengths are measured in the original painted pose.
// Each extracted crop has a 300-unit width and square pixels in its local SVG.
window.createScenePuppets = function createScenePuppets(materials) {
  const ns = "http://www.w3.org/2000/svg";
  const actors = {}, stages = [];
  const rad = Math.PI / 180, deg = 1 / rad;
  const limit = (x, a, b) => Math.min(b, Math.max(a, x));
  const rotate = (node, a, [x,y]) => node.setAttribute("transform", `rotate(${a.toFixed(3)} ${x} ${y})`);
  const point = ([x,y], [ox,oy], angle, dx=0, dy=0) => {
    const c=Math.cos(angle*rad), s=Math.sin(angle*rad);
    return [ox+dx+(x-ox)*c-(y-oy)*s, oy+dy+(x-ox)*s+(y-oy)*c];
  };
  function ease(t,a,b) { const x=limit((t-a)/(b-a),0,1); return x*x*(3-2*x); }
  function phrase(t, keys) {
    let i=1;
    while(i<keys.length-1 && t>keys[i][0])i++;
    const [a,x]=keys[i-1], [b,y]=keys[i];
    return x+(y-x)*ease(t,a,b);
  }
  const phase = (q,time,cycles,period,offset=0) => (q*cycles+time/period+offset)%1;
  function svg(tag,parent,attrs={}) {
    const el=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    parent.append(el);return el;
  }
  function mount(selector, names, workshop=false) {
    const poster=document.querySelector(selector);
    const miniature=poster.namespaceURI===ns;
    const host=miniature?document.createElementNS(ns,"g"):document.createElement("span");
    host.setAttribute("class",((poster.getAttribute("class")||"")+" puppet-stage").trim());
    host.dataset.puppet=names.join(" ");
    poster.replaceWith(host);host.append(poster);
    poster.setAttribute("class","puppet-poster");
    const [w,h]=materials[names[0]].canvas;
    const scene=svg("svg",host,{"class":"puppet-picture",viewBox:`0 0 ${w} ${h}`,
      preserveAspectRatio:workshop?"xMidYMid slice":"none","aria-hidden":"true",focusable:"false"});
    if(miniature)for(const key of ["x","y","width","height"])scene.setAttribute(key,poster.getAttribute(key));
    const record={host,scene,section:host.closest(".scene"),waiting:null};stages.push(record);
    if(workshop){
      svg("image",scene,{width:w,height:h,"data-paint":"workshop-ground"});
      scene.append(document.querySelector(".gilding-print"));
    }
    for(const name of names){
      const {box,parts}=materials[name];
      const group=svg("g",scene,{transform:`translate(${box[0]} ${box[1]}) scale(${(box[2]-box[0])/300})`,"data-actor":name});
      actors[name]={group,
        joint:(label,parent=group)=>svg("g",parent,{"data-joint":label}),
        image:(part,parent=group)=>{
          const [x,y,width,height]=parts[part];
          return svg("image",parent,{x,y,width,height,preserveAspectRatio:"none","data-paint":name+"-"+part});
        }};
    }
  }
  const paints=new WeakMap();
  function loadPaint(el){
    if(paints.has(el))return paints.get(el);
    const promise=new Promise((resolve,reject)=>{
      const listeners=new AbortController();
      el.addEventListener("load",()=>{listeners.abort();resolve();},{signal:listeners.signal});
      el.addEventListener("error",error=>{
        listeners.abort();paints.delete(el);el.removeAttribute("href");reject(error);
      },{signal:listeners.signal});
      el.setAttribute("href","assets/puppets/"+(el.dataset.source||el.dataset.paint+".webp"));
    });
    paints.set(el,promise);
    return promise;
  }
  function warm(section,notify) {
    return Promise.all(stages.filter(s=>s.section===section).map(s=>{
      if(s.waiting)return s.waiting;
      const images=[...s.scene.querySelectorAll("image[data-paint],image[data-source]")];
      s.waiting=Promise.all(images.map(loadPaint)).then(()=>{
        s.host.classList.add("rig-ready");notify();
      },()=>{s.waiting=null;});
      return s.waiting;
    }));
  }
  function limb(actor,prefix,shoulder,elbow,grip) {
    const upper=actor.joint(prefix+"-shoulder"), fore=actor.joint(prefix+"-elbow",upper);
    actor.image(prefix?prefix+"Upper":"upper",upper);
    // Forearm paints above its rounded upper-arm overlap.
    upper.append(fore);actor.image(prefix?prefix+"Fore":"fore",fore);
    const ux=elbow[0]-shoulder[0],uy=elbow[1]-shoulder[1];
    const vx=grip[0]-elbow[0],vy=grip[1]-elbow[1];
    const a=Math.hypot(ux,uy),b=Math.hypot(vx,vy),rest=Math.atan2(uy,ux);
    const bend=Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);
    function pose(lift,flex){rotate(upper,lift,shoulder);rotate(fore,flex,elbow);}
    function reach([x,y]){
      const dx=x-shoulder[0],dy=y-shoulder[1];
      const angle=Math.sign(bend)*Math.acos(limit((dx*dx+dy*dy-a*a-b*b)/(2*a*b),-1,1));
      const lift=Math.atan2(dy,dx)-Math.atan2(b*Math.sin(angle),a+b*Math.cos(angle))-rest;
      pose(lift*deg,(angle-bend)*deg);
      return (lift+angle-bend)*deg;
    }
    function reachOffset(target) {
      const dx=target[0]-shoulder[0],dy=target[1]-shoulder[1];
      const distance=Math.hypot(dx,dy);
      const excess=Math.max(0,distance-a-b+.03);
      return excess ? [-dx*excess/distance,-dy*excess/distance] : [0,0];
    }
    return {upper,fore,pose,reach,reachOffset};
  }
  // Solve to the wrist, then rotate the painted hand into the handle's angle.
  // Both the fingertip contact and the orientation of the palm stay registered.
  function grasp(actor,prefix,shoulder,elbow,wrist,grip){
    const arm=limb(actor,prefix,shoulder,elbow,wrist);
    const hand=actor.joint(prefix+"-wrist",arm.fore);
    actor.image(prefix+"Hand",hand);
    const socket=(target,angle)=>point(wrist,grip,angle,target[0]-grip[0],target[1]-grip[1]);
    return {
      offset:(target,angle)=>arm.reachOffset(socket(target,angle)),
      hold(target,angle){const foreAngle=arm.reach(socket(target,angle));rotate(hand,angle-foreAngle,wrist);}
    };
  }
  function screenPoint(node,xy){
    const matrix=node.getScreenCTM();
    return matrix?new DOMPoint(...xy).matrixTransform(matrix):new DOMPoint();
  }
  mount(".gardener-left",["waterer"]);mount(".gardener-right",["secateur"]);
  // The cut crosses the actual wood at (485,554) on the 1132px tree plate.
  const treeUnit=300/1132;
  materials["pruning-tree"]={canvas:[1132,1770],box:[0,0,1132,1770],parts:{
    stock:[0,0,300,1770*treeUnit],tip:[197,422,307,228].map(v=>v*treeUnit)
  }};
  mount(".topiary",["pruning-tree"]);mount(".pruner",["hedger"]);mount(".astronomer",["reader"]);
  mount(".tying-hand",["pinch"]);mount(".steady-hand",["brace"]);mount(".branch",["stock"]);
  mount(".canopy-left",["bough-l"]);mount(".canopy-right",["bough-r"]);
  mount(".scaffold > .scaffold-print",["gilder","mallet"],true);
  mount(".model-surveyor > image",["mini-ladder"]);mount(".model-mason > image",["mini-cloth"]);
  mount(".seedling",["sprout"]);

  const waterer=actors.waterer;waterer.image("body");
  const can=waterer.joint("can"),nearHold=[181,233],farHold=[249,237];
  waterer.image("can",can);
  const waterFar=grasp(waterer,"far",[169,178],[202.2,203.9],[224.3,219.6],farHold);
  const waterNear=grasp(waterer,"near",[99,84],[85.6,176.7],[150.6,222],nearHold);
  const pourBeats=[[0,0],[.10,0],[.30,.48],[.45,1],[.66,1],[.81,.30],[.93,0],[1,0]];
  function canPose(q,t){
    const f=phase(q,t,1.8,5.9),tip=phrase(f,pourBeats);
    const lift=phrase(f,[[0,0],[.10,0],[.28,1],[.73,.88],[.93,0],[1,0]]);
    // Lift under the bail, then lower the rose. The far hand supports the
    // weight so that neither wrist has to fold over the edge of the handle.
    const angle=26*tip;
    let dx=-5*lift,dy=-12*lift;
    const correction=waterFar.offset(point(farHold,nearHold,angle,dx,dy),angle);
    dx+=correction[0];dy+=correction[1];
    return {angle,dx,dy,tip};
  }
  const tender=actors.secateur,toolPin=[24.5,141.2];tender.image("body");
  const snipping=limb(tender,"clip",[121,172],[111.9,196.3],[68.75,177.55]);
  const clipWrist=tender.joint("clip-wrist",snipping.fore),clippers=tender.joint("tool",clipWrist);
  tender.image("stock",clippers);
  const spring=svg("path",clippers,{fill:"none",stroke:"#695032","stroke-width":2.2,"stroke-linecap":"round"});
  const blade=tender.image("blade",clippers);
  tender.image("clipHand",clipWrist);const clipThumb=tender.image("thumb",clipWrist);
  const offerFore=tender.joint("offering-elbow"),offerWrist=tender.joint("offering-wrist",offerFore);
  tender.image("palmFore",offerFore);offerFore.append(offerWrist);tender.image("palmHand",offerWrist);
  tender.image("cuffs");
  function tend(q,t){
    const {angle,dx,dy}=canPose(q,t);
    can.setAttribute("transform",`translate(${dx} ${dy}) rotate(${angle} ${nearHold.join(" ")})`);
    waterFar.hold(point(farHold,nearHold,angle,dx,dy),angle);
    waterNear.hold([nearHold[0]+dx,nearHold[1]+dy],angle);
    const f=phase(q,t,1.6,4.8,.10);
    const reach=phrase(f,[[0,0],[.16,0],[.37,1],[.64,1],[.90,0],[1,0]]);
    const cut=phrase(f,[[0,0],[.39,0],[.48,1],[.50,.86],[.58,1],[.69,0],[1,0]]);
    snipping.pose(8*reach,16*reach-3*cut);
    rotate(clipWrist,-12*reach+5*cut,[68.75,177.55]);
    const closing=25*cut;rotate(blade,closing,toolPin);
    const thumbPad=point([44,147],toolPin,closing);
    rotate(clipThumb,(Math.atan2(thumbPad[1]-165,thumbPad[0]-64)-Math.atan2(-18,-20))*deg,[64,165]);
    const bow=point([37.2,146.1],toolPin,closing);
    spring.setAttribute("d",`M28 154.6 Q${32-cut*3} ${154+cut} ${bow[0]} ${bow[1]}`);
    rotate(offerFore,8*reach-2*cut,[216,196]);rotate(offerWrist,7*reach-4*cut,[141.9,230.35]);
  }
  const hedger=actors.hedger,pin=[261,69],leftGrip=[201,155],rightGrip=[260,158];
  const farJaw=hedger.image("jawFar"),nearJaw=hedger.image("jawNear");
  const farShear=grasp(hedger,"far",[108,260],[153,216],[176.6,177.6],leftGrip);
  hedger.image("body");
  const nearShear=grasp(hedger,"near",[187,269],[225.4,244.6],[249.9,182.6],rightGrip);
  const prunedTree=actors["pruning-tree"];prunedTree.image("stock");
  const tipJoint=prunedTree.joint("cut-end"),cutEnd=[485*treeUnit,554*treeUnit];
  const tip=prunedTree.image("tip",tipJoint);
  tip.id="cut-sprig";
  // The incoming canopy is masked separately. Carry the very same crop on
  // the near side of that mask, with the branch's screen scale at release.
  const cutting=svg("svg",document.querySelector("#journey"),{class:"cutting","aria-hidden":"true",focusable:"false"});
  const looseTip=svg("use",cutting,{href:"#cut-sprig"});
  function prune(q,crossing){
    const bite=phrase(q,[[0,0],[.16,0],[.31,-.21],[.41,.13],[.48,1],[.54,.96],[.63,1],[.82,.22],[1,.18]]);
    const rest=ease(q,.59,.94);
    let dx=-9*rest,dy=18*rest;
    const a=-17*bite+3*rest,b=13*bite+3*rest;
    // Both grips belong to a single rigid tool. Bring the pin within reach
    // before solving the arms, including at the instant the blades meet.
    for(const [arm,grip,angle] of [[farShear,leftGrip,a],[nearShear,rightGrip,b]]){
      const [x,y]=arm.offset(point(grip,pin,angle,dx,dy),angle);dx+=x;dy+=y;
    }
    for(const [jaw,angle] of [[farJaw,a],[nearJaw,b]])jaw.setAttribute("transform",`translate(${dx} ${dy}) rotate(${angle} 261 69)`);
    farShear.hold(point(leftGrip,pin,a,dx,dy),a);nearShear.hold(point(rightGrip,pin,b,dx,dy),b);
    // Both painted cutting edges cross this fibre at .462 of the passage.
    const release=.462,drop=limit((q-release)/.324,0,1),swing=ease(q,release,.54);
    tipJoint.style.opacity=crossing?0:1;
    tipJoint.setAttribute("transform",`translate(${-38*drop} ${88*drop*drop}) rotate(${-12*swing-68*drop} ${cutEnd.join(" ")})`);
  }
  const reader=actors.reader;
  const pointingWrist=[223.2,39.2];
  const pointing=limb(reader,"",[163,92],[203,68],pointingWrist);
  const pointHand=reader.joint("point-wrist",pointing.fore);reader.image("Hand",pointHand);
  // The upper arm is beneath the stationary sleeve. This socket cuts away the
  // hidden edge of the extraction when her shoulder turns above the collar.
  const cuff=svg("clipPath",svg("defs",reader.group),{id:"reader-cuff"});
  svg("path",cuff,{d:"M125 -60H370V230H176V113Q182 95 177 76L165 63L144 59H125Z"});
  const socket=reader.joint("sleeve-opening");socket.setAttribute("clip-path","url(#reader-cuff)");
  socket.append(pointing.upper);
  const head=reader.image("head");reader.image("body");
  const chart=document.querySelector(".sky-chart"),stars=[...chart.querySelectorAll(".chart-lights use")];
  function pointStars(q,t){
    const progress=(ease(q,.13,.79)*5+t*.17)%stars.length;
    const a=Math.floor(progress),b=(a+1)%stars.length,blend=ease(progress-a,.44,.91);
    const xy=(star,axis)=>Number(star.getAttribute(axis));
    // Gather at the lowest point, then sweep up the right edge to the stem.
    // Ease out of the idle cycle so the release is a single scroll pose.
    const gather=ease(q,.68,.744),sweep=ease(q,.744,.848);
    const local=["x","y"].map(axis=>{
      const idle=xy(stars[a],axis)*(1-blend)+xy(stars[b],axis)*blend;
      const aim=xy(stars[5],axis)*(1-sweep)+xy(stars[1],axis)*sweep;
      return idle*(1-gather)+gather*(aim+(axis==="x"?32*Math.sin(Math.PI*sweep):0));
    });
    const star=screenPoint(chart,local),matrix=reader.group.getScreenCTM();
    if(!matrix||!matrix.a||!matrix.d)return;
    const aim=star.matrixTransform(matrix.inverse());
    const bearing=Math.atan2(aim.y-92,aim.x-163)*deg;
    const shoulder=limit(bearing+49,-28,64);
    const lift=ease(q,.06,.33);
    const fold=8*Math.sin(blend*Math.PI)*(1-gather)+5*Math.sin(Math.PI*sweep);
    const humerus=14*(1-lift)+shoulder*.86+fold;
    const forearm=3*(1-lift)+shoulder*.14-fold*1.7;
    pointing.pose(humerus,forearm);
    const wristWorld=point(point(pointingWrist,[203,68],forearm),[163,92],humerus);
    const sight=Math.atan2(aim.y-wristWorld[1],aim.x-wristWorld[0])*deg;
    rotate(pointHand,limit(sight+59-humerus-forearm,-18,21)*lift,pointingWrist);
    rotate(head,limit(shoulder*.12,-4,7),[126,76]);
    for(let i=0;i<stars.length;i++){
      const idle=i===a?1-.42*blend:i===b?.58+.42*blend:.48;
      const wake=i===5?1:.48+.52*ease(xy(stars[i],"y")-local[1],-24,8);
      stars[i].style.opacity=String(idle*(1-gather)+gather*Math.max(wake,ease(q,.795,.826)));
    }
  }
  const pinch=actors.pinch,brace=actors.brace,stock=actors.stock;
  stock.image("body");const scion=stock.image("scion");
  const graftLeaves=[stock.image("leafFan"),stock.image("leafDrop")];
  const wristA=pinch.joint("wrist"),wristB=brace.joint("wrist");
  pinch.image("palm",wristA);const index=pinch.image("index",wristA);const stringA=pinch.joint("upper-grip",wristA);
  const tailA=pinch.image("thread",stringA);pinch.image("thumb",stringA);
  pinch.image("cuff");
  brace.image("palm",wristB);const stringB=brace.joint("lower-grip",wristB),tailB=brace.image("thread",stringB);brace.image("thumb",stringB);
  brace.image("cuff");
  const binding=document.querySelector(".graft");
  const lashing=svg("svg",binding,{"class":"graft-lashing",viewBox:"0 0 1770 949",preserveAspectRatio:"none","aria-hidden":"true"});
  binding.insertBefore(lashing,document.querySelector(".steady-hand"));
  const cords=[0,1].map(()=>[svg("path",lashing,{"class":"cord-shadow"}),svg("path",lashing,{"class":"cord-ridge"})]);
  function graft(q){
    const tighten=ease(q,.36,.68),letGo=ease(q,.70,.91);
    const turn=phrase(q,[[0,0],[.15,0],[.35,-.28],[.43,-.28],[.64,1],[.72,.84],[.9,0],[1,0]]);
    rotate(wristA,4.7*turn,[190,92]);rotate(wristB,-3.1*turn,[169,96]);
    rotate(index,12*(1-ease(q,.12,.36))-14*letGo,[92,50]);
    rotate(stringA,-8*(1-tighten)+16*letGo,[124,81]);
    rotate(stringB,10*(1-tighten)-17*letGo,[119,54]);
    rotate(tailA,-7+13*tighten,[17,129]);rotate(tailB,5-12*tighten,[24,18]);
    const recoil=phrase(q,[[0,0],[.41,0],[.61,1],[.68,.8],[.76,-.32],[.84,.14],[.94,0],[1,0]]);
    rotate(scion,3.8*tighten-2.3*letGo,[156,74]);
    rotate(graftLeaves[0],7*recoil,[64,41]);rotate(graftLeaves[1],-4.5*recoil,[61,41]);
    const opacity=ease(q,.12,.33)*(1-ease(q,.68,.84));
    lashing.style.opacity=String(opacity);if(!opacity)return;
    const inverse=lashing.getScreenCTM()?.inverse();if(!inverse)return;
    for(const [i,node,end,knot] of [[0,stringA,[17,129],[165,75]],[1,stringB,[24,18],[158,90]]]){
      const tip=screenPoint(node,end).matrixTransform(inverse);
      const anchor=screenPoint(stock.group,knot).matrixTransform(inverse);
      const sag=(1-tighten)*(i?43:35)+3;
      const path=`M${tip.x} ${tip.y} Q${(tip.x+anchor.x)/2} ${(tip.y+anchor.y)/2+sag} ${anchor.x} ${anchor.y}`;
      for(const stroke of cords[i])stroke.setAttribute("d",path);
    }
  }
  const sprays=["bough-l","bough-r"].map((name,i)=>{
    const actor=actors[name];actor.image("body");const branch=actor.joint("hanging-branch");actor.image("branch",branch);
    const anchors=i?[[210,56],[236,125],[254,142]]:[[78,49],[49.5,70],[40,176]];
    const pears=anchors.map((anchor,j)=>({anchor,node:actor.image("pear"+j,j>=(i?1:2)?branch:actor.group)}));
    return {branch,pears,hinge:i?[246,130]:[45,130]};
  });
  const leader=document.querySelector(".leader");
  const tags=Array.from(document.querySelectorAll(".faq-cards article"),(card,i)=>{
    const link=svg("g",leader),side=i%2,pear=sprays[side].pears[Math.floor(i/2)];
    return {card,side,pear,link,path:svg("path",link),dot:svg("circle",link,{r:2.5}),
      spark:svg("use",link,{href:"#chart-star",stroke:"none",color:"#ffe6ab"})};
  });
  const brush=.052;
  function carrySprig(q) {
    const matrix=tipJoint.getScreenCTM();
    if(!matrix)return;
    const start=new DOMPoint(...cutEnd).matrixTransform(matrix);
    // Broad leaf on the inside edge of the right bough, below the two pears.
    const leaf=screenPoint(sprays[1].branch,[199,225]);
    const meet=ease(q,0,brush), fall=ease(q,brush,.106);
    const x=start.x+(leaf.x-start.x)*meet-48*fall;
    const y=start.y+(leaf.y-start.y)*meet+innerHeight*.67*fall*fall;
    const scale=Math.hypot(matrix.a,matrix.b);
    const angle=Math.atan2(matrix.b,matrix.a)*deg-30*meet-126*fall;
    looseTip.setAttribute("transform",`translate(${x} ${y}) rotate(${angle}) scale(${scale}) translate(${-cutEnd[0]} ${-cutEnd[1]})`);
    looseTip.style.opacity=1-ease(q,.082,.105);
  }
  function canopy(q,t,crossing,travel){
    sprays.forEach(({branch,pears,hinge},side)=>{
      const direction=side?1:-1;
      const age=q-brush-(side?0:.045);
      const settle=phrase(age,[[0,0],[.026,-6.5],[.069,3.1],[.106,-1.25],[.164,0]]);
      const gust=phrase(phase(0,t,0,8.3,side*.2),[[0,0],[.30,0],[.44,1],[.67,-.48],[.79,.18],[.94,0],[1,0]]);
      const sways=pears.map((_,i)=>{
        let swing=0;
        for(let k=0;k<5;k++){
          const age=travel-k+.33-i*.038;
          if(age>0)swing+=Math.sin(age*7.7)*Math.exp(-age*3.2)*(side===k%2&&i===Math.floor(k/2)?14:3);
        }
        const delay=side?(2-i)*.009:(2-i)*.014;
        const echo=phrase(age-delay,[[0,0],[.03,1],[.074,-.5],[.114,.18],[.163,0]]);
        return swing+(2.4-i*.37)*gust+echo*(!side&&i===0?10:5);
      });
      rotate(branch,direction*(settle+sways[2]*.44),hinge);
      pears.forEach(({node,anchor},i)=>rotate(node,direction*sways[i],anchor));
    });
    if(crossing)carrySprig(q);
    if(q<.14||q>.78||leader.style.visibility==="hidden")return;
    tags.forEach(({card,side,pear,link,path,dot,spark},i)=>{
      const strength=card.style.visibility==="hidden"?0:(1-ease(Math.abs(travel-i),.17,1.08))*ease(q,.14,.21)*(1-ease(q,.73,.78));
      link.style.opacity=String(strength);
      if(strength<.002)return;
      const tip=screenPoint(pear.node,[pear.anchor[0],pear.anchor[1]+28]);
      const bounds=card.getBoundingClientRect(),end=side?bounds.right:bounds.left,y=bounds.top+bounds.height*.18;
      path.setAttribute("d",`M${tip.x} ${tip.y} Q${(end+tip.x)/2} ${tip.y} ${end} ${y}`);
      dot.setAttribute("cx",end);dot.setAttribute("cy",y);
      // A bead runs down the same quadratic as the question comes into focus.
      const run=i===0?ease(q,.18,.285):ease(travel-i,-.83,-.026);
      const flash=Math.sin(Math.PI*run);
      spark.setAttribute("transform",`translate(${tip.x+(end-tip.x)*run} ${tip.y+(y-tip.y)*run*run}) scale(${1.6*flash})`);
    });
  }
  const gild=actors.gilder,hammer=actors.mallet;
  const rubbedGold=gild.joint("worked-leaf");
  const glint=svg("path",rubbedGold,{fill:"none",stroke:"#f9dfa3","stroke-width":2.1,"stroke-linecap":"round"});
  const burnish=limb(gild,"high",[146,104],[124,115],[65,107]);
  const leafHand=limb(gild,"low",[178,142],[162,161],[113,189]);
  const imprint=hammer.joint("imprint");
  svg("path",imprint,{d:"M-10 -2 Q-4 -6 6 -3 L9 0 L3 4 L-6 3Z",fill:"#fff4c4"});
  svg("path",imprint,{d:"M-8 1 Q-3 5 4 3",stroke:"#ae7228","stroke-width":1.3,fill:"none"});
  const foil=hammer.joint("loose-gold");
  svg("path",foil,{d:"M-7 -3 L-2 -4 L1 -2 L5 -4 L7 2 L1 4 L-5 2Z",fill:"#d19638"});
  svg("path",foil,{d:"M-7 -3 L-2 -4 L1 -2 L5 -4 L3 1 L-5 2Z",fill:"#fff2ad"});
  const tap=hammer.joint("hammer-elbow");
  hammer.image("highFore",tap);
  const braceTool=limb(hammer,"low",[132,180],[109,202],[77,232]);
  function toolWrist(actor,arm,name) {
    const fore=arm.querySelector("image");
    fore.dataset.source=name+"-forearm.webp";
    const wrist=actor.joint("tool-wrist",arm);
    actor.image("highFore",wrist).dataset.source=name+"-tool-hand.webp";
    return wrist;
  }
  const brushWrist=toolWrist(gild,burnish.fore,"gilder"),malletWrist=toolWrist(hammer,tap,"mallet");
  for(const actor of [gild,hammer]){
    for(const paint of actor.group.querySelectorAll("image")){
      const ink=paint.cloneNode(false);
      const source=paint.dataset.source||paint.dataset.paint+".webp";
      ink.dataset.source=source.replace(".webp","-ink.webp");
      ink.setAttribute("class",actor.group.dataset.actor+"-engraving");
      paint.after(ink);
    }
  }
  function trowelContact(amount) {
    const tip=point([27,96],[94,105],-8*amount);
    return point(point(tip,[124,115],25*amount),[146,104],-9*amount);
  }
  // The lower end of the mallet head at the first stroke's deepest point.
  // Leave the imprint on the plate instead of taking it back up with the hand.
  const flickBeats=[[0,0],[.28,2],[.40,12],[.46,-8],[.55,2],[.59,-3],[.77,0],[1,0]];
  const contact=.445;
  const strike=point(point([55,183],[104,176],phrase(contact,flickBeats)),[123,172],-12);
  imprint.setAttribute("opacity",0);
  foil.setAttribute("opacity",0);
  imprint.setAttribute("transform","translate("+strike.join(" ")+") rotate(12)");
  function shedLeaf(beat,q) {
    const age=limit((beat-contact)/.49,0,1);
    const gilded=ease(q,.49,.548)*(1-ease(q,.623,.65));
    imprint.style.opacity=.75*gilded*ease(age,0,.04)*(1-ease(age,.1,.54));
    foil.style.opacity=gilded*ease(age,0,.065)*(1-ease(age,.7,1));
    if(!gilded||age<=0||age>=1)return;
    const x=strike[0]-49*(1-Math.exp(-5*age))+8*Math.sin(12*age);
    const y=strike[1]+107*age*age-22*Math.sin(Math.PI*age);
    foil.setAttribute("transform",`translate(${x} ${y}) rotate(${-64*age+46*Math.sin(9*age)}) scale(1 ${Math.cos(12*age)})`);
  }
  function workshop(q,t){
    const f=phase(q,t,3.3,3.4),rub=phrase(f,[[0,0],[.12,0],[.42,1],[.49,.98],[.73,-.14],[.84,0],[1,0]]);
    burnish.pose(-9*rub,25*rub);leafHand.pose(4*rub,11*rub);
    rotate(brushWrist,-8*rub,[94,105]);
    const start=trowelContact(Math.max(0,rub-.33)),end=trowelContact(rub);
    glint.setAttribute("d",`M${start[0]} ${start[1]} L${end[0]} ${end[1]}`);
    glint.style.opacity=.34*ease(f,.14,.24)*(1-ease(f,.45,.67));
    const beat=phase(q,t,4.7,2.3,.21);
    const stroke=phrase(beat,[[0,0],[.22,19],[.38,23],[.445,-12],[.51,1],[.58,-6],[.74,2],[1,0]]);
    rotate(tap,stroke,[123,172]);braceTool.pose(2*stroke/23,-4*stroke/23);
    const flick=phrase(beat,flickBeats);
    rotate(malletWrist,flick,[104,176]);
    shedLeaf(beat,q);
  }
  const ladder=actors["mini-ladder"],mason=actors["mini-cloth"];
  ladder.image("body");const bucket=ladder.image("bucket"),climb=limb(ladder,"",[151,106],[200,99],[252,34]);
  mason.image("body");const buff=limb(mason,"",[148,110],[105,132],[42,75]);
  const miniBeats=[[0,0],[.14,0],[.43,1],[.57,.9],[.84,0],[1,0]];
  // The two artisans hold the pose engraved on the architect's sheet
  // until the ink has lifted from their hands and the bucket.
  const engravedPhase=.5074,engravedWipe=phrase(engravedPhase,miniBeats);
  function miniature(q,t,moving){
    const f=phase(q,t,2,3.7);
    const wipe=engravedWipe+(phrase(f,miniBeats)-engravedWipe)*moving;
    climb.pose(7*wipe,18*wipe);buff.pose(-12*wipe,20*wipe);
    const engravedBucket=Math.sin(engravedPhase*2*Math.PI);
    rotate(bucket,4*(engravedBucket+(Math.sin(f*2*Math.PI)-engravedBucket)*moving),[256,270]);
  }
  const sprout=actors.sprout;
  const germMask=svg("defs",sprout.group);
  const contrast=svg("filter",germMask,{id:"growth-threshold",x:"0",y:"0",width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
  const transfer=svg("feComponentTransfer",contrast);
  const threshold=svg("feFuncA",transfer,{type:"linear",slope:19,intercept:-19});
  const growthMask=svg("mask",germMask,{id:"germinating-tissue",maskUnits:"userSpaceOnUse",x:0,y:0,width:300,height:747});
  svg("image",growthMask,{width:300,height:747,filter:"url(#growth-threshold)","data-source":"sprout-arrival.png"});
  const plant=sprout.image("stemRoots");plant.setAttribute("mask","url(#germinating-tissue)");
  sprout.image("seed");
  const buds=[["a",[145,163],-48],["b",[151,119],-29],["c",[155,212],39],["d",[146,100],24]]
    .map(([name,pivot,angle])=>{
      const node=sprout.image("leaf-"+name);node.setAttribute("mask","url(#germinating-tissue)");
      return {node,pivot,angle};
    });
  function germinate(growth){
    threshold.setAttribute("intercept",String(19*(growth*1.06-1)));
    buds.forEach(({node,pivot,angle},i)=>rotate(node,angle*(1-ease(growth,.38+i*.05,.80+i*.055)),pivot));
  }

  function shower(ctx,q,t,w,h,tree) {
    ctx.clearRect(0,0,w,h);
    const matrix=waterer.group.getScreenCTM();
    if(!matrix||!waterer.group.closest(".rig-ready"))return;
    const bed=tree.getBoundingClientRect(),landX=bed.left+.495*bed.width,landY=bed.top+.992*bed.height;
    const admission=ease(q,.22,.46);if(!admission)return;
    ctx.lineCap="round";ctx.lineJoin="round";
    const clearance=Math.min(w,h)*.001;
    function trajectory(pose,hole,age) {
      const local=point([295.2+(hole-1.5)*.55,296.8+(hole-1.5)*3.4],nearHold,pose.angle,pose.dx,pose.dy);
      const x=matrix.a*local[0]+matrix.c*local[1]+matrix.e;
      const y=matrix.b*local[0]+matrix.d*local[1]+matrix.f;
      const dx=landX-x+(hole-1.5)*bed.width*.017;
      const vy=Math.min(dx*Math.tan((pose.angle-23)*rad),landY-y-clearance);
      return [x+age*dx,y+age*vy+age*age*(landY-y-vy)];
    }
    function stream(pose,hole,age){
      const thread=trajectory(pose,hole,age),join=ease(age,.08,.43);
      if(!join)return thread;
      const mid=trajectory(pose,1.5,age),ahead=trajectory(pose,1.5,age+.001);
      const dx=ahead[0]-mid[0],dy=ahead[1]-mid[1],length=Math.hypot(dx,dy)||1;
      const impact=ease(age,.94,1);
      const nx=-dy/length*(1-impact)-impact,ny=dx/length*(1-impact);
      const ripple=1+.065*Math.sin(21*age-t*8)+.035*Math.sin(37*age-t*12);
      const width=Math.max(1.15,w*.0025)*(1.13-age*.23)*ripple;
      const offset=(hole-1.5)/1.5*width;
      return [thread[0]+join*(mid[0]+nx*offset-thread[0]),thread[1]+join*(mid[1]+ny*offset-thread[1])];
    }
    // Trace each piece of water back to the pose that launched it. The end
    // of the pour keeps falling after the can has already started to level.
    const flight=.85,cycle=5.9;
    const atAge=age=>canPose(q,t-age*flight+cycle);
    const slices=24,samples=[];
    for(let i=0;i<=slices;i++){
      const age=i/slices,pose=atAge(age);
      samples.push({age,pressure:ease(pose.tip,.43,.84),jets:[0,1,2,3].map(hole=>stream(pose,hole,age))});
    }
    const first=samples[0].jets[1],last=samples[slices].jets[1];
    function pigment(rgb,opacity){
      const gradient=ctx.createLinearGradient(...first,...last);
      for(const sample of samples){
        const alpha=admission*sample.pressure*opacity(sample.age);
        gradient.addColorStop(sample.age,`rgba(${rgb},${alpha})`);
      }
      return gradient;
    }
    // At the rose, four fine threads are individually visible. Farther
    // down, the aerated water catches light across the width of the fan.
    if(samples.some(s=>s.pressure>.01)){
      ctx.beginPath();ctx.moveTo(...samples[0].jets[0]);
      for(const s of samples)ctx.lineTo(...s.jets[0]);
      for(let i=slices;i>=0;i--)ctx.lineTo(...samples[i].jets[3]);
      ctx.closePath();
      ctx.fillStyle=pigment("186,215,216",age=>.72*ease(age,.06,.29));ctx.fill();
      for(let hole=0;hole<4;hole++){
        ctx.beginPath();ctx.moveTo(...samples[0].jets[hole]);
        for(const s of samples)ctx.lineTo(...s.jets[hole]);
        const lit=hole===0||hole===2;
        ctx.lineWidth=Math.max(lit?.86:.68,w*(lit?.0011:.00081));
        ctx.strokeStyle=pigment(lit?"251,242,211":"179,206,215",age=>{
          const sheen=(1+Math.sin(23*age-t*8+hole*2))*.5;
          return (lit?.72:.55)*(1-ease(age,.10,.44)*(.80-.55*sheen));
        });
        ctx.stroke();
      }
    }
    ctx.fillStyle="#f7edcf";
    for(let hole=0;hole<4;hole++){
      for(let row=0;row<17;row++){
        const spacing=.21*Math.sin(7.2*row+2.3*hole);
        const age=((row+spacing)/17+t*1.17+q*3+hole*.014)%1,pose=atAge(age);
        const flow=ease(pose.tip,.18,.48)*(1-ease(pose.tip,.48,.83))*admission;
        if(flow<.025)continue;
        const [x,y]=stream(pose,hole,age);
        ctx.globalAlpha=flow*(.67+.18*(row%3)/2);
        ctx.beginPath();ctx.arc(x,y,Math.max(.73,w*.00074)*(1+.34*age),0,Math.PI*2);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  }
  return {warm,graft,prune,canopy,pointStars,tend,workshop,miniature,germinate,shower};
};
