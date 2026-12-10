const lightingModes = {
  natural:{name:"Scene original",stops:0,red:1,blue:1,contrast:1},
  sunny:{name:"Sunny day",stops:.75,red:1.08,blue:.92,contrast:1.15},
  cloudy:{name:"Overcast day",stops:-.65,red:.95,blue:1.08,contrast:.91},
  golden:{name:"Golden hour",stops:-.6,red:1.21,blue:.73,contrast:1.07},
  night:{name:"Night",stops:-2.35,red:.72,blue:1.26,contrast:1.08}
};
const levels = [
  {name:"Beginner",badge:"Camera basics",description:"Learn what each camera control changes, then make a simple composition."},
  {name:"Intermediate",badge:"Field skills",description:"Put the controls to work with moving subjects, focus, and framing."},
  {name:"Expert",badge:"Manual photographer",description:"Balance light, sharpness, and composition in the same shot."}
];
const lessons = [
  {
    id:"aperture",level:0,title:"Open the aperture",skill:"Aperture",
    city:"Amsterdam, Netherlands",scene:"Flower market",base:[5.6,250,400],subject:[.54,.51],
    concept:"Aperture is the size of the opening in the lens. A lower f-number opens the lens wider. It lets in more light and leaves a thinner band of sharp focus.",
    setup:"Keep the tulips near the center and keep focus on them. Leave shutter speed and ISO alone. Watch the storefront as you change the aperture.",
    checks:[
      {target:"Make a wide-aperture shot at f/2.8 or wider.",test:s=>s.a<=2.8&&s.visible&&s.focused,retry:"Set Aperture to f/2.8 or a smaller number. Keep the tulips in frame and focus on them."},
      {target:"Make a narrow-aperture shot at f/8 or narrower with the same framing and light.",test:(s,p)=>s.a>=8&&sameSetup(s,p)&&s.focused&&s.speed===p.speed&&s.iso===p.iso,retry:"Use f/8 or a higher number. Match the frame, light, focus, shutter speed, and ISO of your first photo."}
    ]
  },
  {
    id:"freeze",level:0,title:"Freeze the action",skill:"Shutter speed",
    city:"New York, USA",scene:"Crosswalk",base:[5.6,250,200],subject:[.42,.63],moving:true,
    concept:"Shutter speed controls how long the camera collects light. A shorter exposure freezes motion more clearly and captures less light.",
    setup:"Watch the taxi cross the viewfinder. Set a fast shutter, then take the shot while it’s in frame. Use Pause motion if you need time to set up.",
    checks:[{target:"Keep the taxi in frame and shoot at 1/500 s or faster.",test:s=>s.speed>=500&&s.visible,retry:"Move Shutter speed toward Faster until it reads 1/500 s or faster. Keep the taxi in the frame."}]
  },
  {
    id:"iso",level:0,title:"See what ISO changes",skill:"ISO",
    city:"Taipei, Taiwan",scene:"Scooter after dusk",base:[5.6,125,400],subject:[.52,.64],
    concept:"ISO controls how the camera amplifies the recorded signal. Higher ISO makes the result brighter and usually makes noise easier to see, especially in shadows.",
    setup:"Keep the scooter and dark shutters in view. Leave aperture and shutter speed steady so you can compare just ISO.",
    checks:[
      {target:"Take a low-ISO reference at ISO 200 or lower.",test:s=>s.iso<=200&&s.visible,retry:"Move ISO toward Less grain until it reads 200 or lower. Keep the scooter visible."},
      {target:"Take a shot at ISO 1600 or higher, changing only ISO.",test:(s,p)=>s.iso>=1600&&sameSetup(s,p)&&s.a===p.a&&s.speed===p.speed,retry:"Use ISO 1600 or higher. Match the first shot’s aperture, shutter speed, framing, and lighting."}
    ]
  },
  {
    id:"thirds",level:0,title:"Use the rule of thirds",skill:"Composition grid",
    city:"Lisbon, Portugal",scene:"Waterfront promenade",base:[5.6,250,400],subject:[.517,.589],
    concept:"A thirds grid divides the frame into nine rectangles. Placing a subject near an intersection gives it space and a clear position.",
    setup:"The dot marks the center of the red coat. Drag it into the outlined grid crossing and wait for the green Ready to shoot message. Either example below will pass.",
    checks:[{target:"With the grid on, move the red-coat dot into a target and take the shot when it turns green.",test:thirdsReady,retry:thirdsDirection}]
  },
  {
    id:"blur",level:1,title:"Let movement blur",skill:"Slow shutter",
    city:"Lisbon, Portugal",scene:"Afternoon tram",base:[5.6,250,400],subject:[.54,.61],moving:true,
    concept:"A moving subject travels farther while the shutter is open. A slower exposure creates a motion trail while still parts of the scene stay sharp.",
    setup:"Watch the tram follow the rails. Keep the camera frame steady and take both shots while the tram is visible. Try f/4, 1/500 s, ISO 800 first, then f/11, 1/15 s, ISO 200.",
    checks:[
      {target:"Capture a sharp tram at 1/500 s or faster.",test:s=>s.speed>=500&&s.visible,retry:"Use 1/500 s or faster, with the tram clearly in the frame."},
      {target:"Capture the moving tram at 1/30 s or slower with similar brightness.",test:(s,p)=>s.visible&&s.speed<=30&&sameSetup(s,p)&&Math.abs(s.ev-p.ev)<=1.5,retry:"Wait for the tram to enter the frame. Use 1/30 s or slower and match the light and framing of your first shot. Adjust aperture or ISO until the meter is within 1.5 EV."}
    ]
  },
  {
    id:"focus",level:1,title:"Choose the focus point",skill:"Focus and depth",
    city:"Melbourne, Australia",scene:"Sidewalk café",base:[5.6,250,400],subject:[.49,.61],
    concept:"Focus determines where the sharpest part of the image sits. A wide aperture makes the difference between that spot and the background easier to see.",
    setup:"Keep the café patron in the frame. Open to f/4 or wider, then tap the person in the viewfinder. You can also use the Focus button to select Subject.",
    checks:[{target:"Focus on the person and capture at f/4 or wider.",test:s=>s.focused&&s.visible&&s.a<=4,retry:"Choose f/4 or lower and move focus onto the café patron. Keep the person in view."}]
  },
  {
    id:"candid",level:1,title:"Catch a candid moment",skill:"Story and timing",
    city:"Mexico City, Mexico",scene:"Morning market",base:[5.6,250,400],subject:[.56,.52],moving:true,
    concept:"A candid tells a story through action and context. The shutter needs to be quick enough to preserve a gesture.",
    setup:"Keep the vendor and some produce visible. Frame at eye level and leave room for the direction of the gesture.",
    checks:[{target:"Focus on the vendor and use 1/500 s or faster while leaving surrounding context.",test:s=>s.speed>=500&&s.focused&&s.visible&&s.zoom<=1.8,retry:"Use 1/500 s or faster, focus on the vendor, and zoom out to 1.8× or less so the market stays in frame."}]
  },
  {
    id:"frame",level:1,title:"Find a frame within a frame",skill:"Foreground and depth",
    city:"Seville, Spain",scene:"Stone arch",base:[5.6,250,400],subject:[.50,.71],
    concept:"A doorway or arch can guide the eye toward a subject. A narrower aperture makes more of that foreground structure readable.",
    setup:"Keep both sides of the stone arch and the person beyond it. Use the wide or classic frame and leave room along the edges.",
    checks:[{target:"Keep both sides of the arch in frame and take the shot at f/8 or narrower.",test:s=>s.a>=8&&s.visible&&s.crop.x/960<=.21&&(s.crop.x+s.crop.w)/960>=.79,retry:"Use f/8 or higher. Zoom out or pan so the arch spans the shot and both stone sides remain visible."}]
  },
  {
    id:"perspective",level:2,title:"Line up a vanishing point",skill:"One-point perspective",
    city:"Paris, France",scene:"Straight avenue",base:[5.6,250,400],subject:[.50,.56],
    concept:"Parallel lines can appear to meet at a vanishing point. Keeping it near the center makes a symmetrical street feel more deliberate.",
    setup:"A sidewalk or the cornice can guide your eye. Center where the lines meet, keep the grid visible, and try f/8 or f/11.",
    checks:[{target:"Center the vanishing point, turn on the grid, and use f/8 or narrower.",test:s=>s.grid&&Math.abs(s.x-.5)<.11&&Math.abs(s.y-.5)<.13&&s.a>=8,retry:"Turn on Grid and pan until the converging lines meet near the center. Use f/8 or higher."}]
  },
  {
    id:"light",level:2,title:"Find the light",skill:"Light and exposure",
    city:"Copenhagen, Denmark",scene:"Side-lit corner",base:[5.6,250,400],subject:[.50,.62],
    concept:"The direction and quality of light shape a subject. Side lighting reveals texture, and a meter gives you a starting point for keeping detail in highlights and shadows.",
    setup:"Switch Lighting to Golden hour. Keep the person in the patch of light and adjust exposure until the meter is close to zero.",
    checks:[{target:"Use Golden hour light, keep the subject in view, and expose within ±0.7 EV.",test:s=>s.light==="golden"&&s.visible&&Math.abs(s.ev)<=.7,retry:"Choose Golden hour and keep the person in frame. Use aperture, shutter, or ISO to bring the meter between −0.7 and +0.7 EV."}]
  },
  {
    id:"night",level:2,title:"Keep motion sharp at night",skill:"Exposure triangle",
    city:"Kyoto, Japan",scene:"Lantern alley",base:[5.6,125,400],subject:[.53,.65],moving:true,
    concept:"In low light, a fast shutter still freezes motion, but it captures less light. A wide aperture and a higher ISO help you keep enough brightness.",
    setup:"Choose Night, frame the cyclist next to the lanterns, and try f/2.8, 1/500 s, ISO 2000. Check the meter before you shoot.",
    checks:[{target:"In Night light, use 1/500 s or faster, f/4 or wider, and stay within ±1 EV.",test:s=>s.light==="night"&&s.speed>=500&&s.a<=4&&Math.abs(s.ev)<=1&&s.visible&&s.focused,retry:"Choose Night, focus on the cyclist, and try f/2.8, 1/500 s, and ISO 2000. Keep the meter within 1 EV of zero."}]
  },
  {
    id:"vertical",level:2,title:"Build a vertical story",skill:"Framing and exposure",
    city:"Valparaíso, Chile",scene:"Hillside stairway",base:[5.6,250,400],subject:[.498,.722],
    concept:"A portrait frame emphasizes height and depth. An off-center subject can provide scale while keeping the viewer’s eye moving through the scene.",
    setup:"Choose Portrait 3:4 and keep the dot on the person inside the outlined area. Try f/8, 1/125 s, ISO 400. Use Example frame to see a crop that works.",
    checks:[{target:"Use Portrait 3:4, keep the person in the target area, and shoot at f/8 or narrower within ±1 EV.",test:verticalReady,retry:verticalHint}]
  }
];

