# Homepage ideas: draft for selection

Status: draft, 2026-12-26. Forty candidate ideas for the homepage shuffle, to be cut to about 24. Each is a title, three tools with one job each, and a prompt a visitor can paste into an agent.

- No tool appears twice. All have a written guide and at least partial validation; `~` marks partial.
- None of these combinations has been run. Validation covers each tool alone, within the scope on its record.
- ★ marks a suggested first 24. "Needs" is what the visitor must supply.

## Type and language

### 1. ★ Letters with weight
- **Tools:** `opentype-js` turns letters into outlines · `matter-js` makes them fall · `canvas-2d` draws them
- **Needs:** nothing
- **Prompt:** Make a 6-second title where each letter of "GRAVITY" drops in, knocks into the others and settles into a readable word. One flat colour on black.

### 2. ★ A word that breathes
- **Tools:** `libsonare` measures loudness · `fonttools` cuts font weights · `canvaskit-skia` draws the word
- **Needs:** a short voice recording, a variable font
- **Prompt:** Fill the frame with one word from this recording. Make the letters swell from hairline to ultra-black as the voice gets louder, and thin out in the silences.

### 3. ★ Haiku in the rain
- **Tools:** `fontsource` supplies the typeface · `palt-typesetting`~ spaces the Japanese · `regl` ripples the water
- **Needs:** nothing
- **Prompt:** Set an original Japanese haiku as if reflected in a dark pond. Each raindrop disturbs the characters, then the water stills long enough to read them. 15 seconds, near-monochrome.

### 4. One poster, five languages
- **Tools:** `hyphenopoly` breaks long words · `satori` lays out each version · `resvg` renders them
- **Needs:** a headline and its translations
- **Prompt:** Design a strict Swiss-style poster for this headline, then snap through all five translations on a steady beat. The grid never moves; only the text reflows.

### 5. ★ A poem, word by word
- **Tools:** `whisperx` times each word · `pysubs2` writes the styling · `libass` draws the text
- **Needs:** a recording of a poem
- **Prompt:** Show this poem one word at a time, exactly as it is spoken. Small white serif on deep green, no other imagery. Let the pauses stay empty.

## Drawing and print

### 6. ★ Cut-out collage
- **Tools:** `rembg` cuts out the subjects · `halftone-converter` prints them as dots · `anime-js` slides the pieces in
- **Needs:** three to five photos
- **Prompt:** Cut the subjects out of these photos, print them as coarse halftones and slam them together as a punk-zine collage around one headline. Three clashing inks, jerky timing.
- **Licence:** `rembg` model weights carry their own terms; name a free one before publishing.

### 7. ★ Drawn by a machine
- **Tools:** `vsketch` generates the lines · `vpype` orders the strokes · `drawsvg` reveals them
- **Needs:** nothing
- **Prompt:** Draw a mountain range in a single black pen, one stroke at a time, in the order a real plotter would draw it. 20 seconds on cream paper, ending on the finished sheet.

### 8. ★ Wet paint garden
- **Tools:** `p5-js` grows the plants · `p5-brush` paints them · `imagemagick` presses them into paper
- **Needs:** a scan of textured paper
- **Prompt:** Grow a small botanical garden in loose watercolour. Stems first, then leaves, then washes of colour that bleed past the lines. Quiet and unhurried.

### 9. Napkin sketch
- **Tools:** `graphviz` arranges the diagram · `rough-js` draws it by hand · `motion` moves between parts
- **Needs:** something to explain
- **Prompt:** Explain how this works as a blue-biro sketch on a napkin. Draw one box at a time, scribble the arrows between them, and circle the part people get wrong.

### 10. ★ The circles that draw
- **Tools:** `potrace` traces the drawing · `svg-path-commander` measures its path · `manim-community` animates the circles
- **Needs:** a simple one-colour drawing
- **Prompt:** Redraw this picture using nothing but spinning circles, each riding on the last. Start with 3 circles and a blob, then 10, then 100, until the drawing snaps into focus.

## Data and explanation

### 11. ★ A map that lets go
- **Tools:** `mapshaper` simplifies the borders · `d3` turns regions into bars · `web-animations-api` runs the change
- **Needs:** regional figures and boundaries
- **Prompt:** Start with a detailed map. Simplify its coastline until only bold shapes remain, then let each region slide out of place and stand up as a bar showing its value.

### 12. What a thousand looks like
- **Tools:** `pymunk` drops the beads · `generativepy` draws them · `supercollider`~ sounds each landing
- **Needs:** one surprising number
- **Prompt:** Make this number physical. Drop one bead for every unit into a glass jar, slowly at first, then a flood. Every bead clicks as it lands. Finish on silence and the figure.

### 13. One chart, four arguments
- **Tools:** `vizzu`~ morphs the chart · `color-js` builds the palette · `piper`~ speaks the narration
- **Needs:** a small dataset
- **Prompt:** Tell four different truths with this one dataset. Morph a single chart between four forms while a calm voice says what each one reveals and what it hides.

