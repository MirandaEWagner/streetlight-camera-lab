const labControls = [
  {id:"exposure",label:"Exposure",min:-2,max:2,step:.05},
  {id:"contrast",label:"Contrast",min:-60,max:60,step:1},
  {id:"highlights",label:"Highlights",min:-60,max:60,step:1},
  {id:"shadows",label:"Shadows",min:-60,max:60,step:1},
  {id:"saturation",label:"Saturation",min:-100,max:100,step:1},
  {id:"warmth",label:"Warmth",min:-50,max:50,step:1}
];
const neutralEdits = Object.fromEntries(labControls.map(({id})=>[id,0]));
let photoDatabase;

function database() {
  if (!photoDatabase) {
    photoDatabase = new Promise((resolve,reject)=>{
      const request=indexedDB.open("CameraLab",1);
      request.onupgradeneeded=()=>{
        for (const name of ["captures","lab","presets"]) request.result.createObjectStore(name,{keyPath:"id"});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error("Close other CameraLab tabs and reload."));
    }).catch(error=>{photoDatabase=undefined;throw error;});
  }
  return photoDatabase;
}
async function storeRequest(name,mode,run) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction(name,mode);
    const request=run(transaction.objectStore(name));
    transaction.oncomplete=()=>resolve(request.result);
    transaction.onabort=()=>reject(transaction.error || new Error("Browser storage unavailable."));
    transaction.onerror=()=>reject(transaction.error || request.error);
  });
}
const records = name=>storeRequest(name,"readonly",store=>store.getAll());
const record = (name,id)=>storeRequest(name,"readonly",store=>store.get(id));
const putRecord = (name,item)=>storeRequest(name,"readwrite",store=>store.put(item));

function imageFromBlob(blob) {
  const url=URL.createObjectURL(blob);
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("This image format could not be opened."));};
    image.src=url;
  });
}
function jpeg(canvas,quality=.9) {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error("The image could not be exported.")),"image/jpeg",quality));
}
function downloadPhoto(blob,name) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}

