# Performance

How the photographic art direction costs, measured in the game. Kasol, seed 2024, late sun, clear, riding a Classic 350.

Machine: RTX 3050 6 GB Laptop, Ryzen 5 7235HS, 1977 x 1112 pixels. It stands in for the "mid-range gaming laptop" of the High target. GPU time comes from the card's own timer, shadows and effects included.

## Vertical slice, High

Before is the stylised version (2026-12-30). After is 2026-12-31.

| Shot | GPU before | GPU after, median | GPU after, 95% | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- |
| Chase, 220 m | about 8 ms | 11.0 ms | 11.4 ms | 124 | 4.3 M |
| Helmet, 420 m | about 8 ms | under 9.8 ms | 9.8 ms | 124 | 3.3 M |
| Chase in a bend, 700 m | about 8 ms | 10.6 ms | 11.5 ms | 127 | 3.9 M |
| Roadside, 560 m | about 8 ms | 10.0 ms | 10.7 ms | 119 | 4.1 M |
| Beside the bike, 860 m | about 8 ms | 10.4 ms | 10.7 ms | 119 | 3.9 M |
| Low on the road, 330 m | about 8 ms | 11.4 ms | 11.9 ms | 125 | 4.6 M |

60 fps allows 16.7 ms.

| | Before | After | Target |
| --- | --- | --- | --- |
| GPU, median | 8.0 - 8.3 ms | 10.0 - 11.4 ms | 16.7 ms |
| Our own code per frame, 95% | 3.5 ms | 4.1 - 5.9 ms | |
| Draw calls | 84 - 94 | 119 - 127 | 300 |
| Triangles | 1.9 - 2.1 M | 3.3 - 4.6 M | |
| Shader programs | 58 | 66 | |
| Longest frame over 36 s and 550 m of road | 28 ms | 35 ms | 50 ms |
| Median and 99% frame on that ride | | 11.2 and 15.2 ms | |
| Longest frame while sharper textures arrive | | 46 ms | 50 ms |
| Textures on the card | | 225 MB | |
| Geometry on the card | 85 MB | 95 MB | |
| Download before riding | 11.5 MB | 33.4 MB | 40 MB |
| Download while riding | | 15.5 MB, not on Low | |

Motion blur and depth of field together cost 1 to 2 ms. An earlier note here said they cost nothing: they were never given the camera and did nothing. Both work now, and are off unless switched on.

## Scenery pass

Cloud banks, river mist, cloud shadows, wildflowers and golden stands of trees, added later on 2026-12-31. Same laptop, High.

| | Before | After |
| --- | --- | --- |
| GPU over 22 s and 325 m of road, median | 11.2 ms | 12.2 ms |
| The same, 95% | | 13.0 ms |
| Longest frame | 35 ms | 42 ms |
| Draw calls | 119 - 127 | 111 - 139 |
| Medium, 95% | 7.5 ms | 7.6 ms |
| Low, 95% (no cloud banks) | 8.7 ms | 6.8 ms |
| Extra download | | none: the clouds are computed |

The clouds were tuned further after these runs. The figures for the version in the game now are in the next table.

## Rain, mist and night

Same laptop and size, High, 7 s of riding from 300 m, 2026-12-31. The card was at 86 degrees and running at 1520 of its 2100 MHz.

| | GPU, median | GPU, 95% | Longest frame | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- |
| Clear, 17:00 | 13.8 ms | 14.2 ms | 35 ms | 131 | 4.6 M |
| Rain, 15:00 | 12.3 ms | 14.5 ms | 35 ms | 118 | 2.8 M |
| Mist, 9:00 | 12.5 ms | 14.1 ms | 35 ms | 116 | 3.0 M |
| Clear, 21:00 | 11.9 ms | 13.3 ms | 21 ms | 120 | 3.0 M |

## The four presets

Same laptop. Each is the median and 95% of 5 s in clear evening light, then rain, then night.

| | Made for | Pixels at 1080p | Clear | Rain | Night |
| --- | --- | --- | --- | --- | --- |
| Ultra | 60 fps at 1440p, strong desktop card | 2400 x 1350 | 30.1 / 31.0 ms | 28.4 / 29.7 ms | 27.9 / 29.0 ms |
| High | 60 fps at 1080p, gaming laptop | 1977 x 1112 | see above | | |
| Medium | 45 fps, integrated graphics | 1738 x 977 | 6.8 / 7.5 ms | 7.2 / 7.5 ms | 6.8 / 7.6 ms |
| Low | 30 fps, mid-range phone | 1398 x 786 | 6.0 / 7.5 ms | | |

Medium and Low ran at the screen's own 144 frames a second, so the card was idling along at a low clock and these figures are upper limits.