### 14. A proof without words
- **Tools:** `penrose` constructs the geometry · `mathjax` sets the final equation · `two-js` moves the pieces
- **Needs:** nothing
- **Prompt:** Prove Pythagoras' theorem using only moving coloured shapes. No text until the last second, when the equation appears. Style it like a 1960s maths textbook.

### 15. A city breathes
- **Tools:** `chiitiler` draws the base map · `deck-gl` controls the view · `flowmap-gl` draws the journeys
- **Needs:** journey counts by hour, map data
- **Prompt:** Show one day of travel as breathing: the city inhales commuters in the morning and exhales them at night. View from directly above, glowing lines on a near-black map, one hour per second.

### 16. ★ The code explains itself
- **Tools:** `shikijs-magic-move` morphs the code · `kokoro-onnx`~ speaks the script · `echogarden`~ times each word
- **Needs:** before and after code
- **Prompt:** Turn this refactor into a 30-second explainer. Each line of code moves at the exact moment the narrator mentions it. Code only, one accent colour.

### 17. ★ The secret life of a parcel
- **Tools:** `iconify` supplies the symbols · `isometric-js` builds the places · `motion-canvas` directs the journey
- **Needs:** nothing
- **Prompt:** Follow one parcel from a doorstep to another, through a tiny isometric world of vans, belts and sorting halls. One continuous camera move, sunny flat colours, no words.

## Music and sound

### 18. The song, taken apart
- **Tools:** `demucs` separates the parts · `librosa`~ finds each hit · `pixijs` draws the shapes
- **Needs:** a track you have the rights to
- **Prompt:** Split this track into drums, bass, vocals and the rest. Give each its own abstract shape that moves only when that part plays. Start with one part alone and add the others.
- **Blocked on licence:** the `demucs` record says its model weights are of unclear licence, likely CC-BY-NC, which the free-software rule would exclude. Resolve before publishing.

### 19. A canon that writes itself
- **Tools:** `music21` composes the parts · `verovio` engraves the score · `csound` plays it
- **Needs:** nothing
- **Prompt:** Write a short three-voice canon and show the score being engraved bar by bar as it plays. Treat the page like a fine old print. Give each voice its own ink colour.

### 20. ★ The sound of building
- **Tools:** `gource`~ grows the project tree · `mido` turns changes into notes · `fluidsynth`~ plays them
- **Needs:** a project's git history, a soundfont
- **Prompt:** Turn a year of this project's history into a one-minute piece of music and light. Every change is a note, every contributor an instrument. Quiet weeks should sound quiet.

### 21. ★ Mountains of noise
- **Tools:** `pure-data` makes the drone · `audiowaveform`~ extracts its peaks · `ogl` renders the ridges
- **Needs:** nothing
- **Prompt:** Compose a slow, evolving drone and turn its waveform into a range of mountains rolling towards us. Thin white ridges on black, 30 seconds, hypnotic.

### 22. A town built by ear
- **Tools:** `heerich` builds the blocks · `tween-js` drops them in · `tone-js` plays the notes
- **Needs:** nothing
- **Prompt:** Build a toy town from pastel blocks where every block plays a note as it lands. By the time the town is finished, it should have played a complete little tune.

### 23. ★ A dancer made of ribbon
- **Tools:** `bvh-mocap` supplies the dance · `three-meshline` trails the ribbons · `web-audio` sings the movement
- **Needs:** a motion-capture file
- **Prompt:** Show a dance without ever showing the dancer. Draw only silk ribbons trailing from the hands and feet, and let the speed of each limb control the pitch of the sound.

## Light, matter and space

### 24. ★ Step inside a photograph
- **Tools:** `depth-anything-v2` estimates the depth · `three-js` moves the camera · `postprocessing` shifts the focus
- **Needs:** one photo with a clear foreground
- **Prompt:** Take this old photo and drift slowly into it, as if leaning through a window. Pull focus from the nearest object to the farthest. 8 seconds, no added effects.
- **Licence:** use only the Small depth model; the larger ones are CC-BY-NC.

### 25. ★ Dawn on a real mountain
- **Tools:** `elevation-eio` fetches the terrain · `gdal` prepares the height map · `blender` lights and renders it
- **Needs:** a place name
- **Prompt:** Build this mountain from real elevation data as a plaster model on a table. Let one low light travel around it from dawn to dusk so the valleys fill with shadow.

### 26. ★ Slow honey
- **Tools:** `splishsplash`~ pours the liquid · `physically-based-api` gives its measured properties · `mitsuba-3`~ traces the light
- **Needs:** patience for a slow render
- **Prompt:** Film honey folding onto itself in extreme close-up, backlit so it glows amber. 4 seconds, very slow, a plain white background. Make people hungry.

