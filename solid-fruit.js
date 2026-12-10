// The split pear and the architectural model use fixed textured surfaces.
// All vertices are built once in the fruit's own coordinate system.
window.createSolidFruit = function createSolidFruit(group, options) {
  const study=options.study, half=!study;
  const box=study?[-93,-202,186,290]:[134,34,134,211];
  const paintPlane=group.closest(".scene").querySelector(study?".model-solids":".hand-solids");
  const surface=document.createElement("div");surface.className="solid-fruit";surface.hidden=true;
  let committed=!!study,posed=false;
  const canvas=document.createElement("canvas");
  canvas.width=box[2]*(study?3:4);canvas.height=box[3]*(study?3:4);
  surface.append(canvas);
  const fallback=Array.from(group.children);
  fallback.forEach(el=>el.classList.add("solid-poster"));
  let gl,program,angleLocation,count,loading,ready=false,last=NaN,requested=study?.56:Math.PI/2;
  let sources,geometry,drawSoftware;
  function mesh() {
    const vertices=[],segments=48;
    const radius=[0,.26,.34,.39,.44,.52,.63,.76,.87,.95,1,.99,.94,.85,.70,.48,0];
    // Cross sections measured on the harvest photograph, in its native 707 ×
    // 1770 canvas. The cut therefore carries the very same gold hammer marks.
    const harvest=[[174,325,325],[177,314,344],[180,283,376],[184,269,385],[189,260,393],[198,248,402],[210,238,412],[222,230,420],[235,223,427],[248,216,433],[261,211,438],[274,207,442],[287,203,446],[300,200,449],[313,197,452],[326,193,455],[339,189,460],[352,184,464],[365,177,471],[378,170,478],[391,161,486],[404,152,495],[417,144,503],[430,135,510],[443,129,517],[456,123,523],[469,119,527],[482,115,531],[495,111,534],[508,109,536],[521,108,538],[534,107,538],[547,107,538],[560,108,537],[573,110,535],[586,113,532],[599,116,529],[612,120,525],[625,126,519],[638,132,512],[651,140,504],[664,149,495],[677,160,484],[690,173,471],[703,188,456],[719,214,429],[725,229,414],[730,269,394],[732,310,378],[733,343,343]];
    const unit=144/557;
    const cut=options.contour?.filter(row=>row[0]>=91);
    const rings=study?Array.from({length:65},(_,index)=>{
      const t=index/4,i=Math.min(15,Math.floor(t)),f=t-i;
      const a=radius[Math.max(0,i-1)],b=radius[i],c=radius[i+1],d=radius[Math.min(16,i+2)];
      const r=67*(b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a))));
      return [-166+166*index/64,-r,r];
    }):harvest;
    function vertex(ring,angle,material,cap=false) {
      const [y,l,r]=ring,mid=(l+r)/2,rad=(r-l)/2;
      const across=Math.cos(angle),x=mid+rad*across,z=cap?0:rad*Math.sin(angle);
      if(study)return [x,y,z,x/136+.5,1+y/166,x/136+.5,z/136+.5,0];
      const cheek=options.right?r-325.22:325.22-l;
      const depth=cap?0:Math.max(0,cheek)*Math.sin(angle);
      const projected=325.22+(options.right?-depth:depth);
      const cutY=91+(y-174)*(232-91)/(733-174);
      const i=Math.min(cut.length-2,Math.max(0,Math.floor((cutY-91)/3)));
      const mix=(a,b)=>a+(b-a)*(cutY-cut[i][0])/(cut[i+1][0]-cut[i][0]);
      const left=mix(cut[i][1],cut[i+1][1]),right=mix(cut[i][2],cut[i+1][2]);
      const faceX=left+(right-left)*(.5+.482*across);
      return [(x-325.22)*unit,(y-460.2)*unit,depth*unit,(projected-98)/446,y/735,faceX/300,cutY/338,material];
    }
    function quad(a,b,c,d){vertices.push(...a,...b,...c,...a,...c,...d);}
    function strip(rows,arc,material) {
      for(let i=0;i<rows.length-1;i++){
        const a=rows[i],b=rows[i+1];
        for(let j=0;j<segments;j++){
          const u=arc*j/segments,v=arc*(j+1)/segments;
          quad(vertex(a,u,material),vertex(a,v,material),vertex(b,v,material),vertex(b,u,material));
        }
        if(half&&material===0)quad(vertex(a,0,1,true),vertex(a,Math.PI,1,true),vertex(b,Math.PI,1,true),vertex(b,0,1,true));
      }
    }
    strip(rings,half?-Math.PI:2*Math.PI,0);
    if(half&&options.right){
      // The original woody stalk stays on the right cheek. Its plane leans
      // diagonally out of the cut so a quarter-turn shows its other bearing.
      function stalk(x,y){
        const dx=(x-325.22)*unit;
        return [-dx*.46,(y-460.2)*unit,-dx,(x-98)/446,y/735,0,0,0];
      }
      quad(stalk(305,0),stalk(407,0),stalk(407,177),stalk(305,177));
    }
    return new Float32Array(vertices);
  }
  function compile(type,source) {
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    return shader;
  }
  function restorePoster(){
    ready=false;surface.remove();group.classList.remove("solid-mounted");
  }
  function show(){
    last=NaN;ready=true;paintPlane.append(surface);turn(requested);
    if(committed)commit();
  }
  function commit(){
    committed=true;surface.hidden=!posed;group.classList.add("solid-mounted");
  }
  // Canvas sits between two SVG paint planes. A native canvas nested in an
  // SVG foreignObject loses its ancestor transforms in WebKit's compositor.
  // Both the poster and the canvas receive this same pose in artwork units.
  function place(x,y,roll=0,sx=1,sy=sx,ax=0,ay=0,opacity=1){
    group.setAttribute("transform",`translate(${x} ${y}) rotate(${roll}) scale(${sx} ${sy}) translate(${-ax} ${-ay})`);
    group.style.opacity=opacity;
    surface.style.width=box[2]+"px";surface.style.height=box[3]+"px";surface.style.opacity=opacity;
    surface.style.transform=`translate(${x}px,${y}px) rotate(${roll}deg) scale(${sx},${sy}) translate(${box[0]-ax}px,${box[1]-ay}px)`;
    posed=true;surface.hidden=!committed;
  }
  // The same triangles and UVs work without a graphics context. Rasterize
  // only when the pose changes, into a small backing store in object space.
  function enableSoftware(){
    if(!sources){restorePoster();return;}
    const target=document.createElement("canvas"),density=1.5;
    const w=target.width=Math.round(box[2]*density),h=target.height=Math.round(box[3]*density);
    const ctx=target.getContext("2d");if(!ctx){restorePoster();return;}
    const textures=sources.map(image=>{
      const sample=document.createElement("canvas");sample.width=image.naturalWidth;sample.height=image.naturalHeight;
      const cx=sample.getContext("2d",{willReadFrequently:true});cx.drawImage(image,0,0);
      const data=cx.getImageData(0,0,sample.width,sample.height);
      return {width:data.width,height:data.height,data:data.data,packed:new Uint32Array(data.data.buffer)};
    });
    const pixels=ctx.createImageData(w,h),depth=new Float32Array(w*h),vertices=geometry;
    const pos=new Float32Array(vertices.length/8*3);
    const texA=textures[0],texB=textures[1],color=pixels.data,packed=new Uint32Array(color.buffer);
    drawSoftware=angle=>{
      const c=Math.cos(angle),s=Math.sin(angle),v=Math.max(0,Math.min(1,(s-.65)/.33)),plan=v*v*(3-2*v);
      for(let i=0,j=0;i<vertices.length;i+=8,j+=3){
        const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
        const d=study?c*z-s*y:c*z-s*x,scale=study?850/(850-d):1;
        const px=study?x*scale:c*x+s*z,py=study?(c*y+s*z)*scale:y;
        pos[j]=(px+(study?0:201)-box[0])*w/box[2];
        pos[j+1]=(py+(study?0:161)-box[1])*h/box[3];pos[j+2]=d;
      }
      color.fill(0);depth.fill(-Infinity);
      for(let i=0,j=0;i<vertices.length;i+=24,j+=9){
        const ax=pos[j],ay=pos[j+1],bx=pos[j+3],by=pos[j+4],cx=pos[j+6],cy=pos[j+7];
        const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
        if(Math.abs(det)<.025)continue;
        const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
        const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
        const uX=(by-cy)/det,uY=(cx-bx)/det,vX=(cy-ay)/det,vY=(ax-cx)/det;
        const za=pos[j+2]-pos[j+8],zb=pos[j+5]-pos[j+8],zc=pos[j+8],blend=study?plan:vertices[i+7];
        const base=blend===1?texB:texA,uv=blend===1?i+5:i+3,mixed=blend>0&&blend<1;
        for(let y=y0;y<=y1;y++){
          let a=uX*(x0+.5-cx)+uY*(y+.5-cy),b=vX*(x0+.5-cx)+vY*(y+.5-cy);
          for(let x=x0,idx=y*w+x0;x<=x1;x++,idx++,a+=uX,b+=vX){
            const k=1-a-b,d=zc+za*a+zb*b;
            if(a<-.00001||b<-.00001||k<-.00001||d<depth[idx])continue;
            const u=a*vertices[uv]+b*vertices[uv+8]+k*vertices[uv+16];
            const v=a*vertices[uv+1]+b*vertices[uv+9]+k*vertices[uv+17];
            const texel=Math.min(base.height-1,Math.max(0,v*base.height|0))*base.width+Math.min(base.width-1,Math.max(0,u*base.width|0));
            if(!mixed){
              if(base.data[texel*4+3]>30){packed[idx]=base.packed[texel];depth[idx]=d;}
              continue;
            }
            const u2=a*vertices[i+5]+b*vertices[i+13]+k*vertices[i+21];
            const v2=a*vertices[i+6]+b*vertices[i+14]+k*vertices[i+22];
            const ia=texel*4;
            const ib=4*(Math.min(texB.height-1,Math.max(0,v2*texB.height|0))*texB.width+Math.min(texB.width-1,Math.max(0,u2*texB.width|0)));
            const alpha=(1-blend)*texA.data[ia+3]+blend*texB.data[ib+3];
            if(alpha<31)continue;
            const dest=idx*4;color[dest+3]=alpha;depth[idx]=d;
            for(let n=0;n<3;n++)color[dest+n]=(1-blend)*texA.data[ia+n]+blend*texB.data[ib+n];
          }
        }
      }
      ctx.putImageData(pixels,0,0);
    };
    surface.replaceChildren(target);show();
  }
  async function prepare(){
    const files=study?["model-pear","model-pear-plan"]:
      ["harvest-rind","hand-"+options.side+"-flesh"];
    const images=sources=await Promise.all(files.map(async name=>{
      const image=new Image();image.src="assets/art/"+name+".webp";await image.decode();return image;
    }));
    geometry=mesh();
    gl=canvas.getContext("webgl",{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
    if(!gl){enableSoftware();return;}
    canvas.addEventListener("webglcontextlost",enableSoftware,{once:true});
    const vertex=compile(gl.VERTEX_SHADER,`attribute vec3 position;attribute vec2 uv,plan;
      attribute float material;uniform vec2 orientation;varying vec2 vUV,vPlan;varying float face;
      void main(){float c=orientation.x,s=orientation.y;vec3 p=position;
        vec3 v=${study?"vec3(p.x,c*p.y+s*p.z,c*p.z-s*p.y)":"vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x)"};
        ${study?"float w=1.-v.z/850.;gl_Position=vec4(v.x/93.,-(v.y+57.*w)/145.,-v.z/430.,w);":
        "gl_Position=vec4(v.x/67.,-(v.y+21.5)/105.5,-v.z/160.,1.);"}
        vUV=uv;vPlan=plan;face=material;}`);
    const fragment=compile(gl.FRAGMENT_SHADER,`precision mediump float;
      uniform sampler2D skin,inside;uniform highp vec2 orientation;varying vec2 vUV,vPlan;varying float face;
      void main(){vec4 color=mix(texture2D(skin,vUV),texture2D(inside,vPlan),
        ${study?"smoothstep(.65,.98,orientation.y)":"face"});
        if(color.a<.12)discard;gl_FragColor=vec4(color.rgb*color.a,color.a);}`);
    program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    const parallel=gl.getExtension("KHR_parallel_shader_compile");
    if(parallel){
      while(!gl.isContextLost()&&!gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR)){
        await new Promise(resolve=>setTimeout(resolve,12));
      }
    }
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    gl.deleteShader(vertex);gl.deleteShader(fragment);gl.useProgram(program);
    const vertices=geometry;count=vertices.length/8;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(const [name,size,offset] of [["position",3,0],["uv",2,3],["plan",2,5],["material",1,7]]){
      const loc=gl.getAttribLocation(program,name);if(loc<0)continue;
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,32,offset*4);
    }
    images.forEach((image,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.uniform1i(gl.getUniformLocation(program,i?"inside":"skin"),i);
    });
    angleLocation=gl.getUniformLocation(program,"orientation");
    gl.enable(gl.DEPTH_TEST);gl.viewport(0,0,canvas.width,canvas.height);
    show();
  }
  function turn(angle){
    requested=angle;if(!ready||last===angle)return;
    last=angle;
    if(drawSoftware){drawSoftware(angle);return;}
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(angleLocation,Math.cos(angle),Math.sin(angle));gl.drawArrays(gl.TRIANGLES,0,count);
  }
  return {turn,place,commit,get ready(){return ready;},
    warm(){return loading??=prepare().catch(()=>{try{enableSoftware();}catch{restorePoster();}});}};
};
