# EscapeWorld Studio: private review build c6c6292

Unzip the complete archive. On Windows run Start-EscapeWorld.cmd. On macOS or Linux run python3 start-escapeworld.py. Python 3.8 or later is required. Keep the terminal open while using the studio. The local server listens on loopback.

Choose English or Deutsch. Select Build a room to name and style your room, then create and play it. Turn on the light, watch the sensors unlock the door, and walk out. Choose Edit room to add furniture and use Play room to test it again. Play an example opens the furnished Meridian Observatory.

The manual features run offline. Live cloud assistance requires authorized Firebase web configuration, user consent and App Check. The local model depends on browser and hardware availability. Export a project before clearing browser storage.

## Design a room with Gemini

On Home, choose **Plan with Gemini**. Describe the room and what should happen, then select **Ask Gemini**. The status appears below the button. Chrome may offer a first-time model download. A validated suggestion shows a floor plan and an **Add room to project** button. **Start from a template** opens an editable example when AI is unavailable.

In a local release, Gemini uses a compatible Chrome device model. The private package includes the project's Firebase browser settings. The portable package can use Chrome's Prompt API without project settings. Cloud use requires the approved hosted domain, your consent and App Check.

For a private build with an approved Firebase web configuration, use `python release/package-release.py EscapeWorld-Private.zip --firebase-web-config /path/to/firebase-config.json`. The packager accepts browser settings only. Ordinary use begins on the Home screen.

