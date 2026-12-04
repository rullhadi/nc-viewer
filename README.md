# RullLabs NC Viewer

A browser-based CNC G-code viewer in **one standalone `index.html` file**,
released under the **MIT License**. CSS and JavaScript are embedded in the
HTML; there are no separate runtime assets, external libraries, CDN requests,
build requirements, or backend.

## Getting started

Open `index.html` in a modern browser (Chrome, Edge, or Firefox), or upload
**only `index.html`** to static hosting. It also works offline. Program files
are processed locally and are not uploaded to a server.

`README.md` and `LICENSE` are documentation, not runtime dependencies.
The full MIT license is also embedded in the HTML so it accompanies
standalone copies.

## Usage

1. Click **Add files**, or drag and drop multiple plain-text G-code files.
2. Check the files you want to display together. Click a filename to select
   the active program. Each file retains its original coordinates.
3. Click **Play**, choose a speed, or scrub through the simulation.
4. Click a motion line in the code panel to jump to its tool position.
5. The default view is **XY** on every page load. **3D Iso** is optional.
   Scroll or use the buttons to zoom, drag to pan, and click **Fit** to
   frame all visible files.
6. Click **Load examples** to add two sample programs.
7. Switch between **Light mode / Dark mode** without resetting playback.
   By default, the page follows the browser/system theme, including live
   changes. A manual choice is saved locally and takes priority on later
   visits. Switching still works if browser storage is blocked, but the
   preference then lasts only for the current session.

The interface uses a **Liquid Glass** style with translucent panels,
backdrop blur, reflective edges, and rounded controls. Browsers without
backdrop-filter support fall back to solid panels.

## Cutting sequences, marking, and burning

- **Mark:** orange dashed paths. Default ON `M09`, OFF `M10`.
- **Burn:** red solid paths. Default ON `M07`, OFF `M08`.
- **Rapid G0:** gray dashed paths; not included in sequences.
- **Unclassified feed:** file color; never automatically treated as mark/burn.
- **Sequence numbers:** numeric labels `1`, `2`, etc. at the start of paths
  in the active file. Numbering follows the combined mark/burn execution
  order within each file. It is not the G-code N number or an optimized
  cutting order.
- A sequence is a continuous feed run with mark/burn active. OFF, a new ON
  (including repeated ON), a process change, or rapid splits the sequence.
  ON without motion creates no empty sequence. Interpolated segments of
  one arc belong to the same sequence.
- Select a sequence or use the arrow buttons to jump to its beginning.
  The current process and sequence are displayed during playback.
- Open **M-code settings · Mark / Burn**, adjust the four ON/OFF codes,
  and click **Apply & reprocess**. All files are reclassified without
  changing their G-code. Playback resets to the beginning. These settings
  are page-session only and are not retained after reloading.
- Codes must be distinct M0–M999 values, excluding M2/M30/M98/M99.
  OFF affects only its matching active process. Process commands apply
  before motion on the same block.
- M11/M12 are not automatically treated as ON. M-code meanings vary by
  machine: M7/M8/M9 are also commonly coolant commands. Verify settings
  against your controller documentation; colors do not verify physical
  machine behavior.

## Supported commands and limitations

- G0/G1: linear XYZ motion.
- G2/G3: XY arcs using I/J or R, including full I/J circles and Z
  interpolation (helices).
- G20/G21: inches/millimeters, converted to millimeters internally.
- G90/G91: absolute/incremental endpoints; default G90.
- G90.1/G91.1: absolute/incremental arc centers; default incremental,
  independent of endpoint coordinate mode.
- G94 feed in units/minute, default 300 mm/min. Rapid assumes 3,000 mm/min.
- M2/M30 end parsing. Only the four configured mark/burn M-codes affect
  classification. Other M-codes are ignored, except subprogram commands
  that stop parsing. Classification does not alter geometry.
- Unknown G-codes, macros, and subprograms stop parsing with a note.
  Only the successfully processed portion is displayed.
- G18/G19 arcs, canned cycles, G54–G59/G92 offsets, G41/G42 compensation,
  tool-length compensation, G93/G95, and machine transformations are
  unsupported.
- The 3D view is a fixed isometric projection, not a 3D machine model.
- Time estimates use distance and feed only, not actual machine cycle time.
- Limits: 20 files, 5 MB/file, 250,000 segments/file, and 8,000 displayed
  code lines. Parsing is not limited by the code panel's display cap.
- Arcs use polyline approximations with up to 4,096 segments per arc.

**Not a machine safety check:** there is no material-removal, collision,
kinematics, or postprocessor validation. Always verify programs with an
appropriate simulator or controller before operating a CNC machine.

## SEO and indexing

The HTML includes a title and description, canonical URL, robots meta,
Open Graph, Twitter Card, WebApplication structured data, and explanatory
content available without waiting for JavaScript. All page content and
metadata are in English.

The primary URL is **https://ncviewer.rulllabs.my.id/**. If it changes,
update the canonical, `og:url`, and JSON-LD URL/ID.

After deploying:

1. Ensure the public HTTPS page returns HTTP 200 without login, crawler
   challenges, or an `X-Robots-Tag: noindex` header.
2. Ensure hosting `robots.txt` does not block Googlebot or the whole site
   with `Disallow: /`. Robots meta cannot override server crawling blocks.
3. Verify the domain in Google Search Console, inspect the primary URL,
   and select **Request Indexing**.
4. Where possible, permanently redirect HTTP and `/index.html` variants
   to the primary HTTPS URL through hosting configuration.

Canonical and indexing permissions do not guarantee search inclusion or
rankings. Local files and the GitHub repository do not replace deployment
on the primary domain. A sitemap is optional for a single-page site.

## Checking the viewer

Use **Load examples** to check multiple files, marking/burning, numeric
sequences, playback, zoom, and theme switching in your browser.
The single-file build was checked with parser and theme initialization
tests during consolidation.

## License

Original project code is available under the [MIT License](LICENSE).
Retain the full license and copyright notice when redistributing.
