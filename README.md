# Belt Weigher Digital Twin

## Open the application

Extract the entire ZIP. On Windows with Node.js 20 or later, double-click **Demarrer.cmd** and keep its console open. Alternatively, run `npm start` in this directory, then open http://127.0.0.1:4173/. This server binds only to the local machine. Stop it with Ctrl+C. Opening index.html directly bypasses the module server.

Three.js 0.160, KaTeX 0.16.9 and fonts load from the Internet. A WebGL-capable browser is required. No npm packages are needed for ordinary operation. The separate MP4 plays offline.

## Watch the film

Select **Film** in the header or open http://127.0.0.1:4173/?film. The presentation starts with an independent plant simulation at the default settings. It does not use local notes, previous runs or user input values. Opening the film replaces the current workspace session. Open the link in another tab to keep a live run.

- Space or click the image to pause and resume.
- R replays from the initial state. Escape returns to a fresh workspace.
- Move the pointer to reveal the controls. The recording contains only the presentation canvas.
- The separate **Layout → Guided demo** retains the earlier hands-on demonstration with adjustable panels. Its drift lasts 13 seconds. The film uses the revised 12-second experiment.

## Explore the workspace

Drag a separator, or focus it with Tab and press the arrow keys. Double-click to reset a split. Collapse with the minus button, expand with plus and maximize with the corner icon. Escape closes a modal first and restores the panel next. Narrow screens use a stacked layout.

**Layout** provides Balanced, Graph focus, 3D focus, Model focus and Reset layout. Dimensions are saved locally as twin.layout.v1. The browser also stores graph view, tag visibility and optional maintenance notes. No data is sent to a plant.

Select an instrument on the schematic. Compare the highlighted 3D component, graph node, metadata, linked equation and trend. In the graph, drag nodes to pin them, drag the background to pan, scroll to zoom and click a node for its relationships. Drag the drawer edge to resize. Edge titles and the drawer provide details when a name cannot fit on the line.

## Verification and reproduction

Run `npm test` for the Node checks. See ENGINEERING-REVIEW.md, test-results.txt and film-samples.csv.

To repeat browser verification or recording on Windows, use Microsoft Edge, install Playwright Core as a development tool using `npm install --no-save --package-lock=false playwright-core`, and put an H.264-capable FFmpeg on PATH or point the FFMPEG environment variable at ffmpeg.exe. Keep the local server running in a separate terminal. From an empty output directory, invoke the following commands with the full path to each script.

- `node verify.cjs` runs the cross-view smoke test and writes screenshots.
- `node record.cjs --preview` writes representative JPEG frames.
- `node record.cjs` writes Belt-Weigher-60s.mp4 in the working directory and replaces any earlier file of that name there.

The recorder advances the running presentation at 30 output frames per second. Plant steps remain at 50 Hz. Export duration depends on GPU and CPU speed. The separate recording dependencies are excluded from this archive.