- **Ultra** adds pixels, a 4096 shadow map, near trees and verge half as far again, finer cloud and reflection steps, and full-size ambient occlusion. It is never chosen automatically. This laptop cannot hold 60 fps with it.
- **Medium** draws distant ground and roadside stonework a little coarser than High.
- **Low** has no shadow maps, clouds or road reflections. Bikes and vehicles stand on a painted soft shadow, the bike and rider have a third of the triangles, and a frame is 0.7 to 1.1 M triangles in about 60 draw calls.
- On Automatic the game reads the name of the graphics card and starts integrated graphics on Medium, phones on Low and the rest on High. It then softens the picture, and after that drops a preset, if frames come too slowly.

Not measured: Ultra at 1440p on a desktop card, integrated graphics, and an Android phone. None was at hand, so those three targets are open.

## Streaming

| | |
| --- | --- |
| High, ordinary riding, 76 s and 1.1 km | 99% of 6695 frames within 14.1 ms, longest 42 ms, none over 50 |
| 25 km through three regions at about ten times riding speed | 2 of 12444 frames over 50 ms, longest 70 |
| Geometry on the card over those 25 km | 95 MB to 97 MB |
| Page memory over those 25 km | 404 to 440 MB, not rising |

Models and leaves that only a region left behind needs are taken off the graphics card, and go back by themselves if the road returns there.

## Endless Kasol

The valley now goes by turns from deep wood, with deodars on both sides, to open flower meadow, with side streams between. Drawing the scene in the deep wood takes 1.3 to 1.7 ms longer than in a meadow (timed without effects, on seed 77). Whole frames in the wood have not been timed: the window was covered during those runs and the browser held the page to a few frames a second. Added to the clear evening figure above, that would be about 15.5 ms on a hot card, just inside 16.7.

## The other five regions

High, 1977 x 1112, seed 77, 5 to 7 s of riding at 17:00 and again at 10:00, 2027-01-01. **These times are not comparable with the tables above.** The browser was holding the page to 28.8 frames a second, even for an empty canvas, and every figure came out about 4 ms high: Low read 10.2 ms where it used to read 6.0. They only compare the regions with one another.

| | GPU, median | Draw calls | Triangles |
| --- | --- | --- | --- |
| Kasol | 16.5 / 16.1 ms | 126 - 129 | 3.5 - 4.2 M |
| Spiti | 12.9 / 13.4 ms | 101 - 111 | 1.7 - 1.9 M |
| Sikkim | 17.5 / 17.8 ms, 18.8 in rain | 114 - 125 | 4.2 - 5.3 M |
| Darjeeling | 15.0 / 13.7 ms | 116 - 127 | 2.6 - 3.3 M |
| Meghalaya | 16.7 / 16.3 ms | 127 | 3.1 - 4.3 M |
| Munnar | 14.5 / 13.9 ms | 100 - 110 | 2.6 - 2.9 M |

Sikkim is the only one dearer than Kasol, by 1 to 2.5 ms. True frame rates in the five regions are still to be measured with the window in full view.

- Geometry on the card over 47 km through all six regions: 94.5 to 98.9 MB. Page memory 388 to 511 MB, not rising after the second region.
- Low in Sikkim and Munnar: 52 to 57 draw calls, 0.6 to 1.2 M triangles.
- Pictures to download before a first ride: 30.2 MB. A later region adds its own skyline (0.9 to 2.7 MB), and the first of them also the southern plants (6.8 MB), fetched as the road nears it.
- The first arrival in Spiti froze the picture for 640 ms while the graphics driver prepared shaders for the new leaves. They are now prepared behind the loading screen. Two cold rides over that border, with every shader made unique so that none was cached, had one frame each over 50 ms (63 and 70), at many times riding speed and with the page held to 35 ms a frame.

## Traffic, animals and props

High, 1977 x 1112, Kasol (seed 2024) and Sikkim (seed 77), 17:00 unless said, 4.5 s each, 2027-01-01, window in full view at the screen's own pace.

| | GPU, median / 95% | Draw calls | Triangles |
| --- | --- | --- | --- |
| Kasol village | 11.4 / 11.9 ms | 139 | 2.8 M |
| the same in rain | 11.4 / 11.7 ms | 131 | 2.4 M |
| the same at 21:00 | 12.2 / 12.6 ms | 135 | 2.4 M |
| Kasol, deep wood | 12.4 / 12.8 ms | 160 | 5.5 M |
| Sikkim village | 14.9 / 15.7 ms | 132 | 4.5 M |
| Sikkim, open road | 13.0 / 13.4 ms | 114 | 5.0 M |

There is no measurement of the old models under the same conditions, so what the new ones cost by themselves is not known. Medium in the Kasol village reads 6.8 ms and Low 6.3, with 131 and 71 draw calls, both at the screen's full 144 frames a second.