function sameSetup(shot,reference) {
  return reference && shot.ratio===reference.ratio && shot.light===reference.light &&
    ["x","y","w","h"].every(key=>Math.abs(shot.crop[key]-reference.crop[key])<12);
}
const thirdsTolerance=.105;
const lowerThirdsExamples=[
  {id:"left",x:1/3,y:2/3},
  {id:"right",x:2/3,y:2/3}
];
function thirdsTarget({x,y}) {
  const closest=value=>value<=.5?1/3:2/3;
  const tx=closest(x),ty=closest(y);
  const dx=tx-x,dy=ty-y;
  return {x:tx,y:ty,dx,dy,aligned:Math.abs(dx)<=thirdsTolerance&&Math.abs(dy)<=thirdsTolerance};
}
function thirdsReady(shot) {
  return shot.grid&&thirdsTarget(shot).aligned;
}
function thirdsDirection(shot) {
  if(!shot.grid)return "Turn on Grid to see the framing targets.";
  if(thirdsReady(shot))return "Ready to shoot. The red-coat dot is inside the target.";
  const {dx,dy}=thirdsTarget(shot),{crop,width,height}=shot;
  const needsMoreRoom=(delta,origin,size,extent)=>{
    const desired=origin-delta*size;
    return Math.abs(desired-Math.max(0,Math.min(extent-size,desired)))>size*thirdsTolerance;
  };
  if(needsMoreRoom(dx,crop.x,crop.w,width)||needsMoreRoom(dy,crop.y,crop.h,height)){
    return "Zoom in a little, then drag the red-coat dot toward the outlined crossing.";
  }
  const directions=[];
  if(Math.abs(dx)>thirdsTolerance)directions.push(dx<0?"left":"right");
  if(Math.abs(dy)>thirdsTolerance)directions.push(dy<0?"up":"down");
  return "Drag the photo "+directions.join(" and ")+" to bring the red-coat dot into the target.";
}
const verticalTarget={left:.09,right:.91,top:.56,bottom:.82};
function verticalChecks(shot) {
  const {left,right,top,bottom}=verticalTarget;
  return [
    {label:"Portrait 3:4",ok:shot.ratio==="3:4",hint:"Choose Portrait 3:4 under Aspect ratio."},
    {label:"Person in target",ok:shot.x>left&&shot.x<right&&shot.y>=top&&shot.y<=bottom,hint:"Keep the dot on the person inside the outlined area, or use Example frame."},
    {label:"f/8 or narrower",ok:shot.a>=8,hint:"Set Aperture to f/8 or a higher number."},
    {label:"Within ±1 EV",ok:Math.abs(shot.ev)<=1,hint:"Bring the exposure meter within ±1 EV. Try f/8, 1/125 s, and ISO 400 in the original lighting."}
  ];
}
function verticalReady(shot) {
  return verticalChecks(shot).every(check=>check.ok);
}
function verticalHint(shot) {
  return verticalChecks(shot).filter(check=>!check.ok).map(check=>check.hint).join(" ");
}
function readCourseProgress() {
  try {
    const value=JSON.parse(localStorage.getItem("CameraLab.course.v1"));
    return value && typeof value==="object" && !Array.isArray(value)?value:{};
  } catch {return {};}
}
