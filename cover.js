// All pieces share the coordinate system of their own painting crop.
// Nesting the joints keeps the cloth and ewer in their respective hands.
window.createCoverActors = function createCoverActors(stage, actors) {
  function place(element, [left, top, width, height]) {
    Object.assign(element.style, {
      left: left + "%", top: top + "%", width: width + "%", height: height + "%"
    });
  }
  function actor(name) {
    const root = document.createElement("div");
    root.className = "cover-actor " + name;
    place(root, actors[name].box);
    stage.append(root);
    return root;
  }
  function joint(parent, name, x, y) {
    const node = document.createElement("div");
    node.className = "actor-joint " + name;
    node.style.transformOrigin = (100 * x / 300) + "% " + (100 * y / 350) + "%";
    parent.append(node);
    return node;
  }
  function part(node, name, piece) {
    const img = new Image();
    img.alt = "";
    img.className = "actor-part";
    img.loading = "lazy";
    img.decoding = "async";
    img.dataset.partSrc = "assets/art/atelier-" + name + "-" + piece + ".webp";
    place(img, actors[name].parts[piece]);
    node.append(img);
  }
  // These are three overlapping exposures of the same hammered gold, cut
  // from the ground plate along the cloth's measured contact path.
  const workedGold = document.createElement("div");
  workedGold.className = "cover-actor worked-gold";
  place(workedGold, [610 / 1356 * 100, 1174 / 1950 * 100, 100 / 1356 * 100, 132 / 1950 * 100]);
  stage.append(workedGold);
  const goldPatches = [[9, 0, 64, 72], [17, 14, 74, 103], [35, 60, 60, 72]];
  const burnish = goldPatches.map(([x, y, w, h], index) => {
    const image = new Image();
    image.alt = "";
    image.className = "actor-part";
    image.dataset.partSrc = "assets/art/atelier-burnished-" + (index + 1) + ".webp";
    place(image, [x, y / 132 * 100, w, h / 132 * 100]);
    image.style.opacity = "0";
    workedGold.append(image);
    return image;
  });
  // Each area catches the light as the linen clears it in either direction.
  // The patches remain fixed to the photograph as the shoulder returns.
  function afterWipe(turn, contact) {
    const age = turn - contact - Math.floor(turn - contact);
    const rise = Math.min(age / .055, 1);
    const fade = Math.min(Math.max((age - .085) / .34, 0), 1);
    return rise * rise * (3 - 2 * rise) * (1 - fade * fade * (3 - 2 * fade));
  }
  // Three fixed facets on the hammered surface. Each reflects the light
  // briefly as the cloth clears the first patch on its downward stroke.
  const facets = [[650,1205,110,.108],[544,960,82,.165],[594,880,155,.218]]
    .map(([x,y,size,contact])=>{
      const node=document.createElement("i");
      node.className="cover-actor facet";
      place(node,[(x-size/2)/13.56,(y-size/2)/19.5,size/13.56,size/19.5]);
      stage.append(node);
      return {node,contact};
    });
  const polisher = actor("polisher");
  const torso = joint(polisher, "waist", 121, 231);
  const shoulder = joint(torso, "shoulder", 176, 138);
  part(shoulder, "polisher", "upper");
  const elbow = joint(shoulder, "elbow", 207, 119);
  const cloth = joint(elbow, "cloth-fold", 250, 54);
  part(cloth, "polisher", "cloth");
  part(elbow, "polisher", "wrist");
  // Her toga covers the proximal end of the upper arm throughout the wipe.
  part(torso, "polisher", "body");

  const pourer = actor("pourer");
  const liftingArm = joint(pourer, "shoulder", 114, 94);
  part(liftingArm, "pourer", "upper");
  const liftingElbow = joint(liftingArm, "elbow", 95, 157);
  const jug = joint(liftingElbow, "handle", 173, 202);
  part(jug, "pourer", "vessel");
  part(liftingElbow, "pourer", "lower");

  const witness = actor("witness");
  const brush = joint(witness, "shoulder", 111, 166);
  part(brush, "witness", "upper");
  const brushElbow = joint(brush, "elbow", 99, 185);
  part(brushElbow, "witness", "fore");

  // Measure both bones in square source pixels before solving the elbow angle.
  const weightX = 231 / 300, weightY = 327 / 350;
  const ux = (207 - 176) * weightX, uy = (119 - 138) * weightY;
  const vx = (240 - 207) * weightX, vy = (37 - 119) * weightY;
  const upperLength = Math.hypot(ux, uy), lowerLength = Math.hypot(vx, vy);
  const restUpper = Math.atan2(uy, ux);
  const restElbow = Math.atan2(vy, vx) - restUpper;
  const degrees = 180 / Math.PI;
  const rotate = (node, angle) => { node.style.transform = "rotate(" + angle.toFixed(3) + "deg)"; };

  return function pose(scroll, seconds) {
    const phase = scroll * 9.7 + seconds * 1.58;
    const stroke = (1 - Math.cos(phase)) / 2;
    const dx = ux + vx + 30 * stroke + 6 * Math.sin(phase);
    const dy = uy + vy + 49 * stroke - 3 * Math.sin(phase);
    const cosine = (dx * dx + dy * dy - upperLength ** 2 - lowerLength ** 2) / (2 * upperLength * lowerLength);
    const bend = -Math.acos(Math.max(-1, Math.min(1, cosine)));
    const lift = Math.atan2(dy, dx) - Math.atan2(lowerLength * Math.sin(bend), upperLength + lowerLength * Math.cos(bend));
    rotate(torso, 3.6 * stroke);
    rotate(shoulder, (lift - restUpper) * degrees);
    rotate(elbow, (bend - restElbow) * degrees);
    rotate(cloth, 3 * Math.sin(phase - .55) - 5 * stroke);
    const turn = phase / (2 * Math.PI);
    for (let i = 0; i < burnish.length; i++) {
      const pass = .035 + .213 * i;
      burnish[i].style.opacity = (.84 * Math.max(afterWipe(turn, pass), afterWipe(turn, 1 - pass))).toFixed(3);
    }
    for(const {node,contact} of facets){
      const age=(turn+1-contact)%1;
      const flash=age<.166 ? Math.sin(Math.PI*age/.166)**2 : 0;
      node.style.opacity=flash.toFixed(3);
      if(flash)node.style.transform=`scale(${.35+.65*flash}) rotate(${age*85-10}deg)`;
    }

    const scoop = (1 - Math.cos(scroll * 7.8 + seconds * 1.13)) / 2;
    const upper = -14 * scoop, lower = -20 * scoop;
    rotate(liftingArm, upper);
    rotate(liftingElbow, lower);
    rotate(jug, 25 * scoop - upper - lower);
    const dab = scroll * 10 + seconds * 1.7;
    rotate(brush, 4 * Math.sin(dab));
    rotate(brushElbow, 8 * Math.sin(dab - .42) - 3 * Math.sin(2 * dab));
  };
};
