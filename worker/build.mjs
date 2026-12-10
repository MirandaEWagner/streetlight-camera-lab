import {mkdir,readFile,writeFile,copyFile,readdir} from "node:fs/promises";
const root = new URL("../",import.meta.url);
const files = new Map([
  ["index.html","text/html; charset=utf-8"],
  ["style.css","text/css; charset=utf-8"],
  ["app.js","text/javascript; charset=utf-8"],
  ["scenes.js","text/javascript; charset=utf-8"],
  ["course.js","text/javascript; charset=utf-8"],
  ["lab.js","text/javascript; charset=utf-8"]
]);
const images = await readdir(new URL("web/assets/",root),{withFileTypes:true});
for (const image of images.filter(entry=>entry.isFile()&&entry.name.endsWith(".jpg")).sort((a,b)=>a.name.localeCompare(b.name))) {
  files.set("assets/"+image.name,"image/jpeg");
}
const assets = {};
for (const [name,type] of files) {
  const bytes = await readFile(new URL("web/" + name,root));
  assets["/" + name] = [type,bytes.toString("base64")];
}
const router = await readFile(new URL("worker/index.js",root),"utf8");
await mkdir(new URL("dist/server/",root),{recursive:true});
await mkdir(new URL("dist/.openai/",root),{recursive:true});
await writeFile(new URL("dist/server/index.js",root),"const assets = " + JSON.stringify(assets) + ";\n" + router);
await copyFile(new URL(".openai/hosting.json",root),new URL("dist/.openai/hosting.json",root));
