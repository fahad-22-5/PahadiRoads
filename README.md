# Pahadi Roads

An endless motorcycle ride through the Indian hills, in the browser. No score and no finish line: just the road, the weather and five bikes, from Kasol and Spiti to Sikkim, Darjeeling, Meghalaya and Munnar.

Built by [Fahad Eqbal Hashmi](https://www.fahadeqbalhashmi.in).

Built with React, three.js and TypeScript. The bikes, rider and buildings are modelled by the Blender scripts in `blender/`. Ground, rock, road and trees come from photographed CC0 originals, and the far mountains from real heights, both listed in [CREDITS.md](CREDITS.md). All sound and music is synthesised while you ride. [PERFORMANCE.md](PERFORMANCE.md) has the frame times.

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
| C | Change camera: first person, from behind, cinematic |
| T | Auto-ride |
| F | Pull over |
| H | Horn |
| G | Garage |
| P | Photo mode |
| Esc | Menu and settings |

A controller and touch screens work too. A controller shakes with the engine, speed, speed breakers, potholes, rails, water, the brakes and the wind of passing trucks, in browsers that allow it. Settings has a slider for how strongly, and another, Rush of speed, for how much the view blurs, widens and shakes when you go fast.

## Manual mode

Settings has three ways to ride: Easy, Semi (you change gear) and Manual, with a real clutch that can stall. Manual needs a controller or a keyboard. It comes with a two-minute lesson, optional help such as anti-stall, and buttons and keys you can change.

How each bike pulls, revs and bites is set in `src/bike/drive.ts`.

## Rebuild the models

Needs Blender 5.3. Set `BLENDER` if it is not on your path.

```sh
bash blender/run.sh                          # everything
bash blender/run.sh classic350 -- --no-render  # one model, without preview pictures
```

The photographed ground, rock, plants and shop goods start from originals that are not kept here (about 3.6 GB). Do this first: houses and stalls are stocked with the goods:

```sh
node tools/fetch-scans.mjs && node tools/fetch-dem.mjs
for s in scan_surfaces scan_rocks scan_plants horizon wares; do bash blender/run.sh $s; done
node tools/ktx2.mjs                            # packs the pictures for the graphics card
```
