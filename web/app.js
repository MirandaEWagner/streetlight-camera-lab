const scenes = {
  kyoto:{city:"Kyoto, Japan",title:"Lantern alley",light:"Blue hour · Cyclist",base:[5.6,125,400],subject:[.51,.63]},
  lisbon:{city:"Lisbon, Portugal",title:"Afternoon tram",light:"Late afternoon · Tram",base:[8,250,100],subject:[.44,.62]},
  "new-york":{city:"New York, USA",title:"Crosswalk",light:"Overcast · Taxi",base:[5.6,250,200],subject:[.52,.68]}
};
const settings = [
  {label:"Aperture",values:[1.4,1.6,1.8,2,2.2,2.5,2.8,3.2,3.5,4,4.5,5,5.6,6.3,7.1,8,9,10,11,13,14,16,18,20,22],format:x=>"f/"+x,min:"Wider",max:"Narrower",tip:"A lower f-number lets in more light and gives you a shallower depth of field. Try f/2.8 to isolate a subject or f/11 to keep more of the scene sharp."},
  {label:"Shutter speed",values:[4,5,6,8,10,13,15,20,25,30,40,50,60,80,100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000].map(n=>1/n),format:x=>"1/"+Math.round(1/x)+" s",min:"Slower",max:"Faster",tip:"A slower shutter lets in more light and blurs moving subjects. Start at 1/500 s to freeze action, then adjust aperture or ISO if the image is too dark."},
  {label:"ISO",values:[100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000,2500,3200,4000,5000,6400],format:x=>String(x),min:"Less grain",max:"More grain",tip:"Higher ISO brightens the preview and can make noise more visible. Start low when there is enough light."}
];
const $ = id=>document.getElementById(id);
const canvas=$("preview"), outputContext=canvas.getContext("2d");
const width=960,height=540;
const makeLayer=()=>Object.assign(document.createElement("canvas"),{width,height});
const base=makeLayer(),layer=makeLayer(),photoSurface=makeLayer();
const vehicleSprite=makeLayer(),vehicleExposure=makeLayer();
const surface=photoSurface.getContext("2d",{willReadFrequently:true});
const noise=new Float32Array(width*height);
let seed=987653;
for (let i=0;i<noise.length;i++) {
  seed=(1664525*seed+1013904223)>>>0;
  noise[i]=(seed/4294967296-.5)*2;
}
const linear=Float64Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
let sceneId="kyoto",selected=scenes.kyoto,focus=[...selected.subject],focusMode=0;
let ready=false,saving=false,frame=0,imageVersion=0,currentPage="",galleryVersion=0,noticeTimer;
let activeVehicle,motionPlaying=!matchMedia("(prefers-reduced-motion: reduce)").matches,clock=1600,lastRender=0;
let panX=.5,panY=.5,drag,activeLesson,attempt=[],lessonRun=0,lightMode="natural";
let courseProgress=readCourseProgress();
const completed = lesson=>Boolean(courseProgress[lesson.id]?.completed);
const courseComplete=()=>lessons.every(completed);
let galleryUrls=[];
const presetPlaces={"kyoto":"kyoto","kyoto, japan":"kyoto","lisbon":"lisbon","lisbon, portugal":"lisbon","new york":"new-york","new york, usa":"new-york"};
const photoPath=id=>new URL("api/photos/"+encodeURIComponent(id),document.baseURI).href;
const photosEndpoint=new URL("api/photos",document.baseURI).href;
let session=Promise.resolve(false);
const dialIcons=["ƒ","◷","ISO"];
const dialNames=["Lens aperture","Shutter speed","ISO"];
const sliders = settings.map((setting, index) => {
  const row = document.createElement("div");
  row.className = "setting";
  row.innerHTML = '<div class="setting-top"><div><label></label><button class="help" type="button">?</button></div><output></output></div><p class="tip" hidden></p><input type="range" min="0" step="1"><div class="endpoints"><span></span><span></span></div>';
  const input = row.querySelector("input"), help = row.querySelector(".help"), tip = row.querySelector(".tip");
  const label = row.querySelector("label"), output = row.querySelector("output");
  input.id = "setting-" + index;
  input.max = setting.values.length - 1;
  label.htmlFor = input.id;
  const icon=document.createElement("span");
  icon.className="dial-icon";
  icon.setAttribute("aria-hidden","true");
  icon.textContent=dialIcons[index];
  label.append(icon,setting.label);
  output.htmlFor = input.id;
  tip.id = "tip-" + index;
  tip.textContent = setting.tip;
  help.setAttribute("aria-label", setting.label + " help");
  help.setAttribute("aria-expanded", "false");
  help.setAttribute("aria-controls", tip.id);
  help.addEventListener("click", () => {
    tip.hidden = !tip.hidden;
    help.setAttribute("aria-expanded", String(!tip.hidden));
  });
  const [min,max] = row.querySelectorAll(".endpoints span");
  min.textContent = setting.min;
  max.textContent = setting.max;
  $("sliders").append(row);
  input.addEventListener("input", () => {
    update();
    showDialCoach(index);
  });
  return {input,output};
});

