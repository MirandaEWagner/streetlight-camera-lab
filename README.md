# CameraLab

CameraLab teaches manual photography through twelve guided lessons. Begin with aperture, shutter speed, and ISO. Then practice composition, subject movement, and combining camera settings in challenging light. Each lesson uses its own street photograph and has one or more shot checkpoints. A lesson’s first completion opens a badge reveal with a challenge-specific emblem and scene. Earned badges can be opened again in Challenges. The Freeze the action and Let movement blur lessons have moving vehicles and a pause control.

- [Open the course](https://streetlight-camera-lab.freehinny3.chatgpt.site/)
- [Photography workbook](https://www.krosephoto.com/wp-content/uploads/2019/02/Sweet-Clicks-Photography-Workbook.pdf)

Free practice accepts any place name and creates an imagined street. The Photo Lab accepts your own images and practice captures. Compare with the original, save adjustment presets and notes, mark favorites, and export JPEGs.

## Run locally

From the repository root:

```sh
python3 -m http.server 4173 --directory web
```

Open [localhost:4173](http://localhost:4173). Lesson progress, badges, guest captures, and Photo Lab work are stored in this browser. Edited JPEGs export at up to 1600 pixels on the longest side.

## Deploy with account sync

1. Register your own ChatGPT Site and add its project ID as `project_id` in `.openai/hosting.json`.
2. Build with `node worker/build.mjs`. The worker is written to `dist/server/index.js`, and the hosting manifest is copied to `dist/.openai/hosting.json`.
3. Deploy with an R2 binding named `PHOTOS`. Signed-in accounts can sync practice captures.

## Lesson imagery

The twelve lesson JPEGs in `web/assets/` were made with ImageGen. Each prompt specified an eye-level, photorealistic 16:9 source with no interface. These were the scene directions.

- **aperture.jpg** — A street flower market in Amsterdam in soft spring daylight. Very clear layered depth: foreground bicycles at x=22%, a large red tulip bucket at x=52%, y=64% in the middle, sharply detailed distant brick shopfronts behind it. Street-level still life.
- **freeze.jpg** — A photorealistic New York street at late morning, candid documentary camera. A yellow taxicab in full side profile in the center around x=50% y=66%, facing right across a clear marked crosswalk, sharp wheels, natural textures, brownstone background, breathing space in front of the car. Freeze all motion.
- **iso.jpg** — A narrow street in Taipei shortly after sunset; portrait-height storefront lighting and pools of warm light, subject a stationary yellow scooter at x=52%, y=64%, detailed dark shop shutters and shadow texture to evaluate simulated ISO noise.
- **thirds.jpg** — Lisbon waterfront promenade, a single red-coated pedestrian with full figure at x=52%, y=57%, river and hazy sky to the right, textured cobblestones, gentle pastel daylight, wide space around the subject for off-center cropping.
- **blur.jpg** — A photorealistic Lisbon hillside street in afternoon light, a vintage yellow tram with clean sharply rendered edges crossing around x=49% y=63%, very clear stationary curb and buildings beside it, authentic stone texture, warm neutral color. Freeze all motion.
- **focus.jpg** — A café street in Melbourne. A person at x=50%, y=58% seated at a small sidewalk table in the middle distance, foreground railing on the left edge and brick façades far behind. Clear near, middle and far layers, softly overcast light.
- **candid.jpg** — Mexico City morning produce market, a single vendor at x=53%, y=63% arranging oranges, expression and hands distinctly visible, storefront, crates and doorway around them, plenty of off-center breathing room, natural candid documentary composition.
- **frame.jpg** — A shaded stone arch in a historic Seville street opens onto a brighter plaza, a person walking on the far side of the opening at x=50%, y=62%. Include complete inner arch and structural edges at x=20% and x=80%. Rich depth and realistic stone texture.
- **perspective.jpg** — A straight street in Paris with sidewalk edges, architectural cornices and a line of street lamps all converging near x=50%, y=48%. Eye-level camera looking straight into the distance, generous symmetrical leading lines and nuanced soft daylight.
- **light.jpg** — A corner in Copenhagen with a person in a mustard coat at x=50%, y=62% stepping through a real patch of side sunlight, shaded brick surroundings, strong distinction between sunset light and shadow, no artificial effects.
- **night.jpg** — A photorealistic historic Kyoto alley in blue hour light, one cyclist passing through the middle of the frame around x=51% y=64%, glowing soft lanterns and textured dark wooden shops, wet street with subtle reflections, sharply defined rider, no baked-in motion blur.
- **vertical.jpg** — A steep colorful old street in Valparaíso with tall facades, vertiginous stairway near x=52%, strong vertical edges, tiny person at x=50%, y=68% for scale, bright detail in windows, plain sky at top, enough height and room to crop portrait.

For the moving taxi, ImageGen retouched the original Freeze the action photograph to remove the taxi and its shadow while preserving the setting and reconstructing the road, crosswalk, curb, railing, shrubs, and stoop. The cleaned background is stored in `web/assets/freeze-street.jpg`. The original taxi is drawn on a separate Canvas layer.

For the tram animation, ImageGen removed the yellow tram, its shadow, and its collector from the lesson photo and reconstructed the rails, road, curb, and buildings behind it. The background plate is `web/assets/blur-street.jpg`. CameraLab animates the tram on its own layer and renders the shutter trail independently of the street.
