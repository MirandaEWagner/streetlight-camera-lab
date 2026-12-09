# Streetlight Camera Lab

Streetlight is a browser-based manual photography simulator for beginners. Change aperture, shutter speed, and ISO to see how exposure, blur, and grain change in three original practice scenes. Explore uses Google Maps and Street View for scouting. The virtual camera saves JPEGs from the practice scenes.

## Run the camera preview

From the repository root, run:

```sh
python3 -m http.server 4173 --directory web
```

Open [localhost:4173](http://localhost:4173). You can adjust every camera control and use the Google Maps links. Saving and browsing photos requires the hosted worker and a signed-in account.

## Deploy your own copy

The worker expects a ChatGPT Sites deployment with a `PHOTOS` R2 bucket and the platform's authenticated user ID. The worker uses that ID to keep each account's photo folders separate.

1. Register your own Site and add its project ID as `project_id` in `.openai/hosting.json`.
2. Build with `node worker/build.mjs`. The worker output is `dist/server/index.js` and the build copies the hosting manifest into `dist/.openai/hosting.json`.
3. To enable embedded maps, set the `GOOGLE_MAPS_EMBED_BROWSER_KEY` runtime value in your Site. Use a browser key limited to the Maps Embed API and your deployed domain. The Explore tab can also accept a browser key for the current tab.

The original hosted installation uses private sign-in. Anyone with the GitHub link can browse this source and run the camera preview locally.