function values() {
  return sliders.map(({input},i) => settings[i].values[Number(input.value)]);
}
function exposure([aperture,shutter,iso]) {
  const [a, denominator, i] = selected.base;
  const s = 1 / denominator;
  return Math.log2((a/aperture)**2 * (shutter/s) * (iso/i)) + lightingModes[lightMode].stops;
}
function update() {
  const current = values();
  const tags = current.map((value,i) => settings[i].format(value));
  sliders.forEach(({input,output},i) => {
    output.textContent = tags[i];
    input.setAttribute("aria-valuetext",tags[i]);
  });
  $("image-settings").textContent = tags.slice(0,2).join(" · ") + " · ISO " + tags[2];
  const ev = exposure(current);
  $("ev").textContent = (ev >= .05 ? "+" : "") + (Math.abs(ev) < .05 ? 0 : ev).toFixed(1) + " EV";
  $("needle").style.left = 50 + Math.min(3,Math.max(-3,ev)) * 50/3 + "%";
  scheduleRender();
}
function softMask(ctx,[x,y],rx,ry,inside) {
  ctx.save();
  ctx.translate(x*width,y*height);
  ctx.scale(rx,ry);
  const mask = ctx.createRadialGradient(0,0,.28,0,0,1);
  mask.addColorStop(0,inside ? "black" : "transparent");
  mask.addColorStop(1,inside ? "transparent" : "black");
  ctx.fillStyle = mask;
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillRect(-x*width/rx,-y*height/ry,width/rx,height/ry);
  ctx.restore();
}
function blurred(radius, horizontal) {
  const ctx = layer.getContext("2d");
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(base,0,0);
  if(!horizontal && "filter" in ctx) {
    ctx.save();
    ctx.filter="blur("+radius+"px)";
    ctx.drawImage(base,0,0);
    ctx.restore();
    return ctx;
  }
  const samples = 8;
  ctx.save();
  for (let i = 0; i < samples; i++) {
    const angle = i * Math.PI * 2 / samples;
    const x = horizontal ? radius*(2*i/(samples-1)-1) : Math.cos(angle)*radius;
    const y = horizontal ? 0 : Math.sin(angle)*radius;
    ctx.globalAlpha = 1 / (i + 2);
    ctx.drawImage(base,x,y);
  }
  ctx.restore();
  return ctx;
}

