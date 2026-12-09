const scenes = {
  kyoto: {city:"Kyoto, Japan", title:"Lantern alley", light:"Blue hour · Moving cyclist", coords:"35.0036,135.7751", base:[4,5,2], subject:[.51,.63], challenge:"Try 1/15 s and 1/500 s. Look for how the slower shutter blends motion around the cyclist."},
  lisbon: {city:"Lisbon, Portugal", title:"Afternoon tram", light:"Late afternoon · Moving tram", coords:"38.7124,-9.1297", base:[5,6,0], subject:[.44,.62], challenge:"Try f/2.8 and f/11. Look at the buildings behind the tram, then adjust another setting to compensate for the change in brightness."},
  "new-york": {city:"New York, USA", title:"Crosswalk", light:"Overcast · Moving taxi", coords:"40.7207,-73.9883", base:[4,6,1], subject:[.52,.68], challenge:"Raise ISO and speed up the shutter by the same number of stops. Compare brightness, grain, and the moving taxi."}
};
const settings = [
  {label:"Aperture", values:[1.4,2,2.8,4,5.6,8,11,16,22], format:x=>"f/"+x, min:"Wider", max:"Narrower", tip:"A low f-number lets in more light and gives you a shallower depth of field. Try f/2.8 to isolate a subject or f/11 to keep more of the scene sharp."},
  {label:"Shutter speed", values:[1/4,1/8,1/15,1/30,1/60,1/125,1/250,1/500,1/1000,1/2000], format:x=>"1/"+Math.round(1/x)+" s", min:"Slower", max:"Faster", tip:"A slower shutter lets in more light and can blur moving subjects. Start at 1/500 s to freeze action, then adjust aperture or ISO if the image is too dark."},
  {label:"ISO", values:[100,200,400,800,1600,3200,6400], format:x=>String(x), min:"Less grain", max:"More grain", tip:"Higher ISO brightens the result by amplifying the captured signal. It can make noise more visible, especially in shadows. Start low when there’s enough light."}
];
const $ = id => document.getElementById(id);
const canvas = $("preview");
const {width, height} = canvas;
const surface = canvas.getContext("2d", {willReadFrequently:true});
const makeLayer = () => Object.assign(document.createElement("canvas"), {width,height});
const base = makeLayer();
const layer = makeLayer();
const noise = new Float32Array(width * height);
let seed = 987653;
for (let i = 0; i < noise.length; i++) {
  seed = (1664525 * seed + 1013904223) >>> 0;
  noise[i] = (seed / 4294967296 - .5) * 2;
}
const linear = Float64Array.from({length:256}, (_,i) => i <= 10 ? i / 3294.6 : ((i/255+.055)/1.055)**2.4);
let sceneId = "kyoto", selected = scenes.kyoto, focus = [...selected.subject], focusMode = 0;
let ready = false, saving = false, frame = 0, imageVersion = 0;
let currentPage = "", galleryVersion = 0, noticeTimer, scoutQuery = "", scoutCoords = "";
let mapKey = "";
try { mapKey = sessionStorage.getItem("streetlight-map-key") || ""; } catch {}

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

