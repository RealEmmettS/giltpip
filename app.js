(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const html = document.documentElement;
  const params = new URLSearchParams(location.search);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const screenshot = params.has("screenshot");
  const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
  const between = (n, a, b) => clamp((n - a) / (b - a));
  const smooth = n => n * n * (3 - 2 * n);
  const sections = $$(".scene");
  const nodes = Object.fromEntries(sections.map(section => [section.id, section]));
  history.scrollRestoration="manual";
  const rail = $$(".rail li");
  const articles = $$(".work-notes article");
  const cards = $$(".faq-cards article");
  const controls = $$(".faq-controls button");
  const puppets=window.createScenePuppets(window.GiltpipPuppets);
  const artData=window.GiltpipArt;
  const water=$(".water"), waterContext=water.getContext("2d");
  const readMedia = new Map();
  const warmSections = new Set();
  const layerDecodes=new WeakMap();
  // Successive intervals overlap just long enough to expose the next scene through a wipe.
  const intervals = [
    [0,.042], [.033,.091], [.082,.159], [.128,.204], [.174,.394],
    [.324,.527], [.508,.606], [.585,.783], [.765,.922], [.895,1]
  ];
  const stops = {top:0, model:.059, harvest:.116, share:.166, work:.220,
    terms:.475, fit:.565, questions:.641, apply:.846, end:.984};
  const chapterStart = [.033,.201,.391,.600];
  const questionStops = [.643,.667,.691,.715,.739];
  const questionPosition=p=>clamp((p-questionStops[0])/(questionStops[1]-questionStops[0]),0,questionStops.length-1);
  const playback=window.createPlayback($(".play"),questionStops,requestRender);
  let reduced, frame = 0, progress = 0, viewW = 0, viewH = 0, maxScroll = 1;
  let mx = 0, my = 0, pointerX = 0, pointerY = 0;
  let lastScene = -1, lastQuestion = 0, focusDestination = null;
  let lastTick=0, forcePosition=true, paintDirty=true;
  let poseTime=0, poseTimestamp, coverPainted, coverStart=0;
  const idleScenes=new Set([0,4,5,7,8,9]);
  const onUpperScaffold=p=>p>.195&&p<.318;
  const hasIdleMotion=(scene,p)=>idleScenes.has(scene)&&(scene!==4||onUpperScaffold(p));
  function animationTime(now){
    if(screenshot)return 0;
    if(poseTimestamp!==undefined)poseTime+=clamp((now-poseTimestamp)/1000,0,.035);
    poseTimestamp=now;
    return poseTime;
  }
  let sceneMap = [], themeKey = "";
  const chartPath=$(".chart-pear path"), chartRings=$(".chart-rings"), chartLights=$(".chart-lights");
  const coverRig=$(".monument-rig"), poseCover=window.createCoverActors(coverRig,artData.cover);
  const grip=$(".grip-carrier"), gripFingers=$(".grip-fingers");
  const gripTip=$(".grip-tip"), gripThumb=$(".grip-thumb"), carriedPear=$(".carried-pear");
  const handles = {};
  for (const name of ["monument","cover-cloud","graft","picking","near-leaves","scaffold","pruning","canopy-left","canopy-right","astronomer","sapling","gardener-left","gardener-right","final-cloud"]) {
    handles[name] = $("." + name);
  }
  const orchards = $$(".orchard");
  const workMeter = $(".work-meter span");
  const cardCount = $(".faq-controls output");
  const rigs = {
    binding: $(".graft"),plucking: $(".picking"),snip: $(".pruning"),ripen: $(".sapling")
  };
  const tyingHand=$(".tying-hand"),steadyHand=$(".steady-hand");
  const palm=$(".picking-arm"),pickedFruit=$(".picked-fruit"),pip=$(".pip"),seedling=$(".seedling");
  const bough=$(".bearing-bough"),spur=$(".bearing-spur");
  const germination=$(".germination"),leafBlade=$("#workshop-leaf-blade");
  let plantUnit=1;
  const wheel=$(".wheel-rotor"),load=$(".hoist-load"),hoist=$(".hoist"),folio=$(".folio");
  const camera=$(".work-camera"),scaffoldWindow=$(".scaffold-window");
  const architect=$(".architect"),upperArm=$(".architect-upper"),lowerArm=$(".architect-lower"),heldScroll=$(".architect-paper");
  const drawingElbow=$(".architect-elbow");
  const paperField=$(".paper-field"),pencilStudy=$(".pencil-study");
  const gildingPrint=$(".gilding-print");
  const gildingFields=$$("image",gildingPrint).map(layer=>[layer,...layer.dataset.window.split(" ").map(Number)]);
  const relief=Object.fromEntries(["platform","margin","shadow","body","crown","stem","leaf","surveyor","mason"].map(part=>[part,$(".model-"+part)]));
  let lastModelTurn=NaN;
  const studyFruit=window.createSolidFruit(relief.body,{study:true});
  const bedCanvas=$(".projected-bed"),bedContext=bedCanvas.getContext("2d");
  const bedPrint=$("img",relief.platform);
  bedPrint.addEventListener("load",()=>{lastModelTurn=NaN;invalidatePaint();});
  const tiltControl=$(".tilt-study"),tiltSlider=$("input",tiltControl);
  const transfer=$(".transfer-rig"),fallingLeaf=$(".falling-leaf");
  const handoffStage=$(".handoff-stage"),uncutFallback=$(".handoff-whole-fruit");
  let pairPreparation,halvesReady=false;
  const hands=["left","right"].map(side=>{
    const palm=$(".palm-"+side),wrist=$(".wrist-"+side),fruit=$(".fruit-"+side);
    const pad=$(".hand-pad",palm),whole=$(".whole-hand",palm);
    const pieces=[pad,...$$("image",wrist)];
    // Swap the complete photographed hand for its articulated parts atomically.
    // During a slow decode the visitor should still see an intact thumb.
    async function revealJoints(){
      await Promise.all(pieces.map(part=>{
        if(typeof part.decode==="function")return part.decode();
        const painted=new Image();painted.src=part.getAttribute("href");return painted.decode();
      }));
      pad.setAttribute("visibility","visible");wrist.setAttribute("visibility","visible");
      whole.setAttribute("visibility","hidden");
    }
    return {palm,wrist,thumb:$(".thumb-joint",wrist),tip:$(".thumb-tip",wrist),fruit,
      revealJoints,solid:window.createSolidFruit(fruit,{side,right:side==="right",contour:artData.pearContours[side]})};
  });
  function warmSolids(section){
    if(section===nodes.share){
      return pairPreparation??=Promise.all(hands.map(hand=>hand.solid.warm())).then(()=>{
        if(!hands.every(hand=>hand.solid.ready))return;
        for(const hand of hands)hand.solid.commit();
        uncutFallback.setAttribute("visibility","hidden");halvesReady=true;
        invalidatePaint();
      });
    }
    if(section===nodes.terms)return studyFruit.warm();
  }
  const graftCopy=$$(".model-copy,.caption",nodes.model);
  const harvestCopy=$$(".model-copy,.caption",nodes.harvest),splitCopy=$$(".model-copy,.caption",nodes.share);
  const splitPaper=$(".split-paper");
  const mix=(a,b,t)=>a+(b-a)*t;
  let stage,pickingBox;
  const fitCopy=$(".prune .terms-copy"),faqTitle=$("#faq-heading"),faqControls=$(".faq-controls");
  const leader=$(".leader");
  const coverCopy=$(".hero-copy"),coverCaption=$(".cover-caption"),termsCopy=$(".terms .terms-copy");
  const applicationCopy=$(".apply-copy"),inquiry=$("#inquiry");
  const pullPear=$(".pull-pear"),pullSlider=$("input",pullPear);
  const passageCloud=$(".passage-cloud"),arrivingCloud=$(".arriving-cloud");
  const skyCloud=$(".final-cloud");
  const fruitNodes=artData.fruit.map(([name])=>{
    const img=new Image();img.alt="";img.loading="lazy";img.src="assets/art/"+name+".webp";
    $(".fruit-cluster").append(img);return img;
  });
  const finale=window.createFinale(handles.sapling,fruitNodes,artData.fruit);
  document.fonts.ready.then(()=>{finale.resize();invalidatePaint();});
  const selectMode = () => reduceMotion.matches || params.get("reducedMotion") === "1";
  const imageSize = () => viewW <= 720 ? (devicePixelRatio >= 2.5 ? "" : "-s") :
    (viewW * Math.min(devicePixelRatio,2) > 2150 ? "-xl" : "");
  const viewport = () => {
    finale.resize();
    viewW = html.clientWidth; viewH = window.innerHeight;
    plantUnit=viewH*parseFloat(getComputedStyle(germination).getPropertyValue("--plant-height"))/99600;
    transfer.setAttribute("viewBox",`0 0 ${viewW} ${viewH}`);
    $(".transfer-front").setAttribute("viewBox",`0 0 ${viewW} ${viewH}`);
    maxScroll = Math.max(1,html.scrollHeight - viewH);
    stage=null;pickingBox=null;
  };
  function measureWorkshop(){
    if(stage)return;
    nodes.work.classList.add("measuring");
    const width=handles.scaffold.offsetWidth,height=handles.scaffold.offsetHeight;
    const cover=Math.max(width/1300,height/1950);
    stage={width,height,cover,travel:Math.max(0,height-scaffoldWindow.clientHeight),
      cropX:(width-1300*cover)/2,cropY:(height-1950*cover)/2};
    // Register the axle on the painted shackle hanging from the upper gantry.
    const gantryWidth=206*cover;
    stage.hoistRadius=gantryWidth*.29*.45;
    stage.hoistHeight=490*cover;
    Object.assign(hoist.style,{left:(stage.cropX+1013.45*cover)+"px",top:(stage.cropY+831.13*cover)+"px",
      width:gantryWidth+"px",height:stage.hoistHeight+"px"});
    hoist.style.setProperty("--axle",(gantryWidth*.29*.5)+"px");
    Object.assign(architect.style,{left:(stage.cropX+260*cover)+"px",top:(stage.cropY+1440*cover)+"px",width:320*cover+"px",height:290*cover+"px"});
    nodes.work.classList.remove("measuring");
  }
  function prepareWater(){
    const dpr=Math.min(devicePixelRatio||1,1.5);
    const width=Math.round(viewW*dpr),height=Math.round(viewH*dpr);
    if(water.width!==width||water.height!==height){
      water.width=width;water.height=height;
      waterContext.setTransform(dpr,0,0,dpr,0,0);
    }
  }
  function warm(section) {
    if (!section || warmSections.has(section)) return;
    warmSections.add(section);
    if(!reduced)puppets.warm(section,invalidatePaint);
    if(!reduced){
      for(const layer of $$("image[data-src]",section)){
        if(layerDecodes.has(layer))continue;
        const loaded=new Promise(resolve=>{
          layer.addEventListener("load",resolve,{once:true});
          layer.addEventListener("error",resolve,{once:true});
        });
        layer.setAttribute("href",layer.dataset.src);
        const decoded=typeof layer.decode==="function"?layer.decode().catch(()=>loaded):loaded;
        layerDecodes.set(layer,decoded.then(requestRender));
      }
    }
    for (const img of $$("img",section)) {
      if(!reduced&&img.matches(".half,.folio .drawing"))continue;
      if(img.closest(".monument-rig"))continue;
      img.decoding=img.closest(".monument-rig,.observatory")?"sync":"async";
      const name = img.dataset.art;
      if (name && (reduced||!img.matches(".puppet-poster")) && !readMedia.has(img)) {
        const size=imageSize();
        readMedia.set(img,size);
        const source="assets/art/" + name + size + ".webp";
        if (img.getAttribute("src")!==source) img.src=source;
      }
      if(img.loading!=="eager")img.loading = "eager";
      // Decode the next scene while the visitor is still reading the current one.
      img.decode().then(()=>{
        requestRender();
      },()=>{});
    }
    if(!reduced){
      warmSolids(section);
      if(section===nodes.share){
        carriedPear.setAttribute("href",pickedFruit.src);
        for(const hand of hands)hand.revealJoints().catch(()=>{ /* Keep the complete hand if a piece is unavailable. */ });
      }
    }
    if(!reduced&&section===nodes.top&&!coverPainted){
      // Give the opening plate a paint of its own before uploading the joints.
      const poster=$(".monument-still");
      coverPainted=poster.decode().catch(()=>{}).then(()=>new Promise(resolve=>
        requestAnimationFrame(()=>requestAnimationFrame(resolve))
      )).then(()=>Promise.all($$("img",coverRig).map(img=>{
        img.loading="eager";img.decoding="async";
        if(img.dataset.partSrcset)img.srcset=img.dataset.partSrcset;
        img.src=img.dataset.partSrc;
        return img.decode();
      }))).then(()=>new Promise(resolve=>{
        handles.monument.classList.add("prepared");
        let previous, consecutive=0, samples=0;
        function revealPaintedRig(now){
          consecutive=now-previous<35?consecutive+1:0;
          previous=now;
          if(consecutive<3&&++samples<9){requestAnimationFrame(revealPaintedRig);return;}
          coverStart=poseTime;
          handles.monument.classList.add("ready");
          requestRender();
          resolve();
        }
        requestAnimationFrame(revealPaintedRig);
      })).catch(()=>{coverPainted=undefined;});
    }
  }
  function transform(el, x=0, y=0, scale=1, rotation=0, units="px") {
    el.style.transform = `translate3d(${x.toFixed(2)}${units},${y.toFixed(2)}${units},0) rotate(${rotation.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
  }
  function setTheme(light, end) {
    const key=end?"end":light?"paper":"sky";
    if(key===themeKey)return;
    themeKey=key;
    html.style.setProperty("--rail-ink",light ? "#28271e" : "#faf8ee");
    html.style.setProperty("--rule",light ? "rgba(53,46,32,.25)" : "rgba(250,248,238,.27)");
    document.body.classList.toggle("at-end",end);
    document.body.classList.toggle("on-paper",light);
    $(".edge").inert = end;
  }
  function markRail(index) {
    rail.forEach((marker, i) => marker.classList.toggle("current", i === index));
  }
  function drawStars(q,departed=false) {
    const reveal=easeInOut(q,.04,.44);
    chartPath.style.strokeDashoffset=String(1-reveal);
    const release=easeInOut(q,.745,.84);
    chartRings.style.transform="rotate("+((1-reveal)*10-release*12).toFixed(2)+"deg)";
    chartRings.parentNode.style.setProperty("--engraving",1-release);
    chartLights.style.opacity=departed?"0":String(.17+.83*reveal);
  }
  // Source-pixel registration on the 1300 × 1950 workshop plate.
  // The corners follow the actual sheet held by the two painted figures.
  const pageCorners=[[448,1541],[529,1553],[480,1650],[418,1637]];
  function holdingPose(p){
    const lift=easeInOut(p,.309,.352),upper=-11*lift,rad=Math.PI/180;
    const swing=upper*rad;
    // The presenting hand raises the upper edge. Its wrist also rolls the sheet
    // slightly towards the reader. Both paper dimensions stay fixed.
    const ux=144+45*Math.cos(swing)+28*Math.sin(swing);
    const uy=123+45*Math.sin(swing)-28*Math.cos(swing);
    const roll=(-2.2*lift+.7*Math.sin(Math.PI*lift))*rad;
    const a=Math.cos(roll),b=Math.sin(roll),tx=ux-a*189+b*95,ty=uy-b*189-a*95;
    // Solve the supporting arm back from its pinch on the lower paper curl.
    const x=a*165-b*209+tx-99,y=b*165+a*209+ty-159;
    const proximal=Math.hypot(9,18),distal=Math.hypot(57,32);
    const rest=Math.atan2(18,9),restFlex=Math.atan2(32,57)-rest;
    const flex=-Math.acos(clamp((x*x+y*y-proximal*proximal-distal*distal)/(2*proximal*distal),-1,1));
    const lower=(Math.atan2(y,x)-Math.atan2(distal*Math.sin(flex),proximal+distal*Math.cos(flex))-rest)/rad;
    return {upper,lower,elbow:(flex-restFlex)/rad,a,b,tx,ty};
  }
  function workshopPose(p){
    measureWorkshop();
    const grasp=holdingPose(p);
    const descent=easeInOut(p,.253,.337);
    const entrance=(1-easeInOut(p,.182,.251))*viewH*.19;
    const y=entrance-descent*stage.travel+my*2;
    const fill=Math.max(12,2.06*Math.max(viewW,viewH)/(stage.cover*83));
    const zoom=Math.exp(1.13*easeInOut(p,.283,.341)+.61*easeInOut(p,.336,.358)
      +(Math.log(fill)-1.74)*easeInOut(p,.349,.382));
    const focus=easeInOut(p,.285,.348);
    const fx=260+grasp.a*209-grasp.b*155+grasp.tx,fy=1440+grasp.b*209+grasp.a*155+grasp.ty;
    const sx=stage.cropX+fx*stage.cover+mx*2,sy=stage.cropY+fy*stage.cover+y;
    const cx=mix(sx,viewW*.5,focus),cy=mix(sy,viewH*.51,focus);
    return {grasp,descent,y,zoom,cx,cy,fx,fy,tx:cx-zoom*sx,ty:cy-zoom*sy};
  }
  function renderWork(p) {
    const pose=workshopPose(p);
    const gild=between(p,.262,.307);
    gildingPrint.style.visibility=gild===1?"hidden":"visible";
    if(gild<1)for(const [layer,start,finish] of gildingFields)layer.style.opacity=1-easeInOut(gild,start,finish);
    handles.scaffold.style.setProperty("--gilder-ink",1-easeInOut(gild,.16,.49));
    handles.scaffold.style.setProperty("--mallet-ink",1-easeInOut(gild,.40,.70));
    // Keep the lifted block visible but let it pass into shade behind the type.
    const shadeFrom=mix(.199,.283,between(viewW/viewH,1.36,1.55));
    nodes.work.style.setProperty("--shade",easeInOut(p,shadeFrom,shadeFrom+.013)*(1-easeInOut(p,.319,.327)));
    transform(handles.scaffold,mx*2,pose.y);
    transform(camera,pose.tx,pose.ty,pose.zoom);
    const grasp=pose.grasp;
    upperArm.style.transform=`rotate(${grasp.upper}deg)`;
    lowerArm.style.transform=`rotate(${grasp.lower}deg)`;
    drawingElbow.style.transform=`rotate(${grasp.elbow}deg)`;
    heldScroll.style.transform=`matrix(${grasp.a},${grasp.b},${-grasp.b},${grasp.a},${grasp.tx*stage.cover},${grasp.ty*stage.cover})`;
    const lift=easeInOut(p,.270,.337);
    const hauled=stage.hoistHeight*.55*lift;
    hoist.style.setProperty("--rope",(stage.hoistHeight*.69-hauled)+"px");
    wheel.style.transform=`rotate(${-hauled/Math.max(1,stage.hoistRadius)*180/Math.PI}deg)`;
    transform(load,0,0,1,2.8*Math.sin(lift*Math.PI*2)*Math.sin(lift*Math.PI));
    articles.forEach((article,i)=>{
      const start=.201+i*.039,finish=i===2?.325:start+.039;
      const on=p>=start && p<finish;
      article.style.visibility=on?"visible":"hidden";
      article.inert=!on;
      if(on){
        const entry=easeInOut(p,start,start+.004);
        const exit=easeInOut(p,finish-(i===2?.012:.004),finish);
        article.style.opacity=String(entry*(1-exit));
        transform(article,0,18*(1-entry-exit));
      }
    });
    workMeter.parentElement.style.visibility=p>=.201&&p<=.339?"visible":"hidden";
    const percentage=Math.round(pose.descent*100)+"%";
    if(workMeter.textContent!==percentage)workMeter.textContent=percentage;
    workMeter.parentElement.style.setProperty("--descent",pose.descent);
  }
  function projectPage(corners,plane=folio){
    // Map a 512px square into the four screen-space corners, including perspective.
    const [tl,tr,br,bl]=corners;
    const ux=tr[0]-br[0],uy=tr[1]-br[1],vx=bl[0]-br[0],vy=bl[1]-br[1];
    const dx=tl[0]-tr[0]+br[0]-bl[0],dy=tl[1]-tr[1]+br[1]-bl[1];
    const det=ux*vy-vx*uy,g=(dx*vy-vx*dy)/det,k=(ux*dy-dx*uy)/det;
    const a=(tr[0]*(1+g)-tl[0])/512,b=(tr[1]*(1+g)-tl[1])/512;
    const c=(bl[0]*(1+k)-tl[0])/512,d=(bl[1]*(1+k)-tl[1])/512;
    plane.style.transform=`matrix3d(${a},${b},0,${g/512},${c},${d},0,${k/512},0,0,1,0,${tl[0]},${tl[1]},0,1)`;
  }
  // The square bed is a perspective plane. The fruit, crown and crew stand above it
  // at different heights, so each follows its own arc as the sightline tips overhead.
  const bedCorners=[[-155,0,-155],[155,0,-155],[155,0,155],[-155,0,155]];
  function projectBed(corners,cosine){
    if(!bedContext||!bedPrint.complete||!bedPrint.naturalWidth){
      projectPage(corners.map(pos=>pos.slice(0,2).map(n=>n*1.28)),relief.platform);
      return;
    }
    // The platform has two horizontal edges. Sample its perspective by
    // scanline, avoiding nested CSS homographies that flatten in WebKit.
    const density=bedCanvas.width/400;
    const [tl,tr,br,bl]=corners.map(p=>p.map(n=>n*density));
    const top=tl[1],bottom=bl[1],height=bottom-top;
    const invTop=1+155*cosine/850,invBottom=1-155*cosine/850;
    const textureY=v=>v*invTop/(invBottom+(invTop-invBottom)*v);
    const step=4+Math.round(4*(1-cosine));
    bedContext.clearRect(0,0,bedCanvas.width,bedCanvas.height);
    if(cosine<.001){
      bedContext.drawImage(bedPrint,tl[0],top,tr[0]-tl[0],height);
    }else{
      for(let y=Math.ceil(top);y<bottom;y+=step){
        const end=Math.min(y+step,bottom),v=(y-top)/height,vEnd=(end-top)/height;
        const mid=(v+vEnd)/2,x=mix(tl[0],bl[0],mid),right=mix(tr[0],br[0],mid);
        const sy=textureY(v)*bedPrint.naturalHeight,syEnd=textureY(vEnd)*bedPrint.naturalHeight;
        bedContext.drawImage(bedPrint,0,sy,bedPrint.naturalWidth,syEnd-sy,x,y,right-x,end-y);
      }
    }
    bedCanvas.classList.add("ready");relief.platform.classList.add("projected");
  }
  function poseModel(turn){
    if(turn===lastModelTurn)return;
    lastModelTurn=turn;
    const pitch=mix(32,90,turn)*Math.PI/180,c=Math.cos(pitch),s=Math.sin(pitch);
    const floorY=mix(234,200,smooth(turn));
    // Camera orbit in model units. The plinth, crown, workers' feet and the
    // lathed fruit all use the same fixed coordinates and focal distance.
    function project(x,y,z){
      const scale=850/(850-z*c+y*s);
      return [200+x*scale,floorY+(y*c+z*s)*scale,scale];
    }
    function plane(group,origin,axisX,axisY){
      const [x,y]=project(...origin);
      const end=axis=>project(...origin.map((a,i)=>a+axis[i]));
      const u=end(axisX),v=end(axisY);
      group.setAttribute("transform",`matrix(${u[0]-x} ${u[1]-y} ${v[0]-x} ${v[1]-y} ${x} ${y})`);
    }
    projectBed(bedCorners.map(pos=>project(...pos)),c);
    relief.margin.style.opacity=smooth(between(turn,.82,1));
    plane(relief.shadow,[4,0,3],[1,0,0],[0,0,1]);
    relief.shadow.style.opacity=.21;
    studyFruit.place(200,floorY);
    studyFruit.turn(pitch);
    plane(relief.stem,[0,-165,0],[1,0,0],[0,.92,.39]);
    plane(relief.leaf,[1,-167,-1],[.97,.06,.21],[0,.25,.97]);
    for(const [worker,x,z] of [[relief.surveyor,-61,70],[relief.mason,76,49]]){
      const [sx,sy,scale]=project(x,0,z);
      const transform=`translate(${sx} ${sy}) scale(${scale})`;
      worker.setAttribute("transform",transform);
    }
  }
  function renderDrawing(p){
    const pose=workshopPose(p),square=easeInOut(p,.379,.393);
    const retreat=easeInOut(p,.398,.465),mobile=viewW<=720 && viewW/viewH<1.5;
    const compact=mobile && viewH<=690;
    const destination=mobile?Math.min(viewW*.80,viewH*(compact?.31:.39)):Math.min(viewW*.46,viewH*.81);
    const cover=Math.max(viewW,viewH)*1.14;
    const lens=mix(cover,Math.min(cover,viewH*1.47),easeInOut(p,.384,.402));
    const side=mix(lens,destination,retreat);
    const cx=mix(viewW*.50,mobile?viewW*.50:viewW*.04+destination/2,retreat);
    const cy=mix(viewH*(.50+.064*easeInOut(p,.386,.401)),viewH*(compact?.26:mobile?.30:.50),retreat);
    const destinationCorners=[[cx-side/2,cy-side/2],[cx+side/2,cy-side/2],[cx+side/2,cy+side/2],[cx-side/2,cy+side/2]];
    const lift=easeInOut(p,.379,.393);
    const grasp=pose.grasp;
    const corners=pageCorners.map(([x,y],i)=>{
      const px=x-260,py=y-1440;
      const heldX=260+grasp.a*px-grasp.b*py+grasp.tx,heldY=1440+grasp.b*px+grasp.a*py+grasp.ty;
      const sx=pose.cx+(heldX-pose.fx)*stage.cover*pose.zoom,sy=pose.cy+(heldY-pose.fy)*stage.cover*pose.zoom;
      const edgeX=i===0||i===3?-1:1,edgeY=i<2?-1:1;
      const localSide=stage.cover*pose.zoom*99;
      const straightX=mix(sx,pose.cx+edgeX*localSide/2,square);
      const straightY=mix(sy,pose.cy+edgeY*localSide/2,square);
      return [mix(straightX,destinationCorners[i][0],lift),mix(straightY,destinationCorners[i][1],lift)];
    });
    projectPage(corners);
    // Keep the original sheet and its gripping fingers visible until its
    // printed margins leave the frame. The close-up uses the same paper crop.
    folio.style.opacity=String(easeInOut(p,.367,.377));
    paperField.style.opacity=String(easeInOut(p,.378,.389));
    pencilStudy.style.opacity=String(1-easeInOut(p,.387,.405));
    const turn=easeInOut(p,.407,.444);
    const adjustable=easeInOut(p,.455,.469);
    const depart=easeInOut(p,.506,.514);
    const controlOpacity=adjustable*(1-depart);
    tiltControl.style.visibility=controlOpacity>0?"visible":"hidden";
    tiltControl.style.opacity=controlOpacity;
    tiltSlider.disabled=controlOpacity<.95;
    folio.classList.toggle("adjustable",!tiltSlider.disabled);
    poseModel(mix(turn,Number(tiltSlider.value)/100,adjustable));
    const open=easeInOut(p,.446,.472);
    termsCopy.style.opacity=1-depart;
    termsCopy.style.clipPath=`inset(0 0 ${(1-open)*100}% 0)`;
    transform(termsCopy,0,(1-open)*viewH*.042);
  }
  function renderCards(p,q) {
    const wide=viewW>=960;
    const finger=questionPosition(p);
    lastQuestion=Math.round(finger);
    const drift=smooth(between(q,.76,1));
    passageCloud.style.visibility=drift>0?"visible":"hidden";
    transform(passageCloud,viewW*(.72-.86*drift),viewH*(.63-.78*drift),.64+drift*3.4,-8*drift);
    transform(faqTitle,0,-viewH*.38*drift,1+drift*.09);
    faqTitle.style.opacity=easeInOut(q,.079,.145);
    faqControls.style.opacity=easeInOut(q,.144,.187);
    faqControls.inert=q<.155;
    faqControls.style.visibility=q>.82?"hidden":"visible";
    transform(handles["canopy-left"],-viewW*(.015*q+.23*drift)+mx*8,-q*viewH*.045+my*5,1.02+.13*q);
    transform(handles["canopy-right"],viewW*(.015*q+.23*drift)-mx*8,-q*viewH*.055-my*5,1.04+.09*q);
    const appear=easeInOut(q,.107,.173),vanish=smooth(between(q,.77,.83));
    cards.forEach((card,i)=>{
      const d=i-finger;
      const distance=Math.abs(d);
      card.inert=i!==lastQuestion;
      card.style.visibility=distance>(wide?1.43:.93)||q>.83?"hidden":"visible";
      card.style.zIndex=String(15-Math.round(distance*5));
      if(card.style.visibility==="hidden") return;
      const active=1-easeInOut(distance,.11,.40);
      const paper=1-easeInOut(distance,.21,.36);
      card.style.setProperty("--paper",paper);
      card.classList.toggle("lit",paper>.35);
      const retire=wide?easeInOut(distance,1.04,1.43):easeInOut(distance,.38,.93);
      card.style.opacity=String((1-vanish)*appear*(1-retire));
      card.style.setProperty("--selected",active);
      const step=wide?Math.max(267,Math.min(viewW*.241,393)):Math.min(viewW*.84,360);
      const swing=Math.sin(d*Math.PI)*3.6;
      transform(card,d*step,viewH*(distance*.058-vanish*.34-(1-appear)*.08),1-.27*Math.min(distance,1.5),d*2+swing);
    });
    const count=String(lastQuestion+1).padStart(2,"0")+" / 05";
    if(cardCount.textContent!==count)cardCount.textContent=count;
    controls[0].disabled=lastQuestion===0;controls[1].disabled=lastQuestion===4;
    leader.style.visibility=q<.14||q>.78?"hidden":"visible";
  }
  const easeInOut = (q,inAt,outAt) => smooth(between(q,inAt,outAt));
  function paintActors(i,q,seconds){
    switch(i){
      case 0: {
        if(!handles.monument.classList.contains("ready"))break;
        const elapsed=Math.max(0,seconds-coverStart-.14);
        poseCover(q*(screenshot?1:smooth(clamp(elapsed/.32))),elapsed);
        break;
      }
      case 1: puppets.graft(q);break;
      case 4: if(onUpperScaffold(progress))puppets.workshop(q,seconds);break;
      case 5: puppets.miniature(q,seconds,easeInOut(progress,.405,.418));break;
      case 6: puppets.prune(q,progress>=intervals[7][0]);break;
      case 7: puppets.canopy(q,seconds,progress<intervals[6][1],questionPosition(progress));break;
      case 8: puppets.pointStars(q,seconds);break;
      case 9:
        puppets.tend(q,seconds);
        if(waterContext){prepareWater();puppets.shower(waterContext,q,seconds,viewW,viewH,handles.sapling);}
        break;
    }
  }
  function handoffScale(){
    return viewW<=720 && viewW/viewH<1.5?Math.min(viewH*.00197,viewW*.0035):viewH*.00257;
  }
  function registerPickedFruit(p,pick,x,y,draw){
    if(!pickingBox){
      const held=handles.picking;
      pickingBox={x:held.offsetLeft,y:held.offsetTop,width:held.offsetWidth,height:held.offsetHeight};
    }
    const meet=easeInOut(p,.140,.153);
    carriedPear.style.visibility=p>=.148&&p<.157?"visible":"hidden";
    if(!meet){
      // Until the stem lets go, the hand and fruit follow the bearing twig's
      // tip around its wooden fork. Both coordinates are from the same plate.
      const radians=draw*Math.PI/180,unit=pickingBox.width/707;
      const dx=-135.5,dy=586;
      transform(grip,(dx*(Math.cos(radians)-1)-dy*Math.sin(radians))*unit,
        (dx*Math.sin(radians)+dy*(Math.cos(radians)-1))*unit);
    }else{
      // Carry the original fruit center into the receiving grip before its surface turns.
      const box=pickingBox,scale=.99+.22*pick,radians=(-2+pick*5)*Math.PI/180;
      const cos=Math.cos(radians),sin=Math.sin(radians);
      const ax=-.09*box.width,ay=-.69*box.height;
      const {width:w,height:h}=box;
      const pivotX=box.x+.55*w+x*9-pick*viewW*.055;
      const pivotY=box.y+.95*h+y*5+viewH*(.02+.12*pick);
      const ox=pivotX+scale*(ax*cos-ay*sin),oy=pivotY+scale*(ax*sin+ay*cos);
      const sy=handoffScale();
      const dx=viewW*.515+mx*3-ox,dy=viewH*.425+my*2-oy;
      const tx=(dx*cos+dy*sin)/scale,ty=(-dx*sin+dy*cos)/scale;
      const fit=144*sy/(.315*box.height*scale);
      const size=mix(1,fit,meet);
      transform(grip,tx*meet,ty*meet,size,-meet);
      // At contact the receiving palm passes behind the very same photograph.
      // Share the two nested pivots so the old and new paint planes coincide.
      carriedPear.setAttribute("width",w);carriedPear.setAttribute("height",h);
      carriedPear.setAttribute("transform",
        `translate(${pivotX} ${pivotY}) rotate(${-2+pick*5}) scale(${scale}) translate(${ax+tx*meet} ${ay+ty*meet}) rotate(${-meet}) scale(${size}) translate(${-.46*w} ${-.26*h})`);
      carriedPear.style.opacity=easeInOut(p,.148,.151)*(1-easeInOut(p,.155,.157));
    }
    pickedFruit.style.opacity=1-easeInOut(p,.152,.155);
  }
  function poseHandoff(p){
    // The thumb seats on the rind before the slider starts turning its cheek.
    const reach=easeInOut(p,.149,.160);
    const take=easeInOut(p,.160,.174);
    const dive=easeInOut(p,.171,.203);
    const zoom=1+.97*dive;
    const size=handoffScale()*zoom;
    const turns=[easeInOut(p,.1605,.174),easeInOut(p,.161,.173)];
    // A rotating cut face sweeps a known radius into the gap. Move each
    // wrist out by that projection before opening room for the falling pip.
    const clearance=easeInOut(p,.161,.1685)*Math.min(viewW*.047,viewH*.047);
    const spreads=turns.map(turn=>size*58*Math.sin(turn*Math.PI/2)+clearance+viewW*.30*dive);
    const center=viewW*.50+mx*3,level=viewH*(.425+.018*dive)+my*2;
    const gripCenter=center+viewW*.015*(1-take);
    const intact=!halvesReady&&turns[0]<.34;
    const paint=easeInOut(p,.153,.156);
    if(!halvesReady){
      uncutFallback.setAttribute("visibility",intact?"visible":"hidden");
      uncutFallback.setAttribute("transform",`translate(${gripCenter} ${level}) scale(${size})`);
      uncutFallback.style.opacity=String(paint);
    }
    if(p>=intervals[2][1])carriedPear.style.visibility="hidden";
    for(const [i,hand] of hands.entries()){
      const left=i===0,sign=left?-1:1,mirror=-sign,spread=spreads[i];
      const receive=easeInOut(p,.144,.155);
      const lift=left?-Math.sin(take*Math.PI)*viewH*.026:0;
      const handX=gripCenter+sign*spread+(left?-(1-reach)*viewW*.67:(1-receive)*viewW*.70);
      const handY=level+lift+(left?(1-reach)*viewH*.18:(1-receive)*viewH*.12);
      const roll=sign*(8*take);
      const angle=roll+(left?-(1-reach)*12:0);
      const palmPose=`translate(${handX} ${handY}) rotate(${angle}) scale(${size*mirror} ${size}) translate(-201 -161)`;
      hand.palm.setAttribute("transform",palmPose);
      hand.wrist.setAttribute("transform",palmPose);
      const close=(left?easeInOut(reach,.58,.97):receive)*(1-.24*take);
      hand.thumb.setAttribute("transform",`rotate(${mix(-7.5,3,close)} 121 172)`);
      const curl=left?easeInOut(reach,.76,1):easeInOut(receive,.35,.92);
      hand.tip.setAttribute("transform",`rotate(${7*curl-2.6*take} ${left?"149.3 141.2":"149.8 141.9"})`);
      const fruitX=gripCenter+sign*spread;
      hand.solid.place(fruitX,level+lift,roll,mirror*size,size,201,161,paint);
      if(intact)hand.fruit.style.opacity="0";
      hand.solid.turn((1-turns[i])*Math.PI/2);
      hand.palm.style.opacity=hand.wrist.style.opacity=1;
    }
    const fall=easeInOut(p,.157,.179);
    const drift=Math.max(viewW*.40,size*162)*Math.sin(fall*Math.PI/2);
    const leafX=gripCenter+6.92*size-drift;
    const leafY=level-106.3*size+viewH*(.17*fall+.99*fall*fall);
    fallingLeaf.setAttribute("transform",`translate(${leafX} ${leafY}) rotate(${-142*fall}) scale(${size})`);
    fallingLeaf.style.opacity=easeInOut(p,.153,.156)*(1-easeInOut(p,.177,.182));
    handoffStage.hidden=false;
  }
  function paintScene(i,p) {
    const [from,to]=intervals[i], q=between(p,from,to);
    const x=mx*(viewW>720?1:0),y=my*(viewW>720?1:0);
    const w=viewW,h=viewH;
    switch(i) {
      case 0: {
        const push=easeInOut(q,.40,1);
        transform(handles.monument,x*10+q*w*.034,y*5+push*h*.20,1+.045*q+.54*push);
        transform(handles["cover-cloud"],-x*12-q*w*.1,-y*5+q*h*.045,1+.10*q);
        transform(coverCopy,0,-h*.27*push);coverCopy.style.opacity=String(1-push);
        transform(coverCaption,0,h*.18*push);coverCaption.style.opacity=String(1-push);
        break;}
      case 1: {
        const copy=easeInOut(p,.038,.043)*(1-easeInOut(p,.079,.085));
        nodes.model.style.setProperty("--wash",copy);
        graftCopy.forEach(el=>{el.style.opacity=copy;});
        transform(orchards[0],-x*4-q*w*.021,-y*4,1.08+.09*q);
        transform(handles.graft,x*12+q*w*.07,y*7-q*h*.032,1.02+.07*q,-3+q*5);
        const close=easeInOut(q,.05,.37),tighten=easeInOut(q,.41,.70),release=easeInOut(q,.73,1);
        transform(tyingHand,(1-close)*w*.15+tighten*w*.018+release*w*.21,(1-close)*-h*.10-tighten*h*.022,1,6*(1-close)-2*tighten+4*release);
        transform(steadyHand,(1-close)*w*.08+release*w*.15,(1-close)*h*.075+release*h*.052,1,-4*(1-close)+.8*tighten);
        break;}
      case 2: {
        const clearing=easeInOut(p,.117,.145);
        transform(orchards[1],x*6+(q-.5)*w*.05,y*5,1.18-.08*q);
        orchards[1].style.opacity=String(1-clearing);
        const copyExit=easeInOut(p,.086,.092)*(1-easeInOut(p,.115,.124));
        nodes.harvest.style.setProperty("--wash",copyExit);
        harvestCopy.forEach(el=>{el.style.opacity=String(copyExit);});
        const reach=easeInOut(q,.08,.49),pick=easeInOut(q,.53,.83);
        const load=1.9*easeInOut(q,.41,.53);
        const draw=load*(1-easeInOut(q,.55,.72));
        const recoil=load-2.68*easeInOut(q,.53,.594)+1.1*easeInOut(q,.594,.67)-.32*easeInOut(q,.67,.76);
        transform(bough,x*9,y*5+h*.02,.99,-2);
        spur.setAttribute("transform",`rotate(${recoil} 520 -585)`);
        bough.style.opacity=String(1-clearing);
        transform(handles.picking,x*9-pick*w*.055,y*5+h*(.02+.12*pick),.99+.22*pick,-2+pick*5);
        const release=easeInOut(p,.150,.159);
        transform(palm,(1-reach)*w*.035+release*w*.09,(1-reach)*h*.55+release*h*.68,1,4*(1-reach)+release*19);
        gripFingers.style.transform=palm.style.transform;
        const close=easeInOut(q,.36,.53), open=easeInOut(p,.148,.156);
        gripThumb.style.transform="rotate("+(12*(1-close)+17*open)+"deg)";
        gripTip.style.transform="rotate("+(-10*(1-close)-18*open)+"deg)";
        registerPickedFruit(p,pick,x,y,draw);
        transform(handles["near-leaves"],-x*14-q*w*.09,-y*9-q*h*.10,1+.13*q);
        handles["near-leaves"].style.opacity=String(1-clearing);
        break;}
      case 3: {
        splitPaper.style.opacity=String(easeInOut(p,.154,.159));
        pullPear.style.visibility=p>=.157&&p<.179?"visible":"hidden";
        pullPear.style.opacity=easeInOut(p,.157,.16)*(1-easeInOut(p,.175,.179));
        const opening=Math.round(between(p,.160,.175)*100);
        if(Number(pullSlider.value)!==opening)pullSlider.value=opening;
        const copy=easeInOut(p,.129,.135)*(1-easeInOut(p,.143,.149));
        nodes.share.style.setProperty("--wash",copy);
        splitCopy.forEach(el=>{el.style.opacity=String(copy);});
        poseHandoff(p);
        const exposure=between(p,.156,.178);
        const seedDrop=between(exposure,.405,.65),grow=easeInOut(exposure,.645,.852);
        const landed=easeInOut(exposure,.646,.675);
        puppets.germinate(grow);
        pip.style.opacity=String(smooth(between(exposure,.405,.49))*(1-landed));
        pip.style.transform=`translate(-50%,calc(-50% + ${(seedDrop*seedDrop-1)*h*.115}px)) rotate(${-58*(1-seedDrop)}deg)`;
        seedling.style.opacity=String(landed);
        poseLeafPassage(between(p,intervals[4][0],intervals[3][1]));
        break;
      }
      case 4:renderWork(p);break;
      case 5:renderDrawing(p);break;
      case 6: {
        transform(handles.pruning,x*10+w*(1-q)*.022,y*5,1+.055*q);
        fitCopy.style.opacity=easeInOut(p,.519,.528)*(1-easeInOut(p,.58,.59));
        break;}
      case 7:renderCards(p,q);break;
      case 8:
        {const flight=easeInOut(q,.0,.25);
          arrivingCloud.style.visibility=flight<1?"visible":"hidden";
          transform(arrivingCloud,-viewW*(.12+1.7*flight),-viewH*(.15+.58*flight),4.04+flight*.75,-8-9*flight);
        }
        transform(handles.astronomer,x*2,(1-easeInOut(q,.03,.46))*h*.024+y*2);
        {const arrival=1-easeInOut(q,.13,.46),exit=easeInOut(q,.73,w<=720?.894:.953);
          transform(inquiry,arrival*.018*w,(arrival*.032-exit*.06)*h,1-arrival*.015,-arrival*1.2);
          inquiry.style.opacity=String((1-arrival)*(1-exit));
          applicationCopy.style.opacity=String((1-arrival)*(1-exit));
          inquiry.inert=arrival>.56||exit>.45;
        }
        drawStars(q,p>=intervals[9][0]);break;
      case 9: {
        const t=1-smooth(between(q,.02,.60));
        transform(handles["gardener-left"],-t*w*.20+x*6,y*3,1+.018*q);
        transform(handles["gardener-right"],t*w*.20-x*6,-y*3,1+.018*q);
        handles.sapling.style.transform=`translate3d(calc(-50% + ${x*3}px),${t*h*.12}px,0) scale(${1-.11*t})`;
        transform(skyCloud,-t*w*.32-x*7,-y*4-t*h*.18,1.03+t*2.7);
        finale.pose(q,w,h);
        break;
      }
    }
  }
  // The upper-right leaf starts at (193,2) on the 400 × 996 painted plate.
  // Its blade contour and the camera share one point on the midrib.
  function poseLeafPassage(t){
    if(t<=.18){germination.style.transform="";return;}
    const travel=easeInOut(t,.18,.99),focus=easeInOut(t,.18,.76);
    const eyeX=viewW*.5+(193+75-400*.38375)*plantUnit;
    const eyeY=viewH*.52+(2+58-996*.4548)*plantUnit;
    const x=mix(eyeX,viewW*.5,focus),y=mix(eyeY,viewH*.49,focus);
    const fill=Math.hypot(viewW*.51,viewH*.52)/(25*plantUnit);
    const approach=Math.exp(Math.log(1+fill)*travel);
    const plantZoom=1+8*(1-Math.exp(-(approach-1)/8));
    germination.style.transformOrigin="0 0";
    germination.style.transform=`translate(${x}px,${y}px) scale(${plantZoom}) translate(${-eyeX}px,${-eyeY}px)`;
    leafBlade.setAttribute("transform",`translate(${x} ${y}) scale(${(approach-1)*plantUnit}) translate(-75 -58)`);
  }
  function reveal(section,t,i) {
    if(i===5)return; // The painted sheet itself occludes the workshop.
    if(i===3)return;
    if(i===4){
      section.style.clipPath=t<=.18?"inset(50%)":t>=1?"":"url(#workshop-leaf-window)";
      return;
    }
    if(t>=1) {
      if(section.style.maskImage) {section.style.maskImage="";section.style.maskSize="";section.style.maskPosition="";}
      return;
    }
    const radial=i===1||i===7;
    section.style.maskImage=radial?'url("assets/art/dust-round.png")':'url("assets/art/dust-rise.png")';
    const travel=smooth(t);
    if(radial){
      // Let the orchard descend from the crown. Opening over the gardener
      // would punch a hole in her face before the branches reached the cut.
      const cx=(i===7?.975:.73)*viewW,cy=(i===7?.015:.49)*viewH;
      const diameter=Math.max(1,2.5*Math.hypot(cx,viewH-cy)*travel);
      section.style.maskSize=`${diameter}px ${diameter}px`;
      section.style.maskPosition=`${cx-diameter/2}px ${cy-diameter/2}px`;
    }else{
      section.style.maskSize="100% 128%";
      section.style.maskPosition=`0 ${viewH*(1-1.25*travel)}px`;
    }
  }
  function render() {
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    const now=performance.now();
    const playing=playback.playing;
    const target=playing?playback.advance(now,maxScroll):clamp(scrollY/maxScroll);
    if(reduced) {
      let current=0;
      sceneMap.forEach((top,i)=>{if(scrollY+viewH*.4 >=top) current=i;});
      if(current!==lastScene) {
        lastScene=current;warm(sections[current]);warm(sections[current+1]);
        document.body.classList.toggle("on-scaffold",current===4);
        setTheme(current===3||current===5,current===9);markRail([-1,0,0,0,1,2,2,3,-1,-1][current]);
      }
      return;
    }
    const pointerSettled=Math.abs(mx-pointerX)+Math.abs(my-pointerY)<.008;
    const seconds=animationTime(now);
    if(!screenshot&&!paintDirty&&!forcePosition&&!focusDestination&&target===progress&&pointerSettled&&lastScene>=0){
      if(!document.hidden&&hasIdleMotion(lastScene,progress)){
        paintActors(lastScene,between(progress,...intervals[lastScene]),seconds);
        requestRender();
      }
      return;
    }
    // Keep native scroll as the authority. A short, time-based catch-up damps wheel steps.
    const delta=Math.min(90,Math.max(1,now-lastTick));lastTick=now;
    if(playing||forcePosition||screenshot||!finePointer.matches||Math.abs(target-progress)<.00002)progress=target;
    else progress=target-clamp(target-progress,-.027,.027)*Math.exp(-delta/72);
    forcePosition=false;paintDirty=false;
    mx+=(pointerX-mx)*.16;my+=(pointerY-my)*.16;
    let active=0;
    intervals.forEach(([from,to],i)=>{
      const section=sections[i];
      const visible=progress>=from && (progress<to||i===sections.length-1);
      section.classList.toggle("show",visible);
      if(!visible) return;
      warm(section);
      const overlap=i?intervals[i-1][1]-from:0;
      const entry=overlap?between(progress,from,from+overlap):1;
      reveal(section,entry,i);paintScene(i,progress);paintActors(i,between(progress,from,to),seconds);
      if(entry>=.5||i===0)active=i;
    });
    if(active!==lastScene) {
      lastScene=active;
      if(active===0 && tiltSlider.value!=="100"){
        tiltSlider.value="100";adjustStudy();
      }
      document.body.classList.toggle("on-scaffold",active===4);
      sections.forEach((section,i)=>{section.inert=i!==active;section.classList.toggle("current",i===active);});
      puppets.warm(sections[active],invalidatePaint);
      if(active!==0)warm(sections[active+1]);
    }
    // The orchard sits two screens down. Start decoding on the first scroll
    // while the opening painting is still fully in view.
    if(active===0&&(progress>.002||playing))warm(sections[1]);
    if(playing && active===2 && progress>.117)warm(nodes.work);
    // The upper-left corner stays on ivory after the leaf has revealed
    // the middle of the scaffold. Switch the mast as the leaf reaches it.
    setTheme((progress>=.130&&progress<.1995)||(progress>=.359&&progress<.522),active===9);
    markRail(active>=8?-1:chapterStart.filter(p=>progress>=p).length-1);
    if(focusDestination && Math.abs(progress-focusDestination.p)<.003) {
      focusScene(focusDestination.id);focusDestination=null;
    }
    if(Math.abs(mx-pointerX)+Math.abs(my-pointerY)>.008 || progress!==target ||
      (!screenshot&&!document.hidden&&hasIdleMotion(active,progress)))requestRender();
  }
  function requestRender() {if(!frame)frame=requestAnimationFrame(render);}
  // A newly decoded part needs the current pose. Preserve wheel interpolation
  // while it appears, including when the visitor changes direction mid-load.
  function invalidatePaint(){paintDirty=true;requestRender();}
  function focusScene(id) {
    const el=nodes[id];if(!el)return;
    el.setAttribute("tabindex","-1");el.focus({preventScroll:true});
  }
  function go(p,behavior="smooth") {
    playback.pause();
    if(behavior==="instant"||screenshot)forcePosition=true;
    window.scrollTo({top:Math.round(maxScroll*p),behavior:reduced||screenshot?"instant":behavior});
    requestRender();
  }
  function restoreScene(id) {
    if(!nodes[id])return;
    warm(nodes[id]);
    if(reduced) {
      nodes[id].scrollIntoView({block:"start",behavior:"instant"});focusScene(id);
    } else {
      focusDestination={id,p:stops[id]};go(stops[id],"instant");
    }
  }
  function configurePlayback(){
    if(reduced)sceneMap=sections.map(section=>section.offsetTop);
    playback.configure(reduced?[...sceneMap.map(top=>clamp(top/maxScroll)),1]:null);
  }
  function configure() {
    reduced=selectMode();lastScene=-1;focusDestination=null;forcePosition=true;
    lastModelTurn=NaN;
    warmSections.clear();
    poseTimestamp=undefined;
    html.classList.toggle("cinema",!reduced);html.classList.toggle("reading",reduced);
    for(const section of sections) {
      section.inert=false;section.classList.remove("show","current");
      for(const el of [section,...$$("[style]",section)]) if(!el.closest(".cover-actor"))el.removeAttribute("style");
    }
    for(const el of [...articles,...cards])el.inert=false;
    faqControls.inert=false;
    inquiry.inert=false;
    for(const [name,el] of Object.entries(rigs))el.style.setProperty("--ratio",artData.ratio[name]);
    fruitNodes.forEach((img,i)=>{
      const [,left,top,width,height]=artData.fruit[i];
      Object.assign(img.style,{left:left+"%",top:top+"%",width:width+"%",height:height+"%"});
    });
    viewport();configurePlayback();
    if(reduced)drawStars(.7);
    restoreScene(location.hash.slice(1));
    requestRender();
  }
  window.addEventListener("popstate",event=>{
    const state=event.state;
    const id=state?.id||location.hash.slice(1)||"top";
    if(Number.isFinite(state?.position)&&state.reading===reduced){
      if(reduced)focusScene(id);
      else focusDestination={id,p:state.position};
      go(state.position,"instant");
    }else restoreScene(id);
  });
  for(const [i,button] of controls.entries())button.addEventListener("click",()=>go(questionStops[clamp(lastQuestion+(i?1:-1),0,4)]));
  $("#inquiry").addEventListener("submit",event=>{
    event.preventDefault();
    const form=event.currentTarget;
    for(const field of [form.elements.name,form.elements.message]){
      if(!field.value.trim()){field.setCustomValidity("Please enter a few words.");field.reportValidity();return;}
    }
    if(!form.reportValidity())return;
    for(const child of form.children)if(!child.classList.contains("receipt"))child.inert=true;
    const receipt=$(".receipt",form);receipt.hidden=false;receipt.focus({preventScroll:true});
  });
  $("#inquiry").addEventListener("input",event=>event.target.setCustomValidity(""));
  inquiry.querySelector("button[type=submit]").disabled=false;
  // Scrub the same interval the scroll uses, including the falling pip.
  // Letting go anywhere leaves the scroll, both hands and the slider in sync.
  pullSlider.addEventListener("input",()=>go(mix(.160,.175,Number(pullSlider.value)/100),"instant"));
  function adjustStudy(){
    const v=Number(tiltSlider.value);
    tiltSlider.setAttribute("aria-valuetext",v===100?"Overhead view":v===0?"Elevation view":Math.round(32+v*.58)+" degrees above horizontal");
    tiltControl.querySelector("output").textContent=Math.round(32+v*.58)+"°";
    invalidatePaint();
  }
  tiltSlider.addEventListener("input",adjustStudy);
  let drag=null;
  folio.addEventListener("pointerdown",event=>{
    if(tiltSlider.disabled||reduced||event.button!==0)return;
    event.preventDefault();
    drag={id:event.pointerId,x:event.clientX,value:Number(tiltSlider.value),width:folio.getBoundingClientRect().width};
    folio.setPointerCapture(event.pointerId);
  });
  folio.addEventListener("pointermove",event=>{
    if(drag?.id!==event.pointerId)return;
    tiltSlider.value=String(clamp(drag.value+(event.clientX-drag.x)*160/drag.width,0,100));
    adjustStudy();
  });
  folio.addEventListener("lostpointercapture",()=>{drag=null;});
  window.addEventListener("scroll",requestRender,{passive:true});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)requestRender();});
  window.addEventListener("pointermove",event=>{
    if(reduced||!finePointer.matches||screenshot||event.pointerType==="touch")return;
    pointerX=event.clientX/viewW*2-1;pointerY=event.clientY/viewH*2-1;requestRender();
  },{passive:true});
  document.addEventListener("pointerleave",()=>{pointerX=0;pointerY=0;requestRender();});
  window.addEventListener("resize",()=>{
    const oldSize=imageSize(),oldMax=maxScroll;viewport();
    if(reduced) {configurePlayback();drawStars(.7);}
    else if(oldMax!==maxScroll)playback.place(progress,maxScroll);
    if(oldSize!==imageSize()){
      readMedia.clear();warmSections.clear();warm(sections[lastScene]);warm(sections[lastScene+1]);
    }
    forcePosition=true;
    requestRender();
  });
  reduceMotion.addEventListener("change",configure);
  configure();
  if(params.has("p")) {
    const p=Number(params.get("p"));if(Number.isFinite(p))go(clamp(p),"instant");
  }
  render();
  if(screenshot) {
    const visible=reduced?sections:$$(".scene.show");
    visible.forEach(warm);
    Promise.all([document.fonts.ready,coverPainted,...(reduced?[]:visible.flatMap(s=>[puppets.warm(s,requestRender),warmSolids(s)])),...visible.flatMap(s=>[
      ...$$("img",s).filter(img=>img.loading!=="lazy").map(img=>img.decode().catch(()=>{})),
      ...$$("image[data-src]",s).map(layer=>layerDecodes.get(layer))
    ])])
      .then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{render();document.body.id="screenshot-ready";})));
  }
})();