function setupLab() {
  const canvas=$("lab-preview"), ctx=canvas.getContext("2d");
  const sourceCanvas=document.createElement("canvas"), source=sourceCanvas.getContext("2d");
  let active, sourcePixels, before=false, onlyFavorites=false, paintRequest, selection=0, listVersion=0, presetVersion=0;
  let thumbUrls=[];
  const adjustments=labControls.map(config=>{
    const row=document.createElement("div");
    row.className="setting";
    const heading=document.createElement("div"),label=document.createElement("label"),value=document.createElement("output"),input=document.createElement("input");
    heading.className="setting-top";label.textContent=config.label;label.htmlFor="lab-"+config.id;
    input.id=label.htmlFor;input.type="range";input.min=config.min;input.max=config.max;input.step=config.step;input.value=0;
    value.htmlFor=input.id;heading.append(label,value);row.append(heading,input);$("lab-sliders").append(row);
    input.addEventListener("input",()=>{
      if (!active) return;
      active.edits[config.id]=Number(input.value);
      schedulePaint();
    });
    input.addEventListener("change",()=>saveActive());
    return {config,value,input};
  });
  function syncControls() {
    for (const {config,value,input} of adjustments) {
      input.value=active.edits[config.id];
      const n=Number(input.value);
      value.textContent=(n>0 ? "+" : "")+n+(config.id==="exposure" ? " EV" : "");
      input.setAttribute("aria-valuetext",value.textContent);
    }
    $("lab-compare").textContent=before?"Show edited":"Show original";
    $("lab-compare").setAttribute("aria-pressed",String(before));
    $("lab-favorite").textContent=active.favorite?"★ Favorited":"☆ Favorite";
    $("lab-favorite").setAttribute("aria-pressed",String(active.favorite));
    $("download-edit").disabled=before;
  }
  function renderEdit() {
    if (!sourcePixels || !active) return;
    syncControls();
    if (before) {ctx.drawImage(sourceCanvas,0,0);return;}
    const {exposure,contrast,highlights,shadows,saturation,warmth}=active.edits;
    const gain=2**(exposure*.72), contrastFactor=1+contrast/100, saturationFactor=1+saturation/100;
    const result=ctx.createImageData(canvas.width,canvas.height);
    const raw=sourcePixels.data, out=result.data;
    for(let i=0;i<raw.length;i+=4) {
      const luminance=(raw[i]*.213+raw[i+1]*.715+raw[i+2]*.072)/255;
      const tone=highlights*luminance**3*.65+shadows*(1-luminance)**3*.65;
      const gray=luminance*255;
      const adjust=(channel,temperature)=>((gray+(channel-gray)*saturationFactor)*gain-128)*contrastFactor+128+tone+temperature;
      out[i]=adjust(raw[i],warmth*.62);
      out[i+1]=adjust(raw[i+1],warmth*.10);
      out[i+2]=adjust(raw[i+2],-warmth*.62);
      out[i+3]=255;
    }
    ctx.putImageData(result,0,0);
  }
  function schedulePaint() {
    cancelAnimationFrame(paintRequest);
    paintRequest=requestAnimationFrame(renderEdit);
  }
  async function saveActive() {
    if (!active) return false;
    try {await putRecord("lab",active);return true;}
    catch {notify("Could not save Lab changes in this browser.");return false;}
  }
  async function openPhoto(item) {
    const version=++selection;
    const image=await imageFromBlob(item.blob);
    if (version!==selection) return;
    active={...item,edits:{...neutralEdits,...item.edits}};
    before=false;
    const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=sourceCanvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=sourceCanvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    source.fillStyle="#fff";source.fillRect(0,0,canvas.width,canvas.height);
    source.drawImage(image,0,0,canvas.width,canvas.height);
    sourcePixels=source.getImageData(0,0,canvas.width,canvas.height);
    $("lab-name").textContent=item.title;
    $("photo-note").value=item.note || "";
    $("download-edit").disabled=false;
    $("lab-empty").hidden=true;$("lab-workspace").hidden=false;
    schedulePaint();
  }
  async function importPhoto({id,title,blob,keepOriginal=false}) {
    const existing=await record("lab",id);
    if (existing) {await openPhoto(existing);return;}
    if (!keepOriginal) {
      const image=await imageFromBlob(blob), buffer=document.createElement("canvas");
      const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
      buffer.width=Math.max(1,Math.round(image.naturalWidth*scale));
      buffer.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const drawing=buffer.getContext("2d");
      drawing.fillStyle="#fff";drawing.fillRect(0,0,buffer.width,buffer.height);
      drawing.drawImage(image,0,0,buffer.width,buffer.height);
      blob=await jpeg(buffer,.94);
    }
    const item={id,title,blob,date:Date.now(),edits:{...neutralEdits},note:"",favorite:false};
    await putRecord("lab",item);
    await openPhoto(item);
    refreshPhotos();
  }
  async function refreshPhotos() {
    const version=++listVersion,list=$("lab-photos");
    try {
      const items=(await records("lab")).filter(item=>!onlyFavorites||item.favorite).sort((a,b)=>b.date-a.date);
      if(version!==listVersion)return;
      for(const url of thumbUrls)URL.revokeObjectURL(url);
      thumbUrls=[];list.replaceChildren();
      if(!items.length){list.textContent=onlyFavorites?"No favorites yet.":"No photos in the Lab yet.";return;}
      for(const item of items) {
        const card=document.createElement("button"), image=new Image(), name=document.createElement("span");
        card.className="photo lab-card";
        const url=URL.createObjectURL(item.blob);thumbUrls.push(url);
        image.src=url;image.alt="";image.loading="lazy";
        name.textContent=(item.favorite?"★ ":"")+item.title;
        card.append(image,name);
        card.addEventListener("click",async()=>{
          try {await openPhoto(item);$("lab-name").scrollIntoView({block:"nearest"});}
          catch(error){notify(error.message);}
        });
        list.append(card);
      }
    } catch {if(version===listVersion)list.textContent="Browser storage could not be opened.";}
  }
  async function refreshPresets(selected="") {
    const version=++presetVersion;
    try {
      const presets=await records("presets"), select=$("presets");
      if(version!==presetVersion)return;
      select.replaceChildren(new Option("Choose a preset",""));
      for(const item of presets.sort((a,b)=>a.name.localeCompare(b.name)))select.append(new Option(item.name,item.id));
      select.value=selected;
    } catch {notify("Could not load presets in this browser.");}
  }
  $("upload").addEventListener("change",async event=>{
    const file=event.target.files[0];event.target.value="";
    if(!file)return;
    if(file.size>25*1024*1024){notify("Choose an image under 25 MB.");return;}
    try {await importPhoto({id:crypto.randomUUID(),title:file.name,blob:file});}
    catch(error){notify(error.message || "Could not save the uploaded photo.");}
  });
  $("lab-reset").addEventListener("click",()=>{active.edits={...neutralEdits};schedulePaint();saveActive();});
  $("lab-compare").addEventListener("click",()=>{before=!before;schedulePaint();});
  $("lab-favorite").addEventListener("click",async()=>{
    active.favorite=!active.favorite;
    syncControls();
    await saveActive();
    refreshPhotos();
  });
  $("save-note").addEventListener("click",async()=>{
    active.note=$("photo-note").value;
    if(await saveActive())notify("Photo notes saved.");
  });
  $("favorites-filter").addEventListener("click",()=>{
    onlyFavorites=!onlyFavorites;
    $("favorites-filter").setAttribute("aria-pressed",String(onlyFavorites));
    refreshPhotos();
  });
  $("preset-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const name=$("preset-name").value.trim();
    if(!name)return;
    const id=crypto.randomUUID();
    try {
      await putRecord("presets",{id,name,edits:{...active.edits}});
      $("preset-name").value="";
      await refreshPresets(id);notify("Preset saved.");
    } catch {notify("The preset could not be saved.");}
  });
  $("presets").addEventListener("change",async event=>{
    const id=event.target.value, photo=active;
    if(!id)return;
    try {
      const preset=await record("presets",id);
      if(!preset||photo!==active)return;
      active.edits={...neutralEdits,...preset.edits};
      schedulePaint();saveActive();
    } catch {notify("The preset could not be applied.");}
  });
  $("download-edit").addEventListener("click",async()=>{
    try {
      renderEdit();
      const name=active.title.replace(/\.[^.]+$/,"");
      downloadPhoto(await jpeg(canvas),name+"-edited.jpg");
    } catch (error) {notify(error.message);}
  });
  return {
    refresh(){refreshPhotos();refreshPresets();},
    async fromCapture(photo){
      const blob=photo.blob || await fetch(photoPath(photo.id)).then(response=>{
        if(!response.ok)throw new Error("Could not open this shot.");
        return response.blob();
      });
      await importPhoto({id:"capture-"+photo.id,title:photo.location+" · "+new Date(photo.date).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}),blob,keepOriginal:true});
      go("lab");
    }
  };
}
