# RallyCam 3

A single-player, browser-based 3D tennis game for a laptop webcam. Each build includes the game assets, pose model and WebAssembly runtime. No camera footage is uploaded or saved. The browser remembers mode and settings on this device.

## Play

[Open RallyCam](https://rally-cam.vercel.app/) in a recent Chrome or Edge browser with hardware acceleration and WebGL 2. Choose **Quick Match**, set the AI level and select **Manual** to move the player yourself. Enable the camera or play with the keyboard or touch controls.

To run from a clone, use Node.js 22.12 or newer and run `npm ci`, then `npm run dev`. Open the localhost URL printed by Vite. Run `npm test` to check the simulation.

## Production and offline builds

Run `npm run build` to generate `dist/` and `npm run preview` to try it locally. The Vercel project uses the repository root, the Vite preset and the output directory in [vercel.json](vercel.json). On other hosts, serve the contents of `dist/` at the site root over HTTPS. Camera access requires a secure browser context.

For a standalone copy, run `node offline.mjs` after building, then open `RallyCam-3.html` in Chrome or Edge. See [Start here.txt](Start%20here.txt) for a local server fallback if the browser blocks camera access for files.

## Court and controls

Version 3 adds a hard court with a sunset panorama and modeled courtside equipment. The player rigs use articulated legs and arms, shot preparation, two-handed backhands, a serve toss and a follow-through. The game resolves collisions in simulation steps of at most 1/120 second. Speed feedback reports the in-game ball velocity at release. The ball and its halo are enlarged for readability. The 3D resolution steps down if the frame rate stays low. The interface remains at the display resolution. Hardware acceleration is strongly recommended, especially for webcam play.

## Set up the camera

1. Place the laptop on a stable surface. Clear the full reach of your arm and racket in every direction, including overhead, away from people, pets and the laptop. Use controlled, compact strokes. The game cannot check room clearance.
2. Select a mode and difficulty or drill, then press the start button. Select your racket hand. **Manual** lets you move in every direction. For a smaller room, select **Small** in Settings or switch to **Automatic** footwork. During a match you can switch at the top right.
3. Open **How to calibrate** for an illustrated guide, then choose **Enable camera** and allow access. Face the lens in even light, starting about 2 m (6 ft) away. Stand between the brackets and keep your racket hand slightly away from your waist. When **Shoulders**, **Hips** and your racket wrist are checked, hold still for one second. No swing is needed. If the bar stops, follow the cue under the video. A short missed detection pauses the hold. After 12 seconds you can also choose **Restart camera**. Choose **Recenter** if you move the laptop.
4. When the screen says **Camera ready**, check the miniature court. White shows your position and cyan shows your target. Try a short swing to check the detected shot and power. Raise your free hand above your shoulder for a little over a second to start or click the start button.
5. The video label shows **Rim tracked**, **Tape tracked** or **Wrist tracking**. Optional bright pink tape on the racket tip helps against a plain background. A single webcam cannot measure the true impact position, spin or racket speed precisely. Power and timing are in-game estimates. Avoid full-force swings.

## Move and place shots

**Manual footwork.** Step sideways for width. Move a little closer to the camera to approach the net, then return to your original spot to get back to the baseline. Depth is estimated from your calibrated torso size, so stand upright. White brackets suggest a receiving position when the ball is out of reach. Stay back until the serve bounces. Use Recenter from pause if the baseline moves. You can volley subsequent balls. The game pauses if you leave the frame. Return to view and raise your free hand to resume.

**Free hand aim.** Move your non-racket hand across your chest to steer the cyan target. Shoulder height aims deep. Lower toward the waist for a shorter shot. Drop the hand out of the aiming region to hold the target. For one-handed play, select **Swing** under Camera aim. Swing left or right to steer, faster for depth.

**Shot selection.** Start with the racket to one side. Swing toward the center as the timing bar fills the white zone. The detector filters outward preparation and recovery motions. If the camera loses the racket during a strong turn, use a more compact stroke facing the lens. Swing level for flat, low to high for topspin, steeply upward for a lob or downward for slice. A short upward movement is enough. Select a shot at the bottom of the screen to lock its type in camera mode. Select it again to unlock. The dotted path previews good contact at the selected target, shot type and power. Your next swing, timing and reach affect actual placement. Lime indicates the incoming bounce.

**Keyboard and pointer.** WASD moves the player. Arrows adjust the aim point. Number keys 1, 2, 3 and 4 select flat, topspin, slice and lob. Press Space to swing. Hold Shift for power or Q for a soft shot. Use M to toggle automatic movement, G for the shot guide, and Escape to pause. Drag on the near court to move. Point at the far court to aim, then tap or click to strike. Returning to the main menu stops camera capture.

## Modes

- **Quick Match** is one return game. The computer serves every point. Score 15, 30, 40 and game, with deuce and advantage.
- **Tournament** has a quarterfinal, semifinal and final. Each win raises difficulty by one level up to Professional.
- **Stroke Training** sends 12 forehands, backhands or alternating feeds. Review correct strokes, timing and power. Keyboard strokes choose a side based on player and ball position.
- **Fitness** counts returns and swings during 1, 2, 5 or 10 minutes of active play. The clock stops when paused.

## Development

The `predev` and `prebuild` scripts copy the browser runtime from the locked MediaPipe dependency to `public/wasm/`. This directory is generated and ignored by Git. The pose model and both court illustrations are stored in the repository.

For the Chromium browser checks, create a scratch folder and run the development server on port 3000 with `npm run dev -- --port 3000`. Tests use the system Chromium at /usr/bin/chromium.

- `node tests/smoke.js` checks the real renderer and keyboard play.
- `node tests/controls.js` checks diagonal movement, independent aim, trajectory changes and shot selection in 3D.
- `node tests/touch.js` checks left-handed touch controls in portrait orientation.
- `node tests/flows.js` uses simulated poses and a lightweight renderer to check calibration help, camera restart, gestures and game modes.
- `node tests/camera.js path/to/person.jpg` runs the real model on a simulated camera showing a front-facing person. The test fixture used during development is the [MediaPipe sample](https://storage.googleapis.com/mediapipe-assets/pose.jpg).

## Credits

The court uses Three.js, Lucide icons, Inter, Barlow and Barlow Condensed. Tracking uses MediaPipe Tasks Vision and the [Pose Landmarker Lite model](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task). The local WebAssembly files match the locked Tasks Vision package. Third-party notices are in public/licenses and dist/licenses. The background illustrations are original generated artwork. The hills, trees and crowd form a fixed panorama. The players, equipment, court, ball and shot previews are rendered in real time.

## Visual and motion references

The court layout and sightlines were compared with images of the [Indian Wells Tennis Garden](https://en.wikipedia.org/wiki/Indian_Wells_Tennis_Garden) and [tennis courts](https://en.wikipedia.org/wiki/Tennis_court). Preparation, timing and posture were checked against public technique clips of a [forehand](https://commons.wikimedia.org/wiki/File:0DRIVE.ogv), [two-handed backhand](https://commons.wikimedia.org/wiki/File:0REVES_2_MANOS.ogv) and [serve](https://commons.wikimedia.org/wiki/File:0SAQUE.ogv). These reference photos and clips are excluded from the game and source archives.

## Reproducing the render

Use the development server and Chromium setup described above. Run `node tests/capture.mjs stills 2560 1440 225,233,238,239,250,316,395,568` to capture high-resolution stills in `scratch/review/stills`. The last argument gives the 60 Hz simulation ticks. The capture uses a seeded opponent, automatic footwork and scripted shot choices. It renders full frames independently of the test computer’s frame rate. The game loop and camera tracker use live inputs during normal play.

To render a nine-second demonstration with synchronized contact sounds, use a fresh output folder and run the following in a POSIX shell with FFmpeg installed.

```sh
MOVIE=1 node tests/capture.mjs film 1280 720 95:635:2
ffmpeg -framerate 30 -pattern_type glob -i 'scratch/review/film/*.jpg' -f f32le -ar 48000 -ac 1 -i scratch/review/film/audio.f32 -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart RallyCam-3-Rally.mp4
```