function scheduleRender() {
  cancelAnimationFrame(frame);
  if (ready) frame = requestAnimationFrame(render);
}
function values() {
  return sliders.map(({input},i) => settings[i].values[Number(input.value)]);
}
function exposure([aperture,shutter,iso]) {
  const [a,s,i] = selected.base.map((index,row) => settings[row].values[index]);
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
  const samples = 12;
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
function render() {
  if (!ready) return;
  const current = values();
  const [aperture,shutter,iso] = current;
  surface.drawImage(base,0,0);
  const blur = Math.max(0,12 - Math.log2(aperture/1.4)*3);
  if (blur > .5) {
    const ctx = blurred(blur,false);
    softMask(ctx,focus,width*.56,height*.52,false);
    surface.drawImage(layer,0,0);
  }
  const movement = Math.min(49,shutter*225);
  if (movement > 1) {
    const ctx = blurred(movement,true);
    softMask(ctx,selected.subject,width*.21,height*.31,true);
    surface.drawImage(layer,0,0);
  }
  const gain = 2 ** exposure(current);
  const lut = linear.map(value => {
    const scaled = value * gain;
    return scaled <= .0031308 ? scaled * 3294.6 : 255 * (1.055*scaled**(1/2.4)-.055);
  });
  const grain = 1 + Math.log2(iso/100)**2 * 1.15;
  const photo = surface.getImageData(0,0,width,height);
  for (let i=0,j=0; i<photo.data.length; i+=4,j++) {
    const value = noise[j] * grain * (1 - .45 * photo.data[i+1]/255);
    photo.data[i] = lut[photo.data[i]] + value;
    photo.data[i+1] = lut[photo.data[i+1]] + value;
    photo.data[i+2] = lut[photo.data[i+2]] + value;
  }
  surface.putImageData(photo,0,0);
}
function setFocus(point,label) {
  focus = [...point];
  $("focus").textContent = "Focus · " + label;
  $("focus-point").style.left = focus[0]*100 + "%";
  $("focus-point").style.top = focus[1]*100 + "%";
  scheduleRender();
}
function reset() {
  sliders.forEach(({input},i) => {input.value = selected.base[i];});
  focusMode = 0;
  setFocus(selected.subject,"Subject");
  update();
}
function selectScene() {
  sceneId = $("scene").value;
  selected = scenes[sceneId];
  $("scene-name").textContent = selected.city.toUpperCase();
  $("scene-title").textContent = selected.title;
  $("scene-light").textContent = selected.light;
  $("challenge").textContent = selected.challenge;
  $("folder-name").textContent = selected.city;
  ready = false;
  $("capture").disabled = true;
  surface.fillStyle = "#202525";
  surface.fillRect(0,0,width,height);
  reset();
  const version = ++imageVersion;
  const photo = new Image();
  photo.onload = () => {
    if (version !== imageVersion) return;
    const scale = Math.max(width/photo.width,height/photo.height);
    const w = photo.width*scale, h = photo.height*scale;
    base.getContext("2d").drawImage(photo,(width-w)/2,(height-h)/2,w,h);
    ready = true;
    render();
    $("capture").disabled = saving;
  };
  photo.onerror = () => {if (version === imageVersion) notify("The scene could not load. Try another location.");};
  photo.src = "assets/" + sceneId + ".jpg";
}
function notify(message) {
  const notice = $("notice");
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {notice.hidden = true;},6000);
}
function syncError(status) {
  return status === 401 ? "Sign in to ChatGPT on the hosted site to sync photos." : "Photo sync is unavailable. Try again in a moment.";
}
async function capture() {
  if (!ready || saving) return;
  saving = true;
  $("capture").disabled = true;
  const activeId = sceneId, city = selected.city, summary = $("image-settings").textContent;
  try {
    cancelAnimationFrame(frame);
    render();
    const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",.9));
    if (!blob) throw new Error("The camera could not create a JPEG.");
    const response = await fetch("/api/photos?" + new URLSearchParams({scene:activeId,settings:summary}), {
      method:"POST",headers:{"Content-Type":"image/jpeg"},body:blob
    });
    if (!response.ok) throw new Error(syncError(response.status));
    const finder = document.querySelector(".viewfinder");
    finder.classList.remove("flash");
    void finder.offsetWidth;
    finder.classList.add("flash");
    if (currentPage === "library") loadGallery();
    else refreshCount();
    notify("Photo saved in " + city + ".");
  } catch (error) {
    notify(error.message === "Failed to fetch" ? syncError(0) : error.message);
  } finally {
    saving = false;
    $("capture").disabled = !ready;
  }
}

