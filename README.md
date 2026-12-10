# CameraLab

CameraLab is a manual photography simulator for beginners. Enter any place name to generate an illustrated practice street or choose one of the photographic practice locations. Use the viewfinder to frame a shot, adjust camera settings in third-stop steps, and work through guided photography challenges.

The Photo Lab accepts your own images and practice captures. You can adjust exposure and color, compare with the original, save named presets and notes, mark favorites, and export JPEGs.

[Open the live CameraLab website](https://streetlight-camera-lab.freehinny3.chatgpt.site/)

## Run locally

From the repository root:

```sh
python3 -m http.server 4173 --directory web
```

Open [localhost:4173](http://localhost:4173). Images, guest captures, notes, favorites, and presets are stored in this browser. Edited JPEGs export at up to 1600 pixels on the longest side.

## Deploy with account sync

1. Register your own ChatGPT Site and add its project ID as `project_id` in `.openai/hosting.json`.
2. Build with `node worker/build.mjs`. The worker is written to `dist/server/index.js`, and the hosting manifest is copied to `dist/.openai/hosting.json`.
3. Deploy with an R2 binding named `PHOTOS`. Signed-in accounts can sync new practice captures. Uploaded images and Photo Lab settings remain browser-local.