| | Before | After |
| --- | --- | --- |
| Models, all regions | under 5 MB | 10.7 MB |
| Pictures and models before a first ride | 30.2 MB | 38.5 MB |
| The same with code, fonts and unpackers | | about 39.8 MB |
| Geometry on the card, 26 km through three regions | 95 to 99 MB | 125 to 136 MB |
| Page memory over the same | 388 to 511 MB | 462 to 554 MB |

- Every vehicle, animal and person has a lighter copy for further off. How soon it takes over depends on the preset: at 1.2 times the distance on Ultra, three quarters on Medium, under half on Low.
- Riding into the village stopped the picture for 63 to 90 ms while the shaders for the shadows of houses and of roadside rock were prepared. Both are now made behind the loading screen. Afterwards no frame passed 50 ms: the longest was 42 in Kasol (4069 frames) and 49 in Sikkim (1488).
- The first version took 40.9 MB before a first ride, over the 40 allowed. The traveller's motorcycle was in the file twice and is now there once; jeans, leather, pebbles and boulders are packed a little tighter; and the sharpest relief of the first skyline follows three seconds into the ride, as it already did for the ground. Road surfaces were left as they were.

- Three seconds into every ride one frame took 49 to 62 ms, when the sharper bumps of all 17 surfaces were joined and handed to the card together. The two now happen in separate frames: the longest in two runs of 14 s was 49 and 42 ms. Sending them layer by layer was tried and was worse, with 22 dips of 35 to 56 ms in place of one.

## Bikes, first person and the rush of speed

2027-01-01, Kasol (seed 2024) at 700 m and 16:00, 1977 x 1112, first person unless said.

| | GPU, median | Frame time, 95% | Draw calls |
| --- | --- | --- | --- |
| High, from behind, card at 72 C | 13.2 - 13.4 ms | not taken | 141 - 146 |
| the same with Rush of speed at zero | 12.9 ms | not taken | 140 |
| the same without bike and rider | 11.6 ms | not taken | 114 |
| High, card at 87 C and slowing itself down | 13.3 ms | 15.3 ms | 138 |
| Medium | 8.2 ms | 15.1 ms | 128 |
| Low | 4.0 - 6.2 ms | 15.2 ms | 67 |

- High is now within 3.5 ms of its limit, and a hot laptop uses most of that. During 33 s at 90 km/h with the card at 87 C the GPU took 15.1 ms (median) and 18.2 ms (95%), yet 99% of 2110 frames arrived within 16.5 ms. The longest took 31. That ride was before the finer shadow below.
- Every bike is now built as finely as the Classic 350: 120,000 to 131,000 triangles (limit 135,000), 0.9 to 1.05 MB each. Low still draws the lighter copy. All models together are 14.1 MB. A first ride stays within its 38.6 MB of pictures and models even on the heaviest bike.
- On High the bike's own shadow picture went from 1024 to 2048 pixels and is read with nine fixed samples. The random samples three.js uses showed as dots on the tank from the saddle. No cost could be measured.
- Two test runs froze the page. The cause was the test tool, which asked for frames faster than they could be drawn, not the game.

## Cuts

No feature has been cut or shortened.

## What was done to pay for it

- Surface photographs are compressed for the graphics card (KTX2) and stay compressed there.
- Normal maps start at 512 pixels. Their sharpest level is a file of its own that follows once the ride is moving, which took 15.5 MB off the wait.
- Trees have four levels: two meshes, then single pictures, then the painted forest of the far slopes. They change over in clumps of noise, so nothing pops.
- All rocks, plants and trees of a kind are drawn at once.
- Changing quality in the middle of a ride used to freeze the page for over half a minute while new shaders were prepared. It now shows the loading screen for about 8 seconds, with the bike held still.

## Renderer

WebGL2. three 0.187 ships WebGPURenderer, but it runs neither the shader changes made through `onBeforeCompile`, which every material here depends on, nor the `postprocessing` library. Moving would mean rewriting all of them before it could be judged, and the slice is within its budget without it.

## Losing the connection while loading

- The effects and both workers used to be files of their own. One lost on the way left an empty page, or the loading screen for good. They now come inside the main file, which is 722 kB packed instead of 706 kB in two. Low pays 132 kB for effects it does not use.
- The page has its own loading screen, and a short script in `index.html` that waits for the connection and starts again, three times at most. Tested by cutting every connection for the code for 6 s: the build before stayed empty, this one said so and then started by itself.
- A file whose line goes dead is continued from where it stopped, with a range request, instead of being started again. The halves are only joined when the server gives both the same mark. It gives up after 150 s without a byte for any file; before, four tries per file were the limit.
- Measured on a local server that sends 2 MB/s for 5 s and then nothing for 11 s, over and over: the build before gave up with "could not be loaded", this one started riding after 88 s. On the live server, a bike file joined from two halves was the same as the whole, byte for byte.
- `tests/start.test.ts` keeps the game in one file. Only the helper that thins models for phones still comes separately; without it the full models are used.