function scheduleRender() {
  if (ready && !frame) frame=requestAnimationFrame(tick);
}
function motionAvailable() { return sceneId==="generated" || Boolean(activeVehicle); }
function tick(time) {
  frame=0;
  if (!ready || currentPage!=="camera" || $("badge-dialog").open) return;
  if (motionAvailable() && motionPlaying && lastRender) {
    if(time-lastRender<32){scheduleRender();return;}
    clock+=Math.min(100,time-lastRender);
  }
  lastRender=time;
  render();
  if (motionAvailable() && motionPlaying) scheduleRender();
}
function subjectPoint() {
  if(activeVehicle){
    const pose=activeVehicle.pose(clock);
    return [pose.x,pose.y-activeVehicle.focusHeight*pose.scale];
  }
  if(sceneId!=="generated")return selected.subject;
  const speed=selected.walker ? .061 : .137;
  return [((clock*speed+250)%1120-80)/width,selected.riderY-.07];
}
function frameCrop(format,zoom,centerX,centerY) {
  const ratio=format.split(":").map(Number);
  const aspect=ratio[0]/ratio[1];
  const w=Math.min(width,height*aspect)/zoom,h=w/aspect;
  const x=Math.max(0,Math.min(width-w,centerX*width-w/2));
  const y=Math.max(0,Math.min(height-h,centerY*height-h/2));
  return {x,y,w,h};
}
function viewport() {
  return frameCrop($("ratio").value,Number($("zoom").value),panX,panY);
}
function projectPoint(crop,[x,y]) {
  return {x:(x*width-crop.x)/crop.w,y:(y*height-crop.y)/crop.h};
}
function updateFinder() {
  const crop=viewport(), fw=Math.floor(Math.min(width,height*crop.w/crop.h)),fh=Math.round(fw*crop.h/crop.w);
  if(canvas.width!==fw||canvas.height!==fh){canvas.width=fw;canvas.height=fh;}
  $("finder").style.aspectRatio=fw+" / "+fh;
  $("finder").style.maxWidth=Math.round(560*fw/fh)+"px";
  $("zoom-value").textContent=Number($("zoom").value).toFixed(2).replace(/0$/,"")+"×";
  scheduleRender();
}
function drawEffects() {
  const current=values(),[aperture,shutter,iso]=current;
  const movingSubject=subjectPoint(), target=focusMode===0?movingSubject:focus;
  surface.drawImage(base,0,0);
  const blur=Math.max(0,11-Math.log2(aperture/1.4)*3.2);
  if(blur>.5) {
    const ctx=blurred(blur,false);
    softMask(ctx,target,width*.48,height*.52,false);
    surface.drawImage(layer,0,0);
  }
  if(activeVehicle) {
    paintVehicle(surface,vehicleSprite,vehicleExposure,activeVehicle,clock,shutter);
  } else if(sceneId!=="generated"&&selected.moving!==false) {
    const movement=Math.min(35,shutter*170);
    if(movement>.65) {
      const ctx=blurred(movement,true);
      softMask(ctx,movingSubject,width*.21,height*.31,true);
      surface.drawImage(layer,0,0);
    }
  }
  if(sceneId==="generated") {
    const x=movingSubject[0]*width,y=selected.riderY*height;
    const trail=Math.min(54,shutter*210);
    const count=trail>1.2?Math.min(13,Math.ceil(trail/2)+1):1;
    for(let i=count-1;i>=0;i--) {
      surface.globalAlpha=count===1 ? 1 : .28;
      const paint=selected.walker?paintWalker:paintRider;
      paint(surface,x-(count===1 ? 0 : i/(count-1)*trail),y,1.08,clock*.022-i*.1);
    }
    surface.globalAlpha=1;
  }
  const gain=2**exposure(current), light=lightingModes[lightMode];
  const [red,green,blue]=[light.red,1,light.blue].map(channel=>linear.map(value=>{
    const scaled=Math.max(0,value*gain*channel);
    const encoded=scaled<=.0031308?scaled*3294.6:255*(1.055*scaled**(1/2.4)-.055);
    return (encoded-128)*light.contrast+128;
  }));
  const grain=.65+Math.log2(iso/100)**2*.83;
  const photo=surface.getImageData(0,0,width,height);
  for(let i=0,j=0;i<photo.data.length;i+=4,j++) {
    const value=noise[j]*grain*(1-.45*photo.data[i+1]/255);
    photo.data[i]=red[photo.data[i]]+value;
    photo.data[i+1]=green[photo.data[i+1]]+value;
    photo.data[i+2]=blue[photo.data[i+2]]+value;
  }
  surface.putImageData(photo,0,0);
}
function render() {
  if(!ready)return;
  drawEffects();
  const crop=viewport();
  outputContext.drawImage(photoSurface,crop.x,crop.y,crop.w,crop.h,0,0,canvas.width,canvas.height);
  const point=focusMode===0 ? subjectPoint() : focus;
  const focusPosition=projectPoint(crop,point);
  const useThirdsGuide=activeLesson?.id==="thirds",useVerticalGuide=activeLesson?.id==="vertical";
  const focusBox=$("focus-point");
  focusBox.hidden=((useThirdsGuide||useVerticalGuide)&&focusMode===0)||!pointInFrame(focusPosition);
  positionOverlay(focusBox,focusPosition);
  if(useThirdsGuide)updateThirdsGuide(crop);
  if(useVerticalGuide)updateVerticalGuide();
}
function pointInFrame({x,y}) {
  return x>=0&&x<=1&&y>=0&&y<=1;
}
function positionOverlay(element,{x,y}) {
  element.style.left=x*100+"%";
  element.style.top=y*100+"%";
}
function framingState(crop=viewport()) {
  return {...projectPoint(crop,subjectPoint()),crop,width,height,grid:!$("grid").hidden};
}
function updateThirdsGuide(crop=viewport()) {
  const shot=framingState(crop), target=$("thirds-target"), marker=$("thirds-subject"), hint=$("thirds-hint");
  const goal=thirdsTarget(shot),aligned=thirdsReady(shot);
  target.hidden=!shot.grid;
  marker.hidden=!pointInFrame(shot);
  positionOverlay(target,goal);
  positionOverlay(marker,shot);
  target.classList.toggle("aligned",aligned);
  hint.classList.toggle("aligned",aligned);
  const message=thirdsDirection(shot);
  if(hint.textContent!==message)hint.textContent=message;
}
const verticalItems=["Portrait","Subject","Aperture","Exposure"].map(()=>{
  const item=document.createElement("li");
  $("vertical-checklist").append(item);
  return item;
});
function updateVerticalGuide() {
  const shot=captureState(),checks=verticalChecks(shot),aligned=checks.every(check=>check.ok);
  const target=$("vertical-target"),marker=$("vertical-subject"),status=$("vertical-status");
  target.hidden=shot.ratio!=="3:4";
  marker.hidden=!pointInFrame(shot);
  positionOverlay(marker,shot);
  target.classList.toggle("aligned",checks[1].ok);
  $("vertical-guide").classList.toggle("aligned",aligned);
  const message=aligned?"Ready to shoot. All four requirements are met.":checks.find(check=>!check.ok).hint;
  if(status.textContent!==message)status.textContent=message;
  checks.forEach(({label,ok},i)=>{
    const text=(ok?"✓ ":"○ ")+label;
    if(verticalItems[i].textContent!==text)verticalItems[i].textContent=text;
    verticalItems[i].classList.toggle("done",ok);
  });
}
$("use-vertical-example").addEventListener("click",()=>{
  if(activeLesson?.id!=="vertical")return;
  $("ratio").value="3:4";
  $("zoom").value=1;
  panX=selected.subject[0];panY=.5;
  setFocus(0);updateFinder();
  canvas.focus({preventScroll:true});
  canvas.scrollIntoView({block:"nearest"});
});
function thirdsExampleFrame(example) {
  const zoom=1.4,ratio="16:9",[x,y]=selected.subject;
  return {zoom,ratio,centerX:x+(.5-example.x)/zoom,centerY:y+(.5-example.y)/zoom};
}
function drawThirdsExamples() {
  for(const example of lowerThirdsExamples){
    const {zoom,ratio,centerX,centerY}=thirdsExampleFrame(example);
    const crop=frameCrop(ratio,zoom,centerX,centerY), sample=$("thirds-example-"+example.id);
    sample.getContext("2d").drawImage(base,crop.x,crop.y,crop.w,crop.h,0,0,sample.width,sample.height);
  }
  $("thirds-examples").hidden=false;
}
for(const example of lowerThirdsExamples){
  $("use-thirds-"+example.id).addEventListener("click",()=>{
    if(activeLesson?.id!=="thirds"||!ready)return;
    const {zoom,ratio,centerX,centerY}=thirdsExampleFrame(example);
    $("zoom").value=zoom;
    $("ratio").value=ratio;
    panX=centerX;panY=centerY;
    setGrid(true);setFocus(0);updateFinder();
    canvas.focus({preventScroll:true});
    canvas.scrollIntoView({block:"nearest"});
  });
}
$("show-thirds-examples").addEventListener("click",()=>{
  $("thirds-examples-title").focus({preventScroll:true});
  $("thirds-examples").scrollIntoView({block:"nearest"});
});
function applyCameraSettings([a,s,i]) {
  [a,1/s,i].forEach((value,row)=>{sliders[row].input.value=settings[row].values.indexOf(value);});
  update();
}
function setFocus(mode,point) {
  focusMode=mode;
  if(point)focus=point;
  $("focus").textContent="Focus · "+["Subject","Background","Foreground","Custom"][mode];
  scheduleRender();
}
function setGrid(state) {
  $("grid").hidden=!state;
  $("grid-toggle").setAttribute("aria-pressed",String(state));
  scheduleRender();
}
function resetFrame() {
  panX=.5;panY=.5;$("zoom").value=activeLesson?.id==="thirds"?1.5:1;$("ratio").value="16:9";
  setFocus(0);updateFinder();
}
function panBy(dx,dy) {
  const {x,y,w,h}=viewport();
  panX=Math.max(w/2,Math.min(width-w/2,x+w/2+dx))/width;
  panY=Math.max(h/2,Math.min(height-h/2,y+h/2+dy))/height;
  scheduleRender();
}
function motionLabel() { $("motion").textContent=motionPlaying?"Pause motion":"Play motion"; }
function selectScene(locationName,subjectType,lesson) {
  const normalized=locationName.trim().replace(/\s+/g," ");
  if(!normalized){$("place").focus();return;}
  const key=normalized.toLowerCase();
  const preset=Object.hasOwn(presetPlaces,key)?presetPlaces[key]:undefined;
  const id=lesson ? lesson.id : (!subjectType&&Object.hasOwn(scenes,preset)?preset:"generated");
  sceneId=id;
  const version=++imageVersion;
  ready=false;activeVehicle=undefined;$("capture").disabled=true;
  lastRender=0;clock=1600;
  selected=lesson ? {city:lesson.city,title:lesson.scene,light:lesson.skill,base:lesson.base,subject:lesson.subject,moving:!!lesson.moving,lesson:true} : scenes[id] || {
    city:normalized,base:[5.6,250,400],...paintStreet(base.getContext("2d"),normalized,width,height)
  };
  if(subjectType==="walker"){selected.walker=true;selected.light="Illustrated street · Walking subject";}
  $("place").value=selected.city;
  $("scene-name").textContent=selected.city.toUpperCase();
  $("scene-title").textContent=selected.title;
  $("scene-light").textContent=selected.light;
  $("folder-name").textContent=selected.city;
  $("motion").hidden=id!=="generated";
  motionLabel();resetFrame();
  applyCameraSettings(selected.base);
  const complete=()=>{
    ready=true;$("capture").disabled=saving;render();scheduleRender();
    if(id==="thirds")drawThirdsExamples();
  };
  if(id==="generated"){complete();return;}
  const image=new Image();
  image.onload=async()=>{
    if(version!==imageVersion)return;
    let background=image;
    const vehicle=vehicleScenes[id];
    if(vehicle) {
      const street=new Image();
      street.src="assets/"+vehicle.background;
      try {
        await street.decode();
        if(version!==imageVersion)return;
        makeVehicleSprite(vehicleSprite,image,vehicle);
        activeVehicle=vehicle;
        background=street;
        $("motion").hidden=false;
      } catch {
        if(version!==imageVersion)return;
        notify(vehicle.name+" motion could not load. The still scene is available.");
      }
    }
    const scale=Math.max(width/background.width,height/background.height),w=background.width*scale,h=background.height*scale;
    base.getContext("2d").drawImage(background,(width-w)/2,(height-h)/2,w,h);
    complete();
  };
  image.onerror=()=>{if(version===imageVersion)notify("This practice scene could not load. Try another location.");};
  image.src="assets/"+id+".jpg";
}
function notify(message) {
  const notice=$("notice");notice.textContent=message;notice.hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true;},5500);
}
async function capture() {
  if(!ready||saving)return;
  saving=true;$("capture").disabled=true;
  const lesson=activeLesson, run=lessonRun, captured=lesson ? captureState() : null;
  const scene=selected.lesson?"generated":sceneId,place=selected.city,notes=$("image-settings").textContent,challenge=lesson?.title || "";
  try {
    render();
    const blob=await jpeg(canvas);
    if(await session) {
      const response=await fetch(photosEndpoint+"?"+new URLSearchParams({scene,location:place,settings:notes,challenge}),{method:"POST",headers:{"Content-Type":"image/jpeg"},body:blob});
      if(!response.ok)throw new Error("Could not sync this capture. Try again.");
    } else {
      await putRecord("captures",{id:crypto.randomUUID(),location:place,settings:notes,blob,date:Date.now(),challenge});
    }
    const finder=$("finder");
    finder.classList.remove("flash");void finder.offsetWidth;finder.classList.add("flash");
    if(currentPage==="library")loadGallery();
    if (lesson && lessonRun===run) assessCapture(lesson,captured);
    else notify("Photo saved in "+place+".");
  } catch(error) {notify(error.message || "Could not save the photo.");}
  finally {saving=false;$("capture").disabled=!ready;}
}
async function photoList() {
  const local=await records("captures").catch(()=>[]);
  if(!await session)return local;
  try {
    const response=await fetch(photosEndpoint,{cache:"no-store"});
    if(!response.ok)throw new Error();
    return local.concat((await response.json()).photos.map(photo=>({...photo,location:photo.location||scenes[photo.scene]?.city||"Practice photos"})));
  } catch {notify("Synced photos could not be loaded. Showing browser photos.");return local;}
}
function action(label,callback) {
  const button=document.createElement("button");
  button.type="button";button.textContent=label;button.addEventListener("click",callback);
  return button;
}
async function loadGallery() {
  const version=++galleryVersion,folders=$("folders");
  folders.textContent="Loading photos…";
  const photos=(await photoList()).sort((a,b)=>b.date-a.date);
  if(version!==galleryVersion)return;
  for(const url of galleryUrls)URL.revokeObjectURL(url);
  galleryUrls=[];folders.replaceChildren();
  if(!photos.length){const empty=document.createElement("p");empty.className="empty";empty.textContent="Take a practice photo to create your first folder.";folders.append(empty);return;}
  const groups=new Map();
  for(const photo of photos) {
    const key=photo.location.toLocaleLowerCase();
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(photo);
  }
  for(const group of groups.values()) {
    const folder=document.createElement("details"),heading=document.createElement("summary"),gallery=document.createElement("div");
    folder.open=true;folder.className="folder";gallery.className="photos";
    const count=document.createElement("span");count.textContent=group.length+(group.length===1?" photo":" photos");
    heading.textContent=group[0].location;heading.append(count);
    for(const photo of group) {
      const card=document.createElement("article"),image=new Image(),meta=document.createElement("div"),actions=document.createElement("div");
      card.className="photo";image.loading="lazy";image.alt=photo.location+" practice shot";
      const src=photo.blob?URL.createObjectURL(photo.blob):photoPath(photo.id);
      if(photo.blob)galleryUrls.push(src);
      image.src=src;meta.textContent=photo.settings;meta.className="capture-meta";
      if(photo.challenge){const label=document.createElement("small");label.textContent=photo.challenge;meta.append(label);}
      const download=document.createElement("a");
      download.href=src;download.download="CameraLab-"+photo.id+".jpg";download.textContent="JPEG";
      actions.append(action("Edit in Photo Lab",async()=>{try{await lab.fromCapture(photo);}catch(error){notify(error.message);}}),download);
      card.append(image,meta,actions);gallery.append(card);
    }
    folder.append(heading,gallery);folders.append(folder);
  }
}
function showDialCoach(index) {
  const [a,s,iso]=values();
  const speed=Math.round(1/s);
  const advice=[
    a<=4 ? "The lens opening is wider. More light enters, and the background softens around your focus point." : a>=8 ? "The lens opening is narrower. Less light enters, and more of the scene looks sharp." : "This middle aperture gives some background separation. Compare it with f/2.8 and f/8.",
    speed>=500 ? "A short exposure freezes action, but gives the sensor less time to collect light." : speed<=30 ? "A longer exposure brightens the image. Look for a trail around the moving subject." : "This middle shutter speed can keep a still scene sharp. Try a faster shutter for moving people.",
    iso>=1250 ? "The signal is more amplified. The image gets brighter, and grain is easier to see in darker areas." : "Less amplification keeps grain subtle. Open the aperture or slow the shutter if the scene is too dark."
  ];
  $("dial-coach-title").textContent=dialNames[index]+" · "+settings[index].format([a,s,iso][index]);
  $("dial-coach-text").textContent=advice[index];
  const iris=$("dial-iris");
  iris.hidden=index!==0;
  iris.style.setProperty("--iris-size",Math.round(9+39*Math.min(1,1.4/a)**.7)+"px");
  $("dial-coach").hidden=false;
}
function setGuide(state) {
  $("view-guide").hidden=!state;
  $("show-view-guide").setAttribute("aria-pressed",String(state));
}
function captureState() {
  const crop=viewport(), subject=subjectPoint(), focusedAt=focusMode===0?subject:focus;
  const framing=framingState(crop),{x,y}=framing;
  const [a,shutter,iso]=values();
  return {
    ...framing,a,speed:Math.round(1/shutter),iso,ev:exposure(values()),
    ratio:$("ratio").value,zoom:Number($("zoom").value),light:lightMode,
    visible:x>.09&&x<.91&&y>.1&&y<.9,
    focused:Math.hypot(focusedAt[0]-subject[0],focusedAt[1]-subject[1])<.12
  };
}
function updateProgress() {
  const count=lessons.filter(completed).length;
  $("course-meter").value=count;
  $("course-count").textContent=count+" of "+lessons.length+" lessons complete";
  const next=lessons.find(lesson=>!completed(lesson));
  $("next-lesson").textContent=next ? (activeLesson===next ? "Show setup tip" : "Continue course") : "View completion screen";
  for(const option of $("lesson-select").querySelectorAll('option[data-lesson]')){
    const lesson=lessons.find(entry=>entry.id===option.value);
    option.textContent=(completed(lesson)?"✓ ":"")+lesson.title;
  }
}
function renderCheckpoints() {
  const list=$("checkpoints");
  list.replaceChildren();
  if(!activeLesson)return;
  activeLesson.checks.forEach(({target},index)=>{
    const item=document.createElement("li"),status=document.createElement("span");
    const done=index<attempt.length;
    status.className="check-status";
    status.textContent=done?"✓ Done":index===attempt.length?"Current":"Upcoming";
    item.classList.toggle("done",done);
    item.append(status,document.createTextNode(target));
    list.append(item);
  });
  $("lesson-badge").hidden=!completed(activeLesson);
}
const badgeDesigns={
  aperture:["🌷","#f39593","Aperture explorer","Compared two lens openings to see how aperture changes depth of field."],
  freeze:["🚕","#ffd268","Action stopper","Timed a fast shutter to capture the taxi in motion."],
  iso:["◒","#b9a4ff","Signal detective","Compared low and high ISO to see the tradeoff between brightness and grain."],
  thirds:["▦","#8cd9c7","Thirds spotter","Placed your subject near a grid intersection."],
  blur:["≋","#edb481","Motion storyteller","Captured a sharp subject and then gave its movement a visible trail."],
  focus:["⌖","#b1d8ec","Focus finder","Used a wide aperture and selected the subject as your focus point."],
  candid:["▣","#eeb2a0","Street observer","Kept the vendor’s gesture sharp while preserving the market around them."],
  frame:["⌂","#e5c58b","Frame finder","Used a foreground arch to guide the eye toward the subject."],
  perspective:["◇","#b1c4f2","Perspective guide","Used leading lines to point toward a centered vanishing point."],
  light:["☀","#ffc475","Light seeker","Used golden-hour light and adjusted exposure to keep detail in the shot."],
  night:["☾","#c6c0ff","Night photographer","Balanced aperture, shutter speed, and ISO to capture a cyclist at night."],
  vertical:["▯","#bad486","Vertical storyteller","Used a portrait frame to show the height of the street."]
};
function badgeArt(lesson) {
  const [icon,color]=badgeDesigns[lesson.id];
  const art=document.createElement("div"),image=new Image(),emblem=document.createElement("span");
  art.className="badge-art";
  art.style.setProperty("--badge-color",color);
  art.setAttribute("aria-hidden","true");
  image.src="assets/"+lesson.id+".jpg";image.alt="";
  emblem.className="badge-emblem";emblem.textContent=icon;
  art.append(image,emblem);
  return art;
}
function revealBadge(lesson,justEarned=false,milestone=false,courseFinished=false) {
  const detail=$("badge-dialog"), [, ,name,description]=badgeDesigns[lesson.id];
  $("badge-illustration").replaceChildren(badgeArt(lesson));
  $("badge-kicker").textContent=(justEarned?"BADGE EARNED":"EARNED BADGE")+" · "+levels[lesson.level].name.toUpperCase();
  $("badge-title").textContent=name;
  $("badge-message").textContent=description;
  $("badge-milestone").hidden=!milestone;
  $("badge-milestone").textContent=milestone?"★ "+levels[lesson.level].badge+" milestone": "";
  detail.dataset.courseFinished=String(courseFinished);
  $("badge-keep").textContent=justEarned?"Keep practicing":"Close";
  $("badge-keep").hidden=courseFinished;
  $("badge-collection-link").textContent=courseFinished?"See completion screen":"View earned badges";
  $("badge-collection-link").hidden=!courseFinished&&currentPage==="challenges";
  if(!detail.open)detail.showModal();
}
$("badge-dialog").addEventListener("close",()=>{
  const detail=$("badge-dialog");
  if(detail.dataset.courseFinished==="true"){
    detail.dataset.courseFinished="false";
    go("complete");
    return;
  }
  lastRender=0;scheduleRender();
});
for(const id of ["dismiss-badge","badge-keep"])$(id).addEventListener("click",()=>$("badge-dialog").close());
$("badge-collection-link").addEventListener("click",()=>{
  const detail=$("badge-dialog"),courseFinished=detail.dataset.courseFinished==="true";
  detail.close();
  if(courseFinished)return;
  go("challenges");
  requestAnimationFrame(()=>$("earned-title").focus());
});
function showEarnedBadges() {
  const shelf=$("earned-badges"),earned=lessons.filter(completed);
  shelf.replaceChildren();
  shelf.hidden=earned.length===0;
  $("empty-badges").hidden=earned.length>0;
  $("badge-count").textContent=earned.length+" / "+lessons.length;
  for(const lesson of earned) {
    const name=badgeDesigns[lesson.id][2],label=document.createElement("span");
    label.className="badge-card-name";label.textContent=name;
    const card=action("",()=>revealBadge(lesson));
    card.className="badge-card";
    card.setAttribute("aria-label","View "+name+" badge");
    card.append(badgeArt(lesson),label);
    shelf.append(card);
  }
}
function assessCapture(lesson,shot) {
  const feedback=$("checkpoint-result");
  feedback.hidden=false;
  feedback.className="checkpoint-result";
  const checkpoint=lesson.checks[attempt.length];
  if(!checkpoint) {feedback.textContent="Photo saved. You’ve already met all the checkpoints in this run.";return;}
  if(!checkpoint.test(shot,attempt[0])){
    feedback.classList.add("retry");
    const retry=typeof checkpoint.retry==="function"?checkpoint.retry(shot):checkpoint.retry;
    feedback.textContent="Photo saved. Try again. "+retry;
  } else {
    attempt.push(shot);
    const done=attempt.length===lesson.checks.length;
    feedback.classList.add("passed");
    if(done){
      courseProgress={...courseProgress,...readCourseProgress()};
      const newlyEarned=!completed(lesson);
      courseProgress[lesson.id]={completed:true};
      const milestone=newlyEarned&&lessons.filter(item=>item.level===lesson.level).every(completed);
      let persisted=true;
      try{localStorage.setItem("CameraLab.course.v1",JSON.stringify(courseProgress));}
      catch{persisted=false;}
      feedback.textContent=persisted ? (newlyEarned ? "Lesson complete. Badge earned." : "Lesson complete. You already earned this badge.") : "Lesson complete for this session. Browser storage could not save your badge.";
      updateProgress();
      $("advance-lesson").hidden=false;
      if(newlyEarned)revealBadge(lesson,true,milestone,courseComplete());
      if(currentPage==="challenges")showCoursePath();
    } else {
      feedback.textContent="Checkpoint passed. Next, "+lesson.checks[attempt.length].target.replace(/^[A-Z]/,character=>character.toLowerCase());
    }
    renderCheckpoints();
  }
  if(!$("badge-dialog").open)feedback.scrollIntoView({block:"nearest"});
}
function openLesson(lesson,navigate=true) {
  activeLesson=lesson;
  lessonRun++;
  attempt=[];
  lightMode="natural";
  $("light-mode").value=lightMode;
  $("lesson-select").value=lesson?.id || "";
  $("location-form").hidden=Boolean(lesson);
  $("lesson-coach").hidden=!lesson;
  $("show-view-guide").hidden=!lesson;
  $("checkpoint-result").hidden=true;
  $("advance-lesson").hidden=true;
  $("dial-coach").hidden=true;
  const thirds=lesson?.id==="thirds",vertical=lesson?.id==="vertical";
  $("camera").dataset.lesson=lesson?.id || "";
  $("thirds-examples").hidden=true;
  $("thirds-target").hidden=true;
  $("thirds-subject").hidden=true;
  $("thirds-hint").hidden=!thirds;
  $("show-thirds-examples").hidden=!thirds;
  $("thirds-hint").textContent="";
  $("vertical-guide").hidden=!vertical;
  $("use-vertical-example").hidden=!vertical;
  $("vertical-target").hidden=true;
  $("vertical-subject").hidden=true;
  if(vertical){
    const {left,right,top,bottom}=verticalTarget,style=$("vertical-target").style;
    style.inset=top*100+"% "+(1-right)*100+"% "+(1-bottom)*100+"% "+left*100+"%";
  }
  setGrid(thirds);
  setGuide(Boolean(lesson));
  if(lesson) {
    $("lesson-level").textContent=levels[lesson.level].name+" · "+lesson.skill;
    $("coach-title").textContent=lesson.title;
    $("coach-text").textContent=lesson.concept;
    $("view-guide-text").textContent=lesson.setup;
    selectScene(lesson.city,undefined,lesson);
    renderCheckpoints();
    const dialIndex={Aperture:0,"Shutter speed":1,ISO:2,"Slow shutter":1}[lesson.skill];
    if(dialIndex!==undefined)showDialCoach(dialIndex);
  } else {
    selectScene(freeLocation);
  }
  updateProgress();
  if(navigate)go("camera");
}
function showCoursePath() {
  $("show-completion").hidden=!courseComplete();
  showEarnedBadges();
  const path=$("course-levels");
  path.replaceChildren();
  const next=lessons.find(lesson=>!completed(lesson));
  for(const [index,level] of levels.entries()){
    const group=lessons.filter(lesson=>lesson.level===index),passed=group.filter(completed).length;
    const section=document.createElement("section"),heading=document.createElement("div"),title=document.createElement("h2");
    const detail=document.createElement("p"),badge=document.createElement("span"),cards=document.createElement("div");
    section.className="course-level";heading.className="level-heading";cards.className="challenge-cards";
    title.textContent=level.name;detail.textContent=level.description;
    badge.className="course-badge";badge.classList.toggle("earned",passed===group.length);
    badge.textContent=passed===group.length?"★ "+level.badge:passed+" / "+group.length+" complete";
    heading.append(title,badge);section.append(heading,detail,cards);
    for(const lesson of group){
      const card=document.createElement("article"),image=new Image(),copy=document.createElement("div");
      const status=document.createElement("span"), name=document.createElement("h3"),description=document.createElement("p");
      card.className="section-panel challenge-card";copy.className="challenge-copy";
      image.alt="";image.loading="lazy";image.src="assets/"+lesson.id+".jpg";
      status.className="course-badge";
      status.classList.toggle("earned",completed(lesson));
      status.textContent=completed(lesson)?"✓ Badge earned":lesson===next?"Up next":"Not completed";
      name.textContent=lesson.title;
      description.textContent=lesson.concept;
      const start=action(completed(lesson)?"Practice again":"Start lesson",()=>openLesson(lesson));
      start.setAttribute("aria-label",(completed(lesson)?"Practice again: ":"Start lesson: ")+lesson.title);
      copy.append(status,name,description,start);card.append(image,copy);cards.append(card);
    }
    path.append(section);
  }
}
let freeLocation=scenes.kyoto.city;
for(const [index,level] of levels.entries()){
  const group=document.createElement("optgroup");group.label=level.name;
  for(const lesson of lessons.filter(item=>item.level===index)){
    const option=new Option(lesson.title,lesson.id);option.dataset.lesson="true";group.append(option);
  }
  $("lesson-select").append(group);
}
$("lesson-select").addEventListener("change",event=>openLesson(lessons.find(lesson=>lesson.id===event.target.value)));
function advanceCourse(){
  const next=lessons.find(lesson=>!completed(lesson));
  if(!next){go("complete");return;}
  if(next===activeLesson){setGuide(true);$("finder").scrollIntoView({block:"nearest"});return;}
  openLesson(next);
}
$("next-lesson").addEventListener("click",advanceCourse);
$("advance-lesson").addEventListener("click",()=>{advanceCourse();window.scrollTo(0,0);});
$("close-view-guide").addEventListener("click",()=>{setGuide(false);$("show-view-guide").focus();});
$("show-view-guide").addEventListener("click",()=>setGuide($("view-guide").hidden));
$("close-dial-coach").addEventListener("click",()=>{$("dial-coach").hidden=true;});
$("light-mode").addEventListener("change",event=>{
  lightMode=event.target.value;update();
  $("dial-iris").hidden=true;
  $("dial-coach-title").textContent=lightingModes[lightMode].name;
  const stops=lightingModes[lightMode].stops;
  $("dial-coach-text").textContent=stops===0?"The scene is back to its original lighting. This is your reference for the exposure meter.":stops>0?"The scene has more light. Use a faster shutter, a narrower aperture, or lower ISO if highlights look too bright.":"The scene is darker. Try a wider aperture, a slower shutter, or higher ISO to maintain brightness.";
  $("dial-coach").hidden=false;
});
function go(page) {
  if(location.hash==="#"+page)return;
  location.hash=page;window.scrollTo(0,0);
}
function showCompletion() {
  $("completion-total").textContent=lessons.length;
  const list=$("completion-levels");
  list.replaceChildren(...levels.map(({name})=>{
    const item=document.createElement("li");
    item.textContent="✓ "+name;
    return item;
  }));
  $("completion-title").focus({preventScroll:true});
}
$("completion-practice").addEventListener("click",()=>openLesson());
function showPage() {
  const id=location.hash.slice(1);
  currentPage=id==="complete"?(courseComplete()?"complete":"challenges"):
    ["camera","challenges","lab","library"].includes(id)?id:"camera";
  for(const section of document.querySelectorAll(".page"))section.hidden=section.id!==currentPage;
  for(const button of document.querySelectorAll("nav [data-page]")) {
    if(button.dataset.page===(currentPage==="complete"?"challenges":currentPage))button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  }
  if(currentPage==="library")loadGallery();
  if(currentPage==="lab")lab.refresh();
  if(currentPage==="challenges")showCoursePath();
  if(currentPage==="complete")showCompletion();
  if(currentPage==="camera"){lastRender=0;scheduleRender();}
}
const lab=setupLab();
session=fetch(new URL("api/session",document.baseURI),{cache:"no-store"})
  .then(response=>response.ok?response.json():{signedIn:false})
  .then(({signedIn})=>{
    if(signedIn)$("folder-storage").textContent="New captures sync with your ChatGPT account. Older guest captures stay in this browser.";
    return signedIn===true;
  }).catch(()=>false);
