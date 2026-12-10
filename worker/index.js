const scenes = new Set(["kyoto","lisbon","new-york"]);
const MAX_BYTES = 1024 * 1024;
const json = (value,status = 200) => Response.json(value,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function ownerPrefix(user) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(user));
  return Array.from(new Uint8Array(digest),n => n.toString(16).padStart(2,"0")).join("") + "/";
}
async function readJpeg(request) {
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES || !request.body) return null;
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part,offset);
    offset += part.byteLength;
  }
  if (size < 5 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[size-2] !== 255 || bytes[size-1] !== 217) return null;
  return bytes;
}
async function photoApi(request,url,env) {
  const user = request.headers.get("oai-authenticated-user-id");
  if (!user) return json({error:"Sign-in required."},401);
  if (!env.PHOTOS) return json({error:"Photo storage unavailable."},503);
  const prefix = await ownerPrefix(user);
  if (url.pathname === "/api/photos") {
    if (request.method === "POST") {
      const site = request.headers.get("Sec-Fetch-Site");
      const origin = request.headers.get("Origin");
      if (site ? site !== "same-origin" : origin && origin !== url.origin) return json({error:"Forbidden origin."},403);
      const scene = url.searchParams.get("scene"), settings = url.searchParams.get("settings") || "";
      const location = (url.searchParams.get("location") || "").trim();
      const challenge = (url.searchParams.get("challenge") || "").trim();
      const supportedScene = scenes.has(scene) || (scene === "generated" && location.length > 0);
      if (!supportedScene || location.length > 100 || challenge.length > 70 ||
          !/^f\/\d+(\.\d+)? · 1\/\d+ s · ISO \d+$/.test(settings) || settings.length > 60 ||
          request.headers.get("Content-Type") !== "image/jpeg") return json({error:"Invalid photo."},400);
      const bytes = await readJpeg(request);
      if (!bytes) return json({error:"Invalid JPEG or image too large."},400);
      const id = crypto.randomUUID(), date = String(Date.now());
      await env.PHOTOS.put(prefix + id,bytes,{httpMetadata:{contentType:"image/jpeg"},customMetadata:{scene,settings,date,location,challenge}});
      return json({id,scene,settings,date:Number(date),location,challenge},201);
    }
    if (request.method === "GET") {
      const photos = [];
      let cursor;
      do {
        const result = await env.PHOTOS.list({prefix,cursor,include:["customMetadata"],limit:500});
        for (const entry of result.objects) {
          const {scene,settings,date,location,challenge} = entry.customMetadata || {};
          if ((scenes.has(scene) || (scene === "generated" && location)) && settings && Number.isFinite(Number(date))) {
            photos.push({id:entry.key.slice(prefix.length),scene,settings,date:Number(date),location,challenge});
          }
        }
        cursor = result.truncated ? result.cursor : undefined;
      } while (cursor);
      photos.sort((a,b) => b.date-a.date || a.id.localeCompare(b.id));
      return json({photos});
    }
    return json({error:"Method unavailable."},405);
  }
  const photo = url.pathname.match(/^\/api\/photos\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i);
  if (!photo || request.method !== "GET") return json({error:"Photo missing."},404);
  const object = await env.PHOTOS.get(prefix + photo[1]);
  if (!object) return json({error:"Photo missing."},404);
  return new Response(object.body,{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/session") {
      if (request.method !== "GET") return json({error:"Method unavailable."},405);
      return json({signedIn:Boolean(request.headers.get("oai-authenticated-user-id"))});
    }
    if (url.pathname === "/api/photos" || url.pathname.startsWith("/api/photos/")) {
      try {return await photoApi(request,url,env);}
      catch (error) {
        console.error("Photo operation failed",error.name);
        return json({error:"Photo storage unavailable."},503);
      }
    }
    if (url.pathname.startsWith("/api/")) return json({error:"Not found."},404);
    const entry = assets[url.pathname === "/" ? "/index.html" : url.pathname];
    if (!Array.isArray(entry)) return new Response("Not found",{status:404});
    if (!["GET","HEAD"].includes(request.method)) return new Response("Method unavailable",{status:405});
    const [type,data] = entry;
    const body = request.method === "HEAD" ? null : Uint8Array.from(atob(data),char => char.charCodeAt(0));
    return new Response(body,{headers:{"Content-Type":type,"Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"}});
  }
};