async function photoList() {
  const response = await fetch("/api/photos",{cache:"no-store"});
  if (!response.ok) throw new Error(syncError(response.status));
  return (await response.json()).photos;
}
async function refreshCount() {
  try {$("total").textContent = (await photoList()).length;} catch {}
}
async function loadGallery() {
  const version = ++galleryVersion, folders = $("folders");
  const opened = new Set(Array.from(folders.querySelectorAll("details[open]"),node => node.dataset.scene));
  folders.textContent = "Loading photos…";
  try {
    const photos = await photoList();
    if (version !== galleryVersion) return;
    $("total").textContent = photos.length;
    folders.replaceChildren();
    if (!photos.length) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "Take a practice photo to create your first folder.";
      folders.append(empty);
      return;
    }
    for (const [id,scene] of Object.entries(scenes)) {
      const items = photos.filter(photo => photo.scene === id);
      if (!items.length) continue;
      const folder = document.createElement("details");
      folder.className = "folder";
      folder.dataset.scene = id;
      folder.open = opened.size === 0 || opened.has(id);
      const title = document.createElement("summary"), count = document.createElement("span");
      title.textContent = scene.city;
      count.textContent = items.length + (items.length === 1 ? " photo" : " photos");
      title.append(count);
      const gallery = document.createElement("div");
      gallery.className = "photos";
      for (const photo of items) {
        const card = document.createElement("article");
        card.className = "photo";
        const image = new Image();
        image.loading = "lazy";
        image.src = "/api/photos/" + encodeURIComponent(photo.id);
        image.alt = scene.title + " photographed at " + photo.settings;
        const row = document.createElement("div");
        const info = document.createElement("span"), data = document.createElement("strong"), time = document.createElement("time");
        data.textContent = photo.settings;
        time.dateTime = new Date(photo.date).toISOString();
        time.textContent = new Date(photo.date).toLocaleDateString();
        info.append(data,time);
        const download = document.createElement("a");
        download.href = image.src;
        download.download = id + "-" + photo.id + ".jpg";
        download.textContent = "JPEG";
        download.setAttribute("aria-label","Download " + image.alt);
        row.append(info,download);
        card.append(image,row);
        gallery.append(card);
      }
      folder.append(title,gallery);
      folders.append(folder);
    }
  } catch (error) {if (version === galleryVersion) folders.textContent = error.message;}
}
function showPage() {
  const id = location.hash.slice(1);
  currentPage = ["camera","explore","library"].includes(id) ? id : "camera";
  document.querySelectorAll(".page").forEach(section => {section.hidden = section.id !== currentPage;});
  document.querySelectorAll("nav [data-page]").forEach(button => {
    if (button.dataset.page === currentPage) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  if (currentPage === "library") loadGallery();
}
function scouting(query,coords) {
  scoutQuery = query;
  scoutCoords = coords;
  $("scout-results").hidden = false;
  $("scout-title").textContent = query;
  $("scout-help").textContent = coords ? "Open the panorama to look around and walk where coverage is available." : "In Google Maps, choose a Street View preview or drag Pegman onto a highlighted road where imagery is available.";
  $("maps-link").href = "https://www.google.com/maps/search/?" + new URLSearchParams({api:"1",query});
  $("street-link").hidden = !coords;
  if (coords) $("street-link").href = "https://www.google.com/maps/@?" + new URLSearchParams({api:"1",map_action:"pano",viewpoint:coords});
  showMap();
}
function showMap() {
  $("disconnect").hidden = !mapKey;
  const map = $("map");
  if (!mapKey || !scoutQuery) {
    map.hidden = true;
    map.removeAttribute("src");
    return;
  }
  const mode = scoutCoords ? "streetview" : "place";
  const params = new URLSearchParams(scoutCoords ? {key:mapKey,location:scoutCoords} : {key:mapKey,q:scoutQuery});
  map.src = "https://www.google.com/maps/embed/v1/" + mode + "?" + params;
  map.hidden = false;
}
async function loadHostedMapConfig() {
  try {
    const response = await fetch("/api/maps-config",{cache:"no-store"});
    if (!response.ok) return;
    const {key} = await response.json();
    if (typeof key !== "string" || !/^[A-Za-z0-9_-]{25,80}$/.test(key)) return;
    mapKey = key;
    $("map-config-panel").hidden = true;
    showMap();
  } catch {
    // The Maps links and optional session key work without hosted configuration.
  }
}
for (const scene of Object.values(scenes)) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = scene.city;
  button.addEventListener("click", () => {
    $("place").value = scene.city;
    scouting(scene.city,scene.coords);
  });
  $("scout-presets").append(button);
}
$("search").addEventListener("submit",event => {
  event.preventDefault();
  const query = $("place").value.trim();
  if (!query) return;
  const pair = query.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  const coords = pair && Math.abs(Number(pair[1])) <= 90 && Math.abs(Number(pair[2])) <= 180 ? pair.slice(1).join(",") : "";
  scouting(query,coords);
  if (!mapKey) window.open($("maps-link").href,"_blank","noopener");
});
$("map-config").addEventListener("submit",event => {
  event.preventDefault();
  const input = $("map-key"), key = input.value.trim();
  if (!/^[A-Za-z0-9_-]{25,80}$/.test(key)) {
    $("map-status").textContent = "Enter a valid Google Maps browser key.";
    return;
  }
  mapKey = key;
  try {sessionStorage.setItem("streetlight-map-key",mapKey);} catch {}
  input.value = "";
  $("map-status").textContent = scoutQuery ? "Map requested. Google will display any key or coverage errors in the viewer." : "Key added for this tab. Search or choose a location to load the map.";
  showMap();
});
$("disconnect").addEventListener("click", () => {
  mapKey = "";
  try {sessionStorage.removeItem("streetlight-map-key");} catch {}
  $("map-status").textContent = "Map disconnected.";
  showMap();
});
document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => {
  if (currentPage === button.dataset.page) return;
  location.hash = button.dataset.page;
  window.scrollTo(0,0);
}));
window.addEventListener("hashchange",showPage);
window.addEventListener("pageshow",event => {if (event.persisted) {showPage();refreshCount();}});
$("scene").addEventListener("change",selectScene);
$("reset").addEventListener("click",reset);
$("capture").addEventListener("click",capture);
$("grid-toggle").addEventListener("click", () => {
  $("grid").hidden = !$("grid").hidden;
  $("grid-toggle").setAttribute("aria-pressed",String(!$("grid").hidden));
});
$("focus").addEventListener("click", () => {
  focusMode = (focusMode + 1) % 3;
  if (focusMode === 0) setFocus(selected.subject,"Subject");
  if (focusMode === 1) setFocus([.5,.31],"Background");
  if (focusMode === 2) setFocus([.5,.86],"Foreground");
});
canvas.addEventListener("click",event => {
  const rect = canvas.getBoundingClientRect();
  setFocus([(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height],"Custom");
});
selectScene();
showMap();
showPage();
loadHostedMapConfig();
refreshCount();