### 27. ★ Written in smoke
- **Tools:** `skia-canvas` shapes the word · `phiflow`~ simulates the smoke · `g-mic` turns it into ink
- **Needs:** nothing
- **Prompt:** Release a single word as smoke. Hold it readable for two seconds, then let a draught pull it apart. Make it look like black ink drifting in milk.

### 28. ★ Paper lantern
- **Tools:** `makerjs` draws the pattern · `clipper2` cuts it out · `pov-ray` shines the light through
- **Needs:** nothing
- **Prompt:** Design a cut-paper lantern and light it from inside. As it turns, its pattern sweeps across the walls of a dark room. 10 seconds, warm, and it loops perfectly.

### 29. Cut it open
- **Tools:** `fogleman-sdf` models the object · `manifold` slices it · `vtk-js` renders the inside
- **Needs:** nothing
- **Prompt:** Present a mysterious smooth stone, then slice it open layer by layer to reveal an impossible maze inside. Cool museum lighting, clinical and a little eerie.

### 30. ★ Murmuration
- **Tools:** `nvidia-warp` flocks the birds · `pyvista` renders them · `vapoursynth` blends the motion
- **Needs:** nothing
- **Prompt:** Fill a dusk sky with ten thousand starlings folding and turning as one body. Fixed camera, long lens, silhouettes only. For a second, let them almost form a shape.

### 31. Walk back into the room
- **Tools:** `colmap` works out the camera positions · `nerfstudio`~ rebuilds the space · `spark-splats` flies through it
- **Needs:** 50 or more overlapping photos of a place, a strong GPU
- **Prompt:** Rebuild this room from my photos and move through it like a memory. Let the edges of the room dissolve into loose points of colour, and end on one sharp object.

### 32. The material wardrobe
- **Tools:** `gltf-transform` prepares the model · `ambientcg-api`~ supplies the surfaces · `babylon-js` renders the changes
- **Needs:** a 3D model
- **Prompt:** Keep this object perfectly still and change what it is made of every half-second: marble, rust, velvet, ice, cork. The lighting never changes. End on the least likely one.

## Pictures and people

### 33. ★ Dissolving portrait
- **Tools:** `mediapipe` finds the person · `aubio`~ finds the beats · `pixelsort` smears the pixels
- **Needs:** a portrait you may use, a track
- **Prompt:** Leave the person in this portrait untouched while the world behind them melts into streaks of colour. Every beat pulls the streaks further. Cut to the original on the last one.

### 34. One chair, twelve rooms
- **Tools:** `segment-anything` isolates the object · `comfyui` generates the rooms · `sharp` combines them
- **Needs:** a photo of an object, a free image model
- **Prompt:** Keep this chair locked in the same spot while twelve different rooms flash by behind it, from a palace to a bus shelter. Match the light each time.

### 35. ★ The honest time-lapse
- **Tools:** `exiftool` reads the capture times · `rawtherapee-cli` develops the photos · `opencv-js` steadies them
- **Needs:** a sequence of RAW photos
- **Prompt:** Turn these photos into a time-lapse that respects real time: where I stopped shooting, hold on the last frame. Steady the horizon and give it the colour of slide film.

### 36. The host who isn't there
- **Tools:** `montreal-forced-aligner` times the sounds · `three-vrm` performs them · `imscjs` draws the captions
- **Needs:** a voice recording with its script, a VRM avatar
- **Prompt:** Have this character deliver my recording to camera like a late-night TV host. Match the mouth to the sounds, add small blinks and nods, and caption every line.

## Screens and nostalgia

### 37. ★ 8-bit weather
- **Tools:** `pixelbolt` draws the sprites · `konva` stages the scene · `librashader`~ adds the old screen
- **Needs:** nothing
- **Prompt:** Show four seasons passing over one tiny pixel-art house in 12 seconds. Four colours per season. Display it on a curved, glowing old television.

### 38. ★ Found footage terminal
- **Tools:** `vhs`~ records the terminal · `ntsc-rs` ages the tape · `sox` makes the hum
- **Needs:** nothing
- **Prompt:** Make a 15-second clip that looks like a tape found in an abandoned lab. A terminal types on its own and answers questions nobody asked. Tracking errors, electrical hum, sudden end.

### 39. Endless
- **Tools:** `glslify` brings in the noise · `glslviewer` renders the shader · `gifski` makes the GIF
- **Needs:** nothing
- **Prompt:** Make a 4-second GIF of liquid chrome that loops so cleanly nobody can find the join. Two colours reflected in the metal, no text.

### 40. The app, minus the waiting
- **Tools:** `scrcpy`~ records the phone · `auto-editor` cuts the pauses · `frames-cli` adds the device frame
- **Needs:** an Android phone and an app
- **Prompt:** Record me completing one task in this app, cut every pause, and show it inside a phone on a bold plain background. Under 15 seconds, with one line saying what it does.
