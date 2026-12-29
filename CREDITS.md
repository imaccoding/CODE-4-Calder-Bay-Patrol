# CODE 4 — Thailand Patrol: credits and licences

CODE 4 is fiction. The departments, every person, every shop, every event and every licence plate are invented, even though
they appear on real streets. The game is not connected with the Royal Thai Police or any other agency; badges, patches and
vehicle liveries were designed for the game. Sections of Thai law and radio codes are there for atmosphere. Nothing in the
game is legal advice.

Eighteen city centres use real street and building outlines from OpenStreetMap at 1:1. The distances between the cities are
shortened. Building heights and fronts, shop names, police stations and highways between the cities are invented. No Google
Maps or Google Earth data or imagery is used.

| What | Source | Licence | Changes made |
|---|---|---|---|
| People, facial and body animation | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) | MIT | Decimated, retextured (khaki police uniforms, patches, name tags), re-encoded |
| Cars, vans, motorcycles, bus, tuk-tuk, patrol cars, ambulance | 23 models from [Sketchfab](https://sketchfab.com), listed under "Vehicle models" below | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | See below |
| Fire engine, tow truck, road service truck, school bus, refuse truck | ["Generic civil service vehicles pack"](https://sketchfab.com/3d-models/generic-civil-service-vehicles-pack-8ff2a13f30914932a70c7950cfa58465) by comrade1280 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | New Thai lettering and livery, light bar, push bar and lights |
| Maps of 18 Thai cities (`public/assets/maps/`) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | Cropped, projected to metres, simplified, rasterised (`tools/osm.mjs`); the derived files are offered under the same licence |
| Outline of Thailand, its provinces and neighbours (`country.json`, `country.bin`) | [Natural Earth](https://www.naturalearthdata.com) | Public domain | Projected, scaled down, rasterised (`tools/country.mjs`) |
| Mountains on the country map (`country.bin`) | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen); source data SRTM, GMTED2010 and ETOPO1, courtesy of the U.S. Geological Survey and NOAA | Public domain sources, [attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Resampled and scaled |
| Surface textures, furniture and small props | [Poly Haven](https://polyhaven.com) | CC0 | Resized and re-encoded |
| Bark textures | [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck | MIT | Re-encoded; the trees and their leaves are drawn and built by the game |
| Interface typefaces (`src/ui/fonts/`) | [Barlow and Barlow Condensed](https://github.com/jpt/barlow) by The Barlow Project Authors, [Noto Sans Thai](https://github.com/notofonts/thai) by The Noto Project Authors, as packaged by [Fontsource](https://fontsource.org) | [SIL OFL 1.1](https://openfontlicense.org) (full text in `public/assets/OFL.txt`) | None |
| Engine | [three.js](https://threejs.org) | MIT | `src/core/gtao.js` is an edited copy of `GTAONode.js` from r188 |
| Windows program | [Electron](https://www.electronjs.org), which contains Chromium and Node.js, and [electron-updater](https://www.electron.build) | MIT; Chromium parts under their own licences (`LICENSES.chromium.html` in the game's folder) | None |

| Music | [Kevin MacLeod, incompetech.com](https://incompetech.com) (track list below) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Volume matched, re-encoded |
| Sound effects | [Freesound](https://freesound.org) recordings, taken from the [FSD50K](https://zenodo.org/records/4060432) collection (list below) | CC0, and one CC BY 3.0 | Cut, cleaned, layered, volume matched, re-encoded |
| Voices | Generated with [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) | Model: Apache 2.0 | Edited, volume matched, radio filter added by the game |

**Every voice in the game is computer-generated.** The voices were designed from written descriptions; none of them is a
recording or a copy of a real person. A few sounds (Taser, radar, body camera beeps, interface tones, bar music,
cicadas, geckos) are synthesised while you play.
Everything else (city, interiors, signs, uniforms, user interface, dialogue and game code) was made for this game.

## Vehicle models

All of these are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes made to every one of them: turned and scaled to
the real length, split into body, glass, lamps and wheels, simplified in four steps, makers' badges removed, cabins
added or relined where a model's own was missing or poor, re-encoded (`tools/autos.mjs`), and painted, lit and given Thai
licence plates by the game. The makers of the real vehicles have nothing to
do with this game; the vehicles carry invented names in it.

| In the game | Model | Author |
|---|---|---|
| Sedan | ["Honda civic"](https://sketchfab.com/3d-models/ff844e296f214e709c0d0691d031c68b) | Aldios |
| Saloon | ["Mazda 3 Sedan (.fbx)"](https://sketchfab.com/3d-models/87208c2766804afea1466d9253d8a2f3) | Bandit.545 |
| Compact | ["Modern Hatchback - Low Poly model"](https://sketchfab.com/3d-models/055ff8a21b8d4d279debca089e2fafcd) | DanielZhabotinsky |
| Older pickup | ["Generic 90s light pickup - Low poly model"](https://sketchfab.com/3d-models/6c48c94be8974dc7a5932f697c0ba68f) | DanielZhabotinsky |
| Taxi | ["Generic sedan 2010 - Low poly model"](https://sketchfab.com/3d-models/7fd6e15785fa4aa9bfd6e31eb7c97ba6) | DanielZhabotinsky |
| Off-roader | ["Generic SUV - Low poly model"](https://sketchfab.com/3d-models/2866efdfa943484391ef8313768e074d) | DanielZhabotinsky |
| Hatchback | ["Mercedes-Benz A45 AMG 2018"](https://sketchfab.com/3d-models/9482f251f9c34a6e91d7777db5934cfc) | Lexyc16 |
| Sports car | ["Nissan Z Proto"](https://sketchfab.com/3d-models/db9a5f7ae9d84a0fb01cac96afe3e69c) | Lexyc16 |
| Large SUV | ["2015 Audi Q7"](https://sketchfab.com/3d-models/65917c52e0b24f1289126128600ed7aa) | razor24 |
| Family crossover | ["2015 Hyundai Tucson"](https://sketchfab.com/3d-models/7674a3bd168a451daf73fc0a33d39589) | razor24 |
| Estate / crossover | ["Mazda CX-5"](https://sketchfab.com/3d-models/0ca0354c7b2a41bbb84c835ff046e8e5) | tnnv |
| Coupé | ["2019 Honda Civic SI Coupe (REMODELLED)"](https://sketchfab.com/3d-models/1295b185fceb451aa36b7280a0a5d6a9) | carzgfx |
| Pickup, songthaew, patrol pickup | ["(Low-poly) Volkswagen Amarok (free download)"](https://sketchfab.com/3d-models/7d4c472ba3244d5a8f99cf72f83ae9e8) | KrStolorz |
| Small van and passenger van | ["Suzuki Carry Minivan"](https://sketchfab.com/3d-models/5c0007c0c6ed4d298b8c80646efa09d2) | ProPolyModels |
| Six-wheel truck | ["Mitsubishi Fuso Canter"](https://sketchfab.com/3d-models/2b58376d6aaf4641adf30d4c9044de74) | raedalmaharmah6 |
| City bus | ["Generic Town Bus"](https://sketchfab.com/3d-models/14fe03d792914d51b6c6250b393c44fd) | own.guest |
| Tuk-tuk | ["\[HW-XYZ_school\] detailed draft of tuk-tuk"](https://sketchfab.com/3d-models/916b76665fb9458cac7473bd446cdd98) | iraida |
| Sports motorcycle | ["yamaha yzf-r3 2017"](https://sketchfab.com/3d-models/e346487f74504cc780a4aa6b92c5ee24) | EmanuelRestrepoVelez |
| Touring and police motorcycle | ["Motorcycle"](https://sketchfab.com/3d-models/693e83d86e1e4e5b95e4314dbdd95d40) | Silas6 |
| Cruiser motorcycle | ["Harley Davidson Breakout"](https://sketchfab.com/3d-models/7d446ec9135c4e35892714d117b37268) | FWSean |
| Naked motorcycle | ["Honda CB500f Scrambler (Custom)"](https://sketchfab.com/3d-models/a50d882468854f05bd559fe878914d54) | Denis_M |
| Scooter | ["Vespa SS180 v091"](https://sketchfab.com/3d-models/eada9dfb586b4f638282935c0eacc963) | graphix |
| Underbone and delivery motorcycle | ["Super Cub 125"](https://sketchfab.com/3d-models/e7e3055585874a0bb87b45870df2801f) | harish58 |

## Music

- "Beauty Flow" Kevin MacLeod (incompetech.com)
- "Chase Pulse" Kevin MacLeod (incompetech.com)
- "Chase Pulse Faster" Kevin MacLeod (incompetech.com)
- "Clean Soul" Kevin MacLeod (incompetech.com)
- "Comfortable Mystery" Kevin MacLeod (incompetech.com)
- "Crypto" Kevin MacLeod (incompetech.com)
- "Deadly Roulette" Kevin MacLeod (incompetech.com)
- "Dream Culture" Kevin MacLeod (incompetech.com)
- "Exit the Premises" Kevin MacLeod (incompetech.com)
- "Half Mystery" Kevin MacLeod (incompetech.com)
- "Heartbreaking" Kevin MacLeod (incompetech.com)
- "I Can Feel it Coming" Kevin MacLeod (incompetech.com)
- "Impact Andante" Kevin MacLeod (incompetech.com)
- "Impact Lento" Kevin MacLeod (incompetech.com)
- "Impact Moderato" Kevin MacLeod (incompetech.com)
- "Impact Prelude" Kevin MacLeod (incompetech.com)
- "Industrial Cinematic" Kevin MacLeod (incompetech.com)
- "Late Night Radio" Kevin MacLeod (incompetech.com)
- "Long Note Three" Kevin MacLeod (incompetech.com)
- "Man Down" Kevin MacLeod (incompetech.com)
- "Night on the Docks - Piano" Kevin MacLeod (incompetech.com)
- "Night on the Docks - Sax" Kevin MacLeod (incompetech.com)
- "On the Ground" Kevin MacLeod (incompetech.com)
- "Rising Tide" Kevin MacLeod (incompetech.com)
- "Static Motion" Kevin MacLeod (incompetech.com)
- "Stay the Course" Kevin MacLeod (incompetech.com)

Licensed under Creative Commons: By Attribution 4.0
https://creativecommons.org/licenses/by/4.0/

## Sound effects

"Distent gunshot" by CosmicEmbers (https://freesound.org/s/387477/), licensed under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Changes: cut, volume matched, re-encoded.

The recordings below are CC0 (public domain). Credit is not required, but thank you all. The numbers are Freesound IDs.

- 0b111: 431746
- 13FPanska_Beringer_David: 379073
- 13FPanska_Krug_Antonin: 379082
- 14FPanskaZummer_Jakub: 418155, 418156
- Adam_N: 324504, 346692, 346693, 346694, 346695
- AlexanderChe: 363712
- alexftw123: 152661
- Anthousai: 398734, 398898, 399011
- apinasaundi: 405698
- Aurinko2222: 99499
- bastipictures: 243778
- beansqueso31: 223101
- benjaminharveydesign: 349903
- blaukreuz: 212146
- Caitlin_100: 365519
- callumgrgbrrgbrvb: 431902
- Camilo_Vargas13: 429802
- Chippy569: 162518
- chris_sciacca: 253646
- clgood: 421519
- Clurky: 426271
- conleec: 159743, 159753, 159754
- crazyadamos: 427549
- csproductions: 36834
- daboy291: 138052, 138060
- danhelbling: 272380
- DCPoke: 387980, 387981, 387983
- derjuli: 417995
- dr19: 414064
- DSOADigital: 362249
- E-Audio: 118248
- fauzansensei: 414710
- Filmscore: 268526
- FngerSounds: 249791
- forestclay: 178751
- frankelmedico: 348767
- gevaroy: 173600
- glitterglass: 420469
- gmarchisio: 168251
- goinon: 434714
- guamorims: 391358, 391362
- harrietniamh: 219673
- Heigh-hoo: 54545
- hmilleo: 404846
- HoBoTrails: 426021
- iamazerrad: 274349
- Iamgiorgio: 371369
- ihitokage: 395341, 395356, 395357
- iokera: 414213
- jacklmurr27: 433591
- jawbutch: 344415
- jedspear: 322923
- jjastr1: 134953
- jjjeahh: 319184
- jmpeeples: 331540, 331542
- jorgepotter: 335181
- kalisemorrison: 202531
- kijjaz: 372020
- Kinoton: 352444
- kretopi: 406428, 406438
- krnash: 389793, 389804
- ldezem: 386203, 386206
- LouisDirector: 331685
- Maajora: 432775
- mattoad: 434352
- Maxyspb: 424382
- mhtaylor67: 126043
- michorvath: 427592
- missozzy: 169811
- mlsulli: 234855
- mmasonghi: 321810
- NHumphrey: 200974
- NicoTech: 404300
- ninebilly: 173007, 173009
- nmscher: 85570
- p0lter: 413566
- PauliusI: 346299, 346300
- paulocorona: 334980
- pinto0lucas: 422818
- qubodup: 60007, 60013
- queen_westeros: 222537
- rafaelawho: 393456
- romulofs: 127555
- RutgerMuller: 103998, 104026, 50698
- Samusasi: 364481
- Sevin7: 323427
- ShaneF91: 386573
- soundingoffagain: 150981
- soundman9826: 410132, 410140
- SoundsForHim: 399624, 399626
- Spankous: 245410
- SpliceSound: 218317, 369839
- Splushionsindasky: 395736
- Spooky72: 412036
- ssierra1202: 391948, 391949, 391952
- StarTowerStudio: 426815
- sturmankin: 273109, 273117
- tberger2168: 405320, 405322
- theshuggie: 371017
- TylerAM: 389665
- vabadus: 151069
- vsipereck: 392153
- yacou: 190894
- Yoyodaman234: 334683

## MIT licence notice

Copyright (c) Microsoft Corporation (Rocketbox) · Copyright (c) Daniel Greenheck (ez-tree) · Copyright (c) 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
