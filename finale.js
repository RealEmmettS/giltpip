// Keep the chart, the moving tree and the type in one screen-space projection.
// Only the points in flight live outside the two independently masked scenes.
window.createFinale = function createFinale(tree, fruit, placements) {
  const layer=document.querySelector(".star-flight"), chart=document.querySelector(".sky-chart");
  const frame=document.querySelector(".end-frame"), stop=frame.querySelector("h2 span");
  const lights=[...chart.querySelectorAll(".chart-lights use")];
  const ease=(x,a,b)=>{
    const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return u*u*(3-2*u);
  };
  function svg(tag,parent,attrs={}) {
    const el=document.createElementNS(layer.namespaceURI,tag);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    parent.append(el);
    return el;
  }
  // Trace the pear from its left shoulder to its base. The leaf and lower
  // right light mark the corners. Hold the very top of the stem in reserve.
  // Start the two long outer arcs first so they clear the nearer fruit.
  // Chart index, departure, contact, horizontal bow and lift in chart units.
  const flights=[
    [7,.186,.284,  2, -4],
    [3,.193,.328, -2, -4],
    [0,.208,.372,  1, -4],
    [6,.153,.416,-32, -4],
    [5,.164,.460, 21, -4],
    [2,.244,.470, -9,  8],
    [4,.196,.495, 28,-13],
    [1,.555,.742, 21,-14]
  ].map(([index,leave,land,bend,lift])=>{
    const source=lights[index];
    const trail=svg("path",layer,{fill:"#fae2a6"});
    const group=svg("g",layer);
    const glow=svg("circle",group,{r:17,fill:"url(#starlight)"});
    const star=svg("use",group,{href:"#chart-star"});
    const x=Number(source.getAttribute("x")),y=Number(source.getAttribute("y"));
    return {x,y,leave,land,bend,lift,trail,group,glow,star};
  });
  let geometry;
  function measure(w,h) {
    // On deep links the chart may already have left the viewport. Lay it
    // out invisibly for one measurement, without waking its puppet.
    const page=chart.closest(".scene");
    page.classList.add("measuring");
    const origin=page.getBoundingClientRect(), matrix=chart.getScreenCTM();
    page.classList.remove("measuring");
    const bounds=frame.getBoundingClientRect();
    const baseline=stop.querySelector("i").getBoundingClientRect();
    const font=getComputedStyle(stop);
    const pen=document.createElement("canvas").getContext("2d");
    pen.font=font.fontStyle+" "+font.fontSize+" "+font.fontFamily;
    const dot=pen.measureText(".");
    const period=[baseline.left+(dot.actualBoundingBoxRight-dot.actualBoundingBoxLeft)/2,
      baseline.top+(dot.actualBoundingBoxDescent-dot.actualBoundingBoxAscent)/2];
    const unit=Math.min(w*.0044,h*.00365);
    const points=flights.map(({x,y},i)=>{
      const start=new DOMPoint(x,y).matrixTransform(matrix);
      const loft=[w*.5+(x-122)*unit,h*.375+(y-113)*unit];
      // Keep the last light above the type until it can round the final p.
      if(i===7)loft[1]=Math.min(loft[1],bounds.top+20);
      return {from:[start.x-origin.left,start.y-origin.top],loft};
    });
    return {points,scale:matrix.a,unit,period,corners:[
      [bounds.left+.5,bounds.top+.5],[bounds.right-.5,bounds.bottom-.5]
    ]};
  }
  function arc(a,b,bend,lift,u) {
    const arch=4*u*(1-u);
    return [a[0]+(b[0]-a[0])*u+bend*arch,a[1]+(b[1]-a[1])*u+lift*arch];
  }
  function pose(q,w,h) {
    // Grow from the precise stem pivots used by the incoming lights.
    const growth=fruit.map((node,i)=>{
      const age=q-flights[i].land,swell=ease(age,0,.265);
      const swing=(1-swell)*(16-23*ease(age,0,.094)+10*ease(age,.094,.19))*(i%2?1:-1);
      node.style.transform="rotate("+swing+"deg) scale("+swell+")";
      return {swell,angle:swing*Math.PI/180};
    });
    frame.style.setProperty("--rules",ease(q,.49,.687)*100+"%");
    frame.style.setProperty("--north",ease(q-flights[5].land,0,.02));
    frame.style.setProperty("--south",ease(q-flights[6].land,0,.02));
    frame.style.setProperty("--title",ease(q,.515,.667));
    frame.style.setProperty("--motto",ease(q,.67,.79));
    const punctuation=q-flights[7].land;
    stop.style.opacity=ease(punctuation,-.005,.016);
    const gold=1-ease(punctuation,.012,.085);
    stop.style.color=`rgb(${250+5*gold} ${248-21*gold} ${238-78*gold})`;
    const finished=q>=.83;
    layer.style.visibility=finished?"hidden":"visible";
    if(finished)return;
    if(!geometry)geometry=measure(w,h);
    const {points,scale,unit,period,corners}=geometry;
    const box=tree.getBoundingClientRect();
    const size=Math.min(1.9,Math.max(1.32,unit*.72));
    flights.forEach(({trail,group,glow,star,leave,land,bend,lift},i)=>{
      const pear=i<fruit.length, last=i===7;
      const {from,loft}=points[i];
      let target;
      if(pear){
        const [,x,y,width,height]=placements[i];
        target=[box.left+box.width*(x+.5*width)/100,box.top+box.height*(y+.05*height)/100];
      }else target=last?period:corners[i-5];
      // The constellation lifts as one shape, then opens along eight
      // different arcs. Sample the same curve behind each travelling point
      // to leave a short, tapered line of gold, even on a reverse scrub.
      function at(t) {
        const gather=ease(t,0,.19);
        const flight=ease(t,leave,land);
        const start=arc(from,loft,from[0]<w*.5?-unit*9:-unit*20,-unit*12,gather);
        return arc(start,target,unit*bend,unit*lift,flight);
      }
      const [x,y]=at(q),[mx,my]=at(q-.014),[tx,ty]=at(q-.028);
      const dx=x-tx,dy=y-ty,len=Math.hypot(dx,dy)||1;
      const nx=-dy/len*.65,ny=dx/len*.65;
      const control=`${2*mx-(tx+x)/2} ${2*my-(ty+y)/2}`;
      trail.setAttribute("d",`M${tx} ${ty} Q${control} ${x+nx} ${y+ny} L${x-nx} ${y-ny} Q${control} ${tx} ${ty}`);
      trail.style.opacity=Math.min(.72,len/62)*(1-ease(q,land,land+.022));
      const bloom=ease(q,land-.035,land+.007)*(1-ease(q,land+.007,land+.058));
      let fade=ease(q,land,land+(last?.088:.02));
      let radius=scale+(size-scale)*ease(q,0,.1);
      let px=x,py=y;
      if(pear&&q>=land){
        // Carry the star down the turning fruit to its painted highlight.
        // In these crops the specular facet is just left of the centre.
        const {swell,angle}=growth[i], [,,,width,height]=placements[i];
        const u=-.14*box.width*width/100*swell,v=.48*box.height*height/100*swell;
        px+=u*Math.cos(angle)-v*Math.sin(angle);
        py+=u*Math.sin(angle)+v*Math.cos(angle);
        fade=ease(swell,.04,.68);
        radius*=1-.62*fade;
      }
      group.setAttribute("transform",`translate(${px} ${py}) scale(${radius})`);
      group.style.opacity=1-fade;
      glow.style.opacity=(.45+.55*bloom)*ease(q,0,.09);
      star.setAttribute("transform","scale("+(1+bloom*(last?1.48:.6))+")");
    });
  }
  return {pose,resize(){geometry=null;}};
};
