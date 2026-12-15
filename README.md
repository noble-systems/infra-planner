# Infra Planner

Infra Planner is a web app for making interactive walkthroughs of an AWS architecture. You draw a map of the system with AWS's architecture icons and write a card for each part. Then you script the requests that move through it, one step at a time, and readers watch a dot follow each request across the map.

Common AWS parts get a ? that explains what that kind of part is, and you can write one for any other part. The finished walkthrough downloads as a single HTML file that works on phones. It works without a connection, apart from its fonts, which load from Google Fonts and fall back to the system font when offline.

The editor runs in the browser and keeps walkthroughs in the browser's local storage. There are no accounts and no server.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

`npm run build` builds the site into `dist/`. It also writes a `_headers` file there for Cloudflare Pages, with a content security policy that allows the exported page's script by its hash.

The same build also runs as a claude.ai artifact. There it saves each person's walkthroughs to their claude.ai account, so they can open them in another browser, and downloads go through claude.ai.

## Using it

The editor has four tabs: Map, Flows, Page and Preview.

### Map

Drag a service or an area from the list on the left onto the map, or click it to add it in the middle of the map. To link two parts, hover over one to show four dots around it, then drag a dot onto the other part. Select a link to drag its straight runs and its ends, and double-click a run to put a step in it. Moving an area moves everything inside it. Hold Alt to move the area alone.

The panel on the right edits whatever is selected: its label, the card readers see, and its ? explainer.

**On the map**, at the top of the left panel, switches the list to everything already on the map, nested by area, with the links in a section below. Selecting a row selects that thing on the map and brings it into view. In the list, Up and Down move through the rows, Shift adds to the selection, Delete removes what's selected and Enter goes to the panel on the right. The box above the list finds things by name.

### Flows

A flow is one request or event that readers can follow. Each flow has steps, and **‹ Back** and **Next ›** at the top of the step panel move between them. A step has a title, the text readers see, and its moves, which play one after another.

One move is open at a time. Its route is a row of parts. **+ Add a part** lists the parts linked to the end of the route first, **Pick on the map** lets you click them on the map instead, and the × on a part takes it out. The parts and links on a route light up on their own, and they go dark again when they come off it. **Turn around** sends the dot back the way it came, and **Add the way back** adds the return trip as a new move. A move is a Travel, a Side trip, Many dots or a Pause, and the panel says what each one does.

A step can also show rows of detail and a code block, a note under the step, a part shown as failed, a part renamed for that step, or another part's card.

### Page

Page holds the text around the map: the title and introduction, the legend, the button labels, the parts list and its groups, and the footer. It also has cards for things the map doesn't draw.

### Preview

Preview shows the finished page in light and dark colours, at full width or phone width. It also lists any step whose route has two parts with no link between them, since the dot cuts straight across there.

### Saving and downloading

**Download**, at the top right, saves either the finished page, as one HTML file for readers, or the editable file (`.json`). The editor can't open the page again, so the editable file is the copy to keep. **Walkthroughs**, at the top left, lists the walkthroughs saved in this browser. From there you can start a new one, open the example, import an editable file, or download one to keep or to move to another computer.

Text fields take a little markup: `` `code` ``, `**bold**`, `[a link](https://…)`, and a blank line to start a new paragraph.

## The example

`samples/starter.json` is a small web app behind CloudFront and a load balancer. Its two flows load the home page and fail the database over to its standby.

## Icons and explainers

The icons are AWS's Architecture Icons, from the package dated 31 July 2026. There are 781 of them: 302 services, 419 resources, 47 general icons and 13 group icons. AWS's icons page says "We allow customers and partners to use these toolkits and assets to create architecture diagrams."

The pack itself isn't included. To rebuild `src/library/generated/icons.json` and `catalog.json`, download the pack from https://aws.amazon.com/architecture/icons/, save it as `vendor/aws-icons.zip` and run `npm run icons`.

