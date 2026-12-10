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
let compare=false,motionPlaying=!matchMedia("(prefers-reduced-motion: reduce)").matches,clock=1600,lastRender=0;
let panX=.5,panY=.5,drag,activeChallenge;
let galleryUrls=[];
const presetPlaces={"kyoto":"kyoto","kyoto, japan":"kyoto","lisbon":"lisbon","lisbon, portugal":"lisbon","new york":"new-york","new york, usa":"new-york"};
const photoPath=id=>new URL("api/photos/"+encodeURIComponent(id),document.baseURI).href;
const photosEndpoint=new URL("api/photos",document.baseURI).href;
let session=Promise.resolve(false);
const sliders = settings.map((setting, index) => {
  const row = document.createElement("div");
  row.className = "setting";
  row.innerHTML = '<div class="setting-top"><div><label></label><button class="help" type="button">?</button></div><output></output></div><p class="tip" hidden></p><input type="range" min="0" step="1"><div class="endpoints"><span></span><span></span></div>';
  const input = row.querySelector("input"), help = row.querySelector(".help"), tip = row.querySelector(".tip");
  const label = row.querySelector("label"), output = row.querySelector("output");
  input.id = "setting-" + index;
  input.max = setting.values.length - 1;
  label.htmlFor = input.id;
  label.textContent = setting.label;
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
  input.addEventListener("input", update);
  return {input,output};
});

