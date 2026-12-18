# Industrial Digital Twin | Engineering review and verification

**Belt conveyor weighing • 18 December 2026 • Simulated data**

## Result

The cinematic run totals **3.017508 t** against a simulated reference of **3.000000 t** at 60 seconds. The difference is **+17.508 kg (+0.5836%)**. An accelerated offset on the first load cell reaches +2.000 kg at 54 seconds. Stopping the drift leaves this bias in the measurement. The controller keeps integrating a positive flow error during the final six seconds.

The controller error includes pulse quantization and filtering. Instantaneous flow error can fall between adjacent samples even as the overall trend rises. The example does not establish the accuracy of an installed scale.

## Reviewed measurement path

- **Physical system.** HO-101 feeds CV-101, which discharges through CH-102 onto CV-102. The simulated downstream run command enables CV-101. SE-102 indicates rotation. Its signal does not implement a safety interlock.
- **Load path.** BS-101 transfers load to WE-101A and WE-101B. The two forces include tare and their respective shares of the material load. The junction box JB-101 routes their signals to WIQ-101. The model retains both channels for imbalance diagnostics.
- **Speed.** SE-101 supplies pulses. Counting them over a fixed gate produces the speed estimate. At the nominal 2 m/s operating point, quantization produces slight speed oscillations in the film.
- **Controller.** Scaling, tare subtraction, filtering and span correction yield calibrated linear loading Q in kg/m. WIQ-101 uses D = 3.6 Q V in t/h, subject to low-load cutoff and any enabled fallback. Positive flow contributes D × Δt / 3600 tonnes each step. The independent physical reference uses the simulated material load and belt speed.
- **Traceability.** The register contains 15 assets. The graph contains 24 nodes and 37 directed relationships. Separate force nodes represent the two cells. The graph excludes speculative causal and maintenance links. The interactive explorer uses forces, positioning constraints, collision clearance, a selected neighbourhood and context drawer. The film uses a fixed subset of the same edges for readability.
- **Evidence limits.** The geometry, locations, parameter values, diagnostics and permissive logic are illustrative. Equipment metadata follows a CFIHOS-inspired structure without claiming compliance. The schematic is not an as-built drawing. There is no site validation, plant connection, autonomous diagnosis or operational AI.

## Cinematic scenario

The application uses the same Plant and Simulator modules as the interactive workspace. The film starts with preloaded belts, seed 1234 for CV-101, a nominal loading of 25 kg/m and a reference speed of 2 m/s. The 180 t/h reference adds 0.05 t per second. The single imposed disturbance is +10 kg/min on WE-101A from 42 to 54 seconds. This rate was chosen for visibility.

| Time (s) | Offset (kg) | Q (kg/m) | Flow (t/h) | Calculated mass (t) | Difference (kg) |
|---:|---:|---:|---:|---:|---:|
| 30 | 0.00 | 25.000 | 179.189 | 1.499994 | -0.006 |
| 42 | 0.00 | 25.000 | 180.249 | 2.099946 | -0.054 |
| 45 | 0.50 | 25.119 | 181.109 | 2.250253 | +0.253 |
| 48 | 1.00 | 25.316 | 182.525 | 2.401522 | +1.522 |
| 54 | 2.00 | 25.731 | 185.516 | 2.707804 | +7.804 |
| 60 | 2.00 | 25.832 | 186.244 | 3.017508 | +17.508 |

The table reports exact simulation checkpoints rounded for display. The 60-second checkpoint is the end boundary. The last encoded image is at 59.967 s. The CSV contains the 300 history samples at 0.2 s intervals.

## Verification record

1. **25 Node tests passed.** Fourteen regression checks cover the earlier guided run. Seven additional tests check metadata, graph references, equations, chapter timing, force balance, flow, integration, deterministic replay and the cinematic endpoint. Four solver tests cover 120 fitted graph configurations across four panel sizes, both graph modes and all asset selections.
2. **Browser checks.** Edge loaded the actual application at 1920 × 1080 and 1440 × 900. All 15 drawing selections matched the shared selection, 3D group, graph and register. WE-101B linked to the cell model and cell trend. Clicking JB-101 in the graph selected it in 3D. The equation view rendered 24 KaTeX expressions without a KaTeX error element. Film pause and exit worked. A later adjustment to the graph layout passed the geometry checks. The repeat browser run was unavailable due to an automated approval quota. Geometry tests do not check rendered typography.
3. **Media.** The browser rendered the application canvas with actual Three.js geometry, live plant calculations and sampled trends. A frame-controlled capture generated 1,800 images for H.264 encoding. The silent MP4 has a duration of 60.00 s, 1920 × 1080 pixels, 30 fps and yuv420p pixel format. The entire stream was decoded and one frame per second was visually reviewed. The simulated-data indicator remains on the canvas throughout.
4. **Scope.** These are software consistency checks. They do not replace calibration, a verified plant register, reviewed electrical drawings, safety review or field testing.