The pack still has icons for services AWS has retired or stopped selling, such as Amazon WorkDocs and AWS App Mesh. `src/library/lifecycle.ts` lists them, taken from AWS's service lifecycle page (https://docs.aws.amazon.com/general/latest/gr/service-lifecycle.html). The palette and a part's panel say "Retired", "Closed to new customers", "Ends" or "Now" followed by the new name. The list is kept apart from the generated catalog, so rebuilding the icons doesn't lose it. Check it against AWS's page whenever the pack is updated.

The ? explainers are in `src/library/basics/`. There are 123 of them, for common services and areas. Each one links to the AWS documentation page it was written from, and all 123 were checked against those pages on 4 November 2026. `npm run basics` merges the files into `src/library/generated/basics.json`. Any explainer can be edited for one walkthrough from a part's panel without changing the library.

## What's where

- `src/model/` is the saved file format (`types.ts`), the defaults, and the check that runs on every file opened or imported (`normalize.ts`).
- `src/render/` turns a walkthrough into the map: label and line positions, link routes, the dot's paths, and the data the exported page plays.
- `src/viewer/` is the exported page: its styles, its HTML, and `runtime.ts`, the script inside every page. Vite bundles that script on its own so the editor can paste it into each download.
- `src/editor/` is the editor. `Canvas.tsx` does the drawing and dragging, `store.ts` holds the walkthrough and its undo history, and `cloud.ts` and `host.ts` handle the claude.ai storage and downloads.
- `src/library/` is the icon catalog, the explainers and the search.
- `scripts/` rebuilds the icons, the explainers and the example. It also exports a walkthrough file to a page from the command line (`npm run export -- samples/starter.json out.html`) and serves a build the way Cloudflare Pages would (`npm run serve`).
- `tests/` has the unit tests and the end-to-end scripts.

## Tests

```bash
npm test
```

`npm test` runs the unit tests in `tests/unit/` with Vitest. They cover the text markup, link routes, the check on opened files, the starter example, the step panel's moves, the On the map list, search, the list of retired services, and the bugs the November 2026 sweep found (`tests/unit/sweep.test.ts`).

```bash
npm run e2e
```

`npm run e2e` runs nine scripts in headless Chrome. All but `hostile-file.mjs` need the dev server running in another terminal on port 5174, which is where they look:

```bash
npm run dev -- --port 5174
```

- `build-flow.mjs` builds a small walkthrough with the mouse and plays its exported page.
- `artifact-sim.mjs` runs the editor with a stand-in for claude.ai's storage and downloads.
- `smoke.mjs` opens the starter example and goes through every tab.
- `step-panel.mjs` works the step panel on the starter example.
- `crash.mjs` breaks the editor on purpose and checks the crash screen.
- `storage-full.mjs` fills the browser's storage and checks the open walkthrough can't be lost.
- `hostile-file.mjs` exports a walkthrough file built to attack the page and checks none of it runs.
- `map-list.mjs` works the On the map list.
- `download-menu.mjs` works the Download menu.

Apart from `crash.mjs`, which breaks the editor on purpose, any script error on a page fails a run. The scripts use the Chrome installed at `C:/Program Files/Google/Chrome/Application/chrome.exe`. Set `CHROME` to use another.

```bash
npm run check:public
```

`npm run check:public` builds the site into `dist/` and tests it in headless Chrome, served with its headers the way Cloudflare Pages would serve it. `npm run serve` serves the last build at http://localhost:4173.

## Known limits

- One person at a time. Nothing is shared live, and a walkthrough edited in two browser tabs or two browsers keeps whichever was saved last.
- Links are drawn with straight runs and right angles, and they don't steer around parts. Drag a run to move it.
- When a route passes through a part, the dot cuts across that part's icon.
- On claude.ai, a walkthrough over about 250 KB is saved in the browser only, because the account store takes smaller documents. The top bar says so.
- It has only been tested in Chrome, with a mouse. Firefox, Safari and touch screens haven't been tried.
#   i n f r a - p l a n n e r 
 
 