function values() {
  return sliders.map(({input},i) => settings[i].values[Number(input.value)]);
}
function exposure([aperture,shutter,iso]) {
  const [a, denominator, i] = selected.base;
  const s = 1 / denominator;
  return Math.log2((a/aperture)**2 * (shutter/s) * (iso/i));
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
function tick(time) {
  frame=0;
  if (!ready || currentPage!=="camera") return;
  if (sceneId==="generated" && motionPlaying && lastRender) {
    if(time-lastRender<32){scheduleRender();return;}
    clock+=Math.min(100,time-lastRender);
  }
  lastRender=time;
  render();
  if (sceneId==="generated" && motionPlaying) scheduleRender();
}
function subjectPoint() {
  if(sceneId!=="generated")return selected.subject;
  const speed=selected.walker ? .061 : .137;
  return [((clock*speed+250)%1120-80)/width,selected.riderY-.07];
}
function viewport() {
  const ratio=$("ratio").value.split(":").map(Number);
  const aspect=ratio[0]/ratio[1],zoom=Number($("zoom").value);
  const w=Math.min(width,height*aspect)/zoom,h=w/aspect;
  const x=Math.max(0,Math.min(width-w,panX*width-w/2));
  const y=Math.max(0,Math.min(height-h,panY*height-h/2));
  return {x,y,w,h};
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
  if (!compare) {
    const blur=Math.max(0,10-Math.log2(aperture/1.4)*2.65);
    if(blur>.5) {
      const ctx=blurred(blur,false);
      softMask(ctx,target,width*.48,height*.52,false);
      surface.drawImage(layer,0,0);
    }
    if(sceneId!=="generated") {
      const movement=Math.min(35,shutter*170);
      if(movement>.65) {
        const ctx=blurred(movement,true);
        softMask(ctx,movingSubject,width*.21,height*.31,true);
        surface.drawImage(layer,0,0);
      }
    }
  }
  if(sceneId==="generated") {
    const x=movingSubject[0]*width,y=selected.riderY*height;
    const trail=compare?0:Math.min(54,shutter*210);
    const count=trail>1.2?Math.min(13,Math.ceil(trail/2)+1):1;
    for(let i=count-1;i>=0;i--) {
      surface.globalAlpha=count===1 ? 1 : .28;
      const paint=selected.walker?paintWalker:paintRider;
      paint(surface,x-(count===1 ? 0 : i/(count-1)*trail),y,1.08,clock*.022-i*.1);
    }
    surface.globalAlpha=1;
  }
  if(compare)return;
  const gain=2**exposure(current);
  const lut=linear.map(value=>{
    const scaled=value*gain;
    return scaled<=.0031308?scaled*3294.6:255*(1.055*scaled**(1/2.4)-.055);
  });
  const grain=.65+Math.log2(iso/100)**2*.83;
  const photo=surface.getImageData(0,0,width,height);
  for(let i=0,j=0;i<photo.data.length;i+=4,j++) {
    const value=noise[j]*grain*(1-.45*photo.data[i+1]/255);
    photo.data[i]=lut[photo.data[i]]+value;
    photo.data[i+1]=lut[photo.data[i+1]]+value;
    photo.data[i+2]=lut[photo.data[i+2]]+value;
  }
  surface.putImageData(photo,0,0);
}
function render() {
  if(!ready)return;
  drawEffects();
  const crop=viewport();
  outputContext.drawImage(photoSurface,crop.x,crop.y,crop.w,crop.h,0,0,canvas.width,canvas.height);
  const point=focusMode===0 ? subjectPoint() : focus;
  const left=(point[0]*width-crop.x)/crop.w,top=(point[1]*height-crop.y)/crop.h;
  $("focus-point").hidden=compare||left<0||left>1||top<0||top>1;
  $("focus-point").style.left=left*100+"%";
  $("focus-point").style.top=top*100+"%";
}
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
function setCompare(state) {
  compare=state;
  $("compare").setAttribute("aria-pressed",String(state));
  $("view-mode").textContent=state?"ORIGINAL":"LIVE VIEW";
  scheduleRender();
}
function setGrid(state) {
  $("grid").hidden=!state;
  $("grid-toggle").setAttribute("aria-pressed",String(state));
}
function resetFrame() {
  panX=.5;panY=.5;$("zoom").value=1;$("ratio").value="16:9";
  setFocus(0);updateFinder();
}
function panBy(dx,dy) {
  const {x,y,w,h}=viewport();
  panX=Math.max(w/2,Math.min(width-w/2,x+w/2+dx))/width;
  panY=Math.max(h/2,Math.min(height-h/2,y+h/2+dy))/height;
  scheduleRender();
}
function motionLabel() { $("motion").textContent=motionPlaying?"Pause motion":"Play motion"; }
function selectScene(locationName,subjectType) {
  const normalized=locationName.trim().replace(/\s+/g," ");
  if(!normalized){$("place").focus();return;}
  const key=normalized.toLowerCase();
  const preset=Object.hasOwn(presetPlaces,key)?presetPlaces[key]:undefined;
  const id=!subjectType&&Object.hasOwn(scenes,preset)?preset:"generated";
  sceneId=id;
  const version=++imageVersion;
  ready=false;$("capture").disabled=true;
  lastRender=0;clock=1600;selected=scenes[id] || {
    city:normalized,base:[5.6,250,400],...paintStreet(base.getContext("2d"),normalized,width,height)
  };
  if(subjectType==="walker"){selected.walker=true;selected.light="Illustrated street · Walking subject";}
  $("place").value=selected.city;
  $("scene-name").textContent=selected.city.toUpperCase();
  $("scene-title").textContent=selected.title;
  $("scene-light").textContent=selected.light;
  $("folder-name").textContent=selected.city;
  $("motion").hidden=id!=="generated";
  motionLabel();setCompare(false);resetFrame();
  applyCameraSettings(selected.base);
  const complete=()=>{
    ready=true;$("capture").disabled=saving;render();scheduleRender();
  };
  if(id==="generated"){complete();return;}
  const image=new Image();
  image.onload=()=>{
    if(version!==imageVersion)return;
    const scale=Math.max(width/image.width,height/image.height),w=image.width*scale,h=image.height*scale;
    base.getContext("2d").drawImage(image,(width-w)/2,(height-h)/2,w,h);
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
  const scene=sceneId,place=selected.city,notes=$("image-settings").textContent, challenge=challenges[activeChallenge]?.title || "";
  try {
    setCompare(false);render();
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
    notify("Photo saved in "+place+".");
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
function showChallenge(index,launch=false) {
  if(launch)activeChallenge=index;
  const challenge=challenges[index];
  $("coach-title").textContent=challenge.title;
  $("coach-text").textContent=challenge.task+" "+challenge.angle;
  if(!launch)return;
  if(index===4&&!selected.walker)selectScene(selected.city,"walker");
  if((index===0||index===1||index===9)&&(sceneId!=="generated"||selected.walker))selectScene(selected.city,"rider");
  setCompare(false);applyCameraSettings(challenge.settings);
  if(index===5||index===6)setGrid(true);
  if(index===11){$("ratio").value="3:4";updateFinder();}
  go("camera");
}
for(const [index,challenge] of challenges.entries()) {
  const card=document.createElement("article"),category=document.createElement("span"),title=document.createElement("h2");
  const task=document.createElement("p"),settings=document.createElement("p"),angle=document.createElement("p");
  card.className="section-panel challenge-card";
  category.className="eyebrow";category.textContent=challenge.category;
  title.textContent=challenge.title;task.textContent=challenge.task;
  const [a,s,i]=challenge.settings;
  settings.className="starting-settings";settings.textContent="f/"+a+" · 1/"+s+" s · ISO "+i;
  const technique=document.createElement("p");technique.textContent=challenge.why;
  angle.textContent=challenge.angle;
  card.append(category,title,task,settings,technique,angle,action("Start challenge",()=>showChallenge(index,true)));
  card.lastChild.setAttribute("aria-label","Start challenge: "+challenge.title);
  $("challenge-cards").append(card);
}
function go(page) {
  if(location.hash==="#"+page)return;
  location.hash=page;window.scrollTo(0,0);
}
function showPage() {
  const id=location.hash.slice(1);
  currentPage=["camera","challenges","lab","library"].includes(id)?id:"camera";
  for(const section of document.querySelectorAll(".page"))section.hidden=section.id!==currentPage;
  for(const button of document.querySelectorAll("nav [data-page]")) {
    if(button.dataset.page===currentPage)button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  }
  if(currentPage==="library")loadGallery();
  if(currentPage==="lab")lab.refresh();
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
$("location-form").addEventListener("submit",event=>{event.preventDefault();selectScene($("place").value);});
$("reset").addEventListener("click",()=>{setCompare(false);applyCameraSettings(selected.base);});
$("capture").addEventListener("click",capture);
$("compare").addEventListener("click",()=>setCompare(!compare));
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
showChallenge(0);
selectScene(scenes.kyoto.city);
showPage();
