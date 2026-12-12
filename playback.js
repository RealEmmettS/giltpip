// Each beat is [seconds to reach the pose, position in the native scroll].
// Interpolate velocity through the moving shots, stopping only for a hold.
window.createPlayback = function createPlayback(button, questions, requestRender) {
  const beats = [
    [0,0], [3.5,.016], [1.7,.033], [1.35,.043],    // wipe and enter the orchard
    [2.0,.054], [2.6,.073], [1.4,.082], [1.4,.092], // tighten, settle, let go
    [3.6,.114], [1.5,.123], [1.6,.133], [2.65,.142], // close the hand and carry
    [2.1,.153], [1.6,.160], [1.8,.166], [1.3,.170], [1.8,.176],
    [.95,.181], [1.05,.190], [1.7,.204],            // enter the leaf
    [4.15,.240], [4.4,.279], [4.6,.313],            // three workshop notes
    [1.7,.338], [2.85,.378], [1.2,.397],            // follow the architect's paper
    [3.25,.444], [1.55,.470], [4.5,.508],           // turn the study, read the terms
    [1.6,.529], [3.7,.566], [1.8,.585], [1.6,.606], // pruning and the falling sprig
    ...questions.flatMap((p,i)=>[[i ? 1 : 2.1,p],[4.2,p]]),
    [2.1,.770], [2.1,.827], [4.6,.879], [1.6,.895],
    [2.1,.915], [2.7,.945], [2.8,.974], [2.4,1]
  ];
  const label=button.querySelector("span"), ring=button.querySelector(".elapsed");
  let score, duration, clock=0, lastTick, running=false, position, writtenY, range;
  function setScore(steps) {
    pause();
    position=undefined;
    duration=0;
    score=steps.map(([seconds,p])=>({time:duration+=seconds,p,speed:0}));
    for(let i=1;i<score.length-1;i++){
      const a=score[i-1],b=score[i],c=score[i+1];
      const incoming=(b.p-a.p)/(b.time-a.time),outgoing=(c.p-b.p)/(c.time-b.time);
      // The harmonic mean keeps the curve monotone on either side of a stop.
      if(incoming>0 && outgoing>0)b.speed=2*incoming*outgoing/(incoming+outgoing);
    }
  }
  function sample(time) {
    let i=1;
    while(i<score.length-1 && score[i].time<time)i++;
    const a=score[i-1],b=score[i],dt=b.time-a.time;
    if(a.p===b.p)return a.p;
    const u=(time-a.time)/dt;
    return a.p+(b.p-a.p)*u*u*(3-2*u)+dt*u*(1-u)*((1-u)*a.speed-u*b.speed);
  }
  function seek(p) {
    let lo=0,hi=duration;
    for(let i=0;i<28;i++){
      const mid=(lo+hi)/2;
      if(sample(mid)<p)lo=mid;
      else hi=mid;
    }
    return lo;
  }
  function pause(){
    if(!running)return;
    running=false;
    button.classList.remove("playing");
    label.textContent="Play Naturally";
    ring.setAttribute("stroke-dashoffset",1);
    requestRender();
  }
  function play(){
    const max=document.documentElement.scrollHeight-innerHeight;
    const here=scrollY>=max-1?0:Math.max(0,scrollY/max);
    // Preserve the remaining reading time if paused in the middle of a card.
    if(position===undefined || Math.abs(position-here)*max>1){
      // Pixel rounding can put an arrow-selected stop just past its hold.
      const stop=questions.find(p=>Math.abs(p-here)*max<1);
      clock=seek(stop??here);
    }
    window.scrollTo({top:here*max,behavior:"instant"});
    range=max;
    writtenY=scrollY;
    lastTick=undefined;
    running=true;
    button.classList.add("playing");
    label.textContent="Pause";
    requestRender();
  }
  // Changing orientation can clamp the old scroll offset to the new bottom
  // before a frame runs. Keep the same point in the story across that change.
  function place(p,max) {
    range=max;
    writtenY=Math.round(p*max);
    window.scrollTo({top:writtenY,behavior:"instant"});
  }
  function advance(now,max) {
    // Stay on the current beat after a long paint or an interrupted frame.
    if(lastTick!==undefined)clock=Math.min(duration,clock+Math.min(64,now-lastTick)/1000);
    lastTick=now;
    position=sample(clock);
    if(Math.round(position*max)!==writtenY || range!==max)place(position,max);
    ring.setAttribute("stroke-dashoffset",1-clock/duration);
    if(clock===duration)pause();
    else requestRender();
    return position;
  }
  button.addEventListener("click",()=>running?pause():play());
  for(const type of ["pointerdown","focusin","touchstart"]) {
    document.addEventListener(type,event=>{
      if(!button.contains(event.target))pause();
    },{passive:true,capture:true});
  }
  window.addEventListener("wheel",pause,{passive:true});
  window.addEventListener("keydown",event=>{
    if(event.key==="Escape" || /^(Arrow|Page|Home|End|Tab)/.test(event.key) ||
      (event.key===" " && event.target!==button))pause();
  });
  // Covers dragging the scrollbar and assistive scrolling without a wheel.
  window.addEventListener("scroll",()=>{
    if(running && Math.abs(scrollY-writtenY)>1 &&
      document.documentElement.scrollHeight-innerHeight===range)pause();
  },{passive:true});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
  button.hidden=false;
  return {
    get playing(){return running;},advance,pause,place,
    configure(readingStops){
      // Explicit play in reading mode keeps the static art and document order.
      setScore(readingStops ? readingStops.map((p,i)=>[i===0?0:i===5?13:i===8?21:6,p]) : beats);
    }
  };
};