for(const button of document.querySelectorAll("[data-page]"))button.addEventListener("click",()=>go(button.dataset.page));
window.addEventListener("hashchange",showPage);
$("location-form").addEventListener("submit",event=>{event.preventDefault();freeLocation=$("place").value;selectScene(freeLocation);});
$("reset").addEventListener("click",()=>applyCameraSettings(selected.base));
$("capture").addEventListener("click",capture);
$("grid-toggle").addEventListener("click",()=>setGrid($("grid").hidden));
$("frame-reset").addEventListener("click",resetFrame);
$("ratio").addEventListener("change",updateFinder);
$("zoom").addEventListener("input",updateFinder);
$("motion").addEventListener("click",()=>{motionPlaying=!motionPlaying;lastRender=0;motionLabel();scheduleRender();});
$("focus").addEventListener("click",()=>{
  const mode=(focusMode+1)%3;
  setFocus(mode,mode===1?[.5,.29]:[.5,.88]);
});
canvas.addEventListener("pointerdown",event=>{
  if(event.button!==0)return;
  canvas.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false};
});
canvas.addEventListener("pointermove",event=>{
  if(drag?.id!==event.pointerId)return;
  if(!drag.moved&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<4)return;
  const {w,h}=viewport(),rect=canvas.getBoundingClientRect();
  panBy((drag.x-event.clientX)*w/rect.width,(drag.y-event.clientY)*h/rect.height);
  drag.x=event.clientX;drag.y=event.clientY;drag.moved=true;
});
canvas.addEventListener("pointerup",event=>{
  if(drag?.id!==event.pointerId)return;
  if(!drag.moved) {
    const {x,y,w,h}=viewport(),rect=canvas.getBoundingClientRect();
    setFocus(3,[(x+(event.clientX-rect.left)*w/rect.width)/width,(y+(event.clientY-rect.top)*h/rect.height)/height]);
  }
  drag=undefined;
});
canvas.addEventListener("pointercancel",()=>{drag=undefined;});
canvas.addEventListener("keydown",event=>{
  const directions={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};
  if(!Object.hasOwn(directions,event.key))return;
  event.preventDefault();panBy(...directions[event.key]);
});
const requestedLesson=new URLSearchParams(location.search).get("lesson");
const initialLesson=lessons.find(lesson=>lesson.id===requestedLesson)||lessons.find(lesson=>!completed(lesson))||lessons[0];
openLesson(initialLesson,false);
showPage();
