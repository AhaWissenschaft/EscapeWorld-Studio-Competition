# EscapeWorld Studio — source review candidate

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

In a local release, Gemini uses a compatible Chrome device model. The private package includes the project's Firebase browser settings. The portable package can use Chrome's Prompt API without project settings. Cloud use requires the approved hosted domain, your consent and App Check.

For a private build with an approved Firebase web configuration, use `python release/package-release.py EscapeWorld-Private.zip --firebase-web-config /path/to/firebase-config.json`. The packager accepts browser settings only. Ordinary use begins on the Home screen.


## Provenance and limits

EscapeWorld Studio originated from an early experimental prototype personally developed by the project owner with Google AI Studio. The owner estimates that more than 90% of the current application was developed during the hackathon period. This percentage is an estimate. The contest-period work includes Firebase AI Logic integration, responsive workspaces, MVP 1.6 import, the pulse timeline, visitor mode, circuit-controlled exits, and the guided first-room flow. The competition-period additions include responsive workspaces, optional Firebase AI Logic, MVP import, pulse timeline and 3D interaction fixes. Third-party notices are collected under `THIRD_PARTY_NOTICES/`; verify distribution obligations and ownership before publication. Generic WebXR hand models include their own upstream notice. Aethelgard artwork is not included.

This archive is a private review candidate. Public release and submission require the owner's personal approval and completion of the rights review.


This private review snapshot contains the studio at product commit c6c6292. After a clean npm ci and npm run build, run python release/package-release.py EscapeWorld-Studio-c6c6292.zip. Open the included START-HERE.md after extraction. The source archive includes third-party notices for rights review.

See LICENSE for the program license and THIRD-PARTY-NOTICES.txt for dependency notices. The hand-model license accompanies the two GLB assets.
