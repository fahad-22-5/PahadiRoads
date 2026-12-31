# Pahadi Roads

An endless motorcycle ride through the Indian hills, in the browser. No score and no finish line: just the road, the weather and five bikes, from Kasol and Spiti to Sikkim, Darjeeling, Meghalaya and Munnar.

Built with React, three.js and TypeScript. The models and textures are made by the Blender scripts in `blender/`, and all sound and music is synthesised while you ride.

## Run it

```sh
npm install
npm run dev
```

Then open the address it prints. `npm run build` makes a production build in `dist/`, and `npm test` runs the tests.

## Controls

| Key | |
| --- | --- |
| W A S D or arrows | Ride |
| Space | Back brake |
| Drag, or hold V | Look around, look behind |
| C | Change camera, including first person |
| T | Auto-ride |
| F | Pull over |
| H | Horn |
| G | Garage |
| P | Photo mode |
| Esc | Menu and settings |

A controller and touch screens work too.

## Rebuild the models

Needs Blender 5.3. Set `BLENDER` if it is not on your path.

```sh
bash blender/run.sh                          # everything
bash blender/run.sh classic350 -- --no-render  # one model, without preview pictures
```
