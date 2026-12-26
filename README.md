<img src="docs/header.png" alt="Home Planner: a flat drawn as a floor plan on the left, rising into a furnished 3D home on the right">

Plan and decorate your home in 2D and 3D, on a Mac or in the browser. Draw rooms or trace a floor plan, try out
colours and furniture, then walk round and see how it looks at any time of day.

**[Open it in your browser](https://homeplanner.aaronfisher.net)**, on a computer, tablet or phone, or [install the Mac app](#install-the-mac-app).

![A furnished flat shown as a floor plan and in 3D](docs/app.jpg)

| By day | In the evening |
| --- | --- |
| ![A photo of a lounge with a garden outside the window](docs/lounge.jpg) | ![The same lounge lit by its lamps](docs/evening.jpg) |

## What it does

- **Draw:** rooms, doors, windows, stairs and roofs, over several floors. Or trace over a picture of a floor plan.
- **Decorate:** paint, wallpaper, tiles, panelling, skirting, flooring, curtains and blinds.
- **Furnish:** pick from a library of furniture, or add your own 3D models (`.glb`).
- **See it:** walk through at eye level, in daylight for any month and hour, or lit by its lamps. Make a photo-realistic
  picture of any view, and compare up to four versions or colours side by side.
- **Get it done:** a shopping list with quantities and costs, checks for blocked doors and tight walkways, wall drawings
  for sockets and switches (based on UK guidance), printing, and export to Blender.

The checks are a planning aid, not professional advice. Have a qualified electrician or builder confirm anything that matters.

## Install the Mac app

1. Download the latest `.dmg` from [Releases](https://github.com/AaronF/home-planner/releases/latest): **arm64** for
   Apple Silicon Macs (M1 and later), **x64** for Intel Macs.
2. Open it and drag **Home Planner** into **Applications**.
3. Open the app. It isn't signed with an Apple Developer ID, so the first time macOS will say it can't check it. Go to
   **System Settings → Privacy & Security** and click **Open Anyway**.

## Your plans stay with you

Plans save automatically on your own computer, or in your own browser, and are never uploaded. Browsers sometimes clear
old data, so save a copy now and then if you use the website. The Mac app contacts GitHub when it opens, only to
see if there's a newer version.

- **Using more than one Mac:** in the **Project** tab, choose a folder that syncs, such as iCloud Drive, Google Drive or
  Dropbox. Edit on one Mac at a time. If two change the plan at once, both versions are kept.
- **Backing up or moving a plan:** **Save a copy…**, in the menu under the project's name, writes one file with
  everything in it. The browser and the Mac app keep separate plans, so this is also how to move between them.
- **Updating:** plans live in `~/Library/Application Support/Home Planner`, so they're kept when you replace the app.

## Run it from the code

Needs [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev     # in the browser: open the address it prints
npm run app     # in a Mac app window, with its own separate plans
npm test        # self-checks
npm run dist    # build the Mac installers into release/, and add one to the build number
```

It's plain JavaScript with [three.js](https://threejs.org), [Vite](https://vite.dev) and
[Electron](https://www.electronjs.org), and no framework. Where things are:

| | |
| --- | --- |
| `src/main.js` | the page: state, saving, undo and the side panel |
| `src/plan.js`, `src/geom.js` | the 2D plan, and the geometry shared with 3D |
| `src/view3d.js`, `src/furniture.js` | the 3D view, and the furniture catalogue |
| `src/render.js`, `src/photo-finish.js` | photos: path tracing, then cleaning up the grain |
| `src/quantities.js`, `src/checks.js`, `src/electrics.js` | shopping list and layout checks |
| `electron/` | the Mac app's window, plans folder and update check |

If you build your own version, leave `productName` and the way `electron/main.js` loads the page alone: saved plans are
tied to both.

## Problems and ideas

Please [open an issue](https://github.com/AaronF/home-planner/issues). Screenshots help, but check they don't show
anything private, such as your address.

## Copyright

Copyright © 2026 AaronF. All rights reserved. The code is here to read, but it has no open source licence, so please ask
before copying, changing or sharing it. The libraries it uses have their own licences, listed in
[third-party-notices.txt](public/third-party-notices.txt).
