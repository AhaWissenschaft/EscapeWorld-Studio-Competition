# EscapeWorld Studio

EscapeWorld Studio is a browser-based room-design and experiment studio. It offers 2D and 3D room editing, a component library, idealized optical ray paths, virtual circuits, a pulse timeline, MVP 1.6 project import and local project export. Models are not safety certification or production instructions.

Choose **Build a room** on the welcome screen to name, theme and play a room with a light puzzle. Use **Edit room** to furnish it, or **Play an example** to try the observatory. Both paths use the existing scene, ray and circuit simulation without AI.

## Requirements and local setup

Install Node.js 24 or later and npm. In this directory run:

```sh
npm ci
npm test
npm run lint
npm run build
npm run dev
```

Open the loopback URL printed by Vite. Core design and simulation work without network access or AI. The production build is in `dist/`; serve it over HTTP from loopback rather than opening it via `file:`. Python 3 can serve it using `python -m http.server 8000 --bind 127.0.0.1 --directory dist`.

## Design a room with Gemini

On Home, choose **Plan with Gemini**. Describe the room and what should happen, then select **Ask Gemini**. The status appears below the button. Chrome may offer a first-time model download. A validated suggestion shows a floor plan and an **Add room to project** button. **Start from a template** opens an editable example when AI is unavailable.

The portable local build can use a compatible Chrome device model without project settings. Cloud fallback requires a separately configured Firebase project, a permitted Gemini API provider and App Check. This repository does not include Firebase credentials or debug tokens. The demonstrated cloud fallback was tested privately; an organizer-approved no-cost judging configuration is being clarified. Model availability and downloads depend on Chrome and device support.

For a private build with an approved Firebase web configuration, use `python release/package-release.py EscapeWorld-Private.zip --firebase-web-config /path/to/firebase-config.json`. The packager accepts browser settings only. Ordinary use begins on the Home screen.


## Provenance and limits

EscapeWorld Studio originated from an early experimental prototype personally developed by the project owner with Google AI Studio. The owner estimates that more than 90% of the current application was developed during the hackathon period. This percentage is an estimate. The contest-period work includes Firebase AI Logic integration, responsive workspaces, MVP 1.6 import, the pulse timeline, visitor mode, circuit-controlled exits, and the guided first-room flow. The competition-period additions include responsive workspaces, optional Firebase AI Logic, MVP import, pulse timeline and 3D interaction fixes. Third-party notices are provided in `THIRD-PARTY-NOTICES.txt` and `THIRD_PARTY_NOTICES/`. Generic WebXR hand models include their own upstream notice. Aethelgard artwork is not included.

The source is available under Apache-2.0. Third-party components and assets retain their own licenses and notices.


To build a local test ZIP after `npm ci` and `npm run build`, run `python release/package-release.py EscapeWorld-Studio.zip`. Extract it and open `START-HERE.md`. No credentials are included. Optical and circuit calculations are simplified planning models, not safety certification.

See LICENSE for the program license and THIRD-PARTY-NOTICES.txt for dependency notices. The hand-model license accompanies the two GLB assets.
