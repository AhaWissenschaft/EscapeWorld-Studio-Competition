import { defaultPreferences, GRID_STEPS, type StudioPreferences } from './core/studioPreferences';
import type { Language } from './types';

export type WelcomePage = 'start' | 'build' | 'help' | 'settings';
export type WelcomeAction = 'manual' | 'gemini' | 'optics' | 'circuit' | 'observatory' | 'try' | 'replay' | 'open';

const copy = {
  de: {
    start: 'Start', help: 'Hilfe', settings: 'Einstellungen', close: 'Schließen', language: 'Sprache',
    title: 'Baue deinen Escape Room',
    intro: 'Gestalte einen Raum und probiere aus, ob sich seine Tür mit einem Rätsel öffnen lässt.',
    build: 'Raum bauen', buildText: 'Wähle einen Namen und einen Stil. Ein Lichträtsel ist schon dabei.',
    tryRoom: 'Beispiel spielen', tryText: 'Kannst du die Tür der Sternwarte öffnen?',
    advanced: 'Planungswerkzeuge', manual: 'Studio öffnen', manualText: 'Bearbeite dein Projekt, platziere Bauteile und prüfe Rätsel.',
    name: 'Wie heißt dein Raum?', sampleName: 'Mein erster Escape Room',
    style: 'Wie soll dein Raum aussehen?', lab: 'Labor', observatory: 'Sternwarte',
    size: 'Wie groß soll er sein?', buildPlay: 'Raum erstellen und spielen', back: 'Zurück',
    bench: 'Eine Werkbank in den Raum stellen', replay: 'Meinen letzten Raum spielen',
    invalidName: 'Gib einen Raumnamen ohne die Zeichen < > " \' ` ein.',
    buildFailed: 'Der Raum konnte nicht erstellt werden. Prüfe deine Auswahl.',
    roomLimit: 'In diesem Projekt sind bereits 20 Räume. Entferne einen Raum oder öffne ein anderes Projekt.',
    gemini: 'Mit Gemini planen', geminiText: 'Öffnet den Planungsberater. Du entscheidest, ob du eine KI-Anfrage stellst.',
    open: 'Projekt öffnen', examples: 'Vorlagen für das Studio',
    optics: 'Spiegel und Detektoren', opticsText: 'Starte einen Testimpuls und verfolge seinen Weg über einen Spiegel.',
    circuit: 'Schalter und Relais', circuitText: 'Schließe zwei virtuelle Schalter und beobachte die Statusleuchte.',
    append: 'Ein Beispiel wird als zusätzlicher Raum in deinem Projekt angelegt. Du kannst es mit Rückgängig entfernen.',
    mode: 'Arbeitsmodus', studio: 'Studio', expert: 'Experte (CAD)', view: 'Hauptansicht', snap: 'Rasterfang', off: 'Aus',
    startup: 'Beim Öffnen', workspace: 'Direkt zum letzten Projekt', showStart: 'Startbildschirm anzeigen',
    egress: 'Wege in der Ansicht einblenden', save: 'Einstellungen speichern', reset: 'Standardwerte laden',
    leftPanel: 'Bauteile und Projekte zeigen', rightPanel: 'Eigenschaften und Prüfung zeigen',
    settingsInfo: 'Die Einstellungen gelten in diesem Browser. Deine Projektdateien bleiben separat.',
    settingsHint: 'Der Rasterfang rundet beim Ziehen die Position auf den gewählten Abstand. Präzisionsfelder erlauben eigene Werte.',
    unsaved: 'Der Browser blockiert das Speichern. Die Einstellungen gelten bis zum Schließen der Seite.',
    figure: 'Ein Raum, in dem ein Lichtstrahl über Spiegel zur Tür führt',
    dismiss: 'Meldung schließen'
  },
  en: {
    start: 'Home', help: 'Help', settings: 'Settings', close: 'Close', language: 'Language',
    title: 'Build your escape room',
    intro: 'Design a room and try solving its puzzle to open the door.',
    build: 'Build a room', buildText: 'Choose a name and a look. Your room comes with a light puzzle.',
    tryRoom: 'Play an example', tryText: 'Can you open the observatory door?',
    advanced: 'Planning tools', manual: 'Open the studio', manualText: 'Edit your project, place components and test puzzles.',
    name: 'What is your room called?', sampleName: 'My first escape room',
    style: 'What should your room look like?', lab: 'Laboratory', observatory: 'Observatory',
    size: 'How big should it be?', buildPlay: 'Create and play', back: 'Back',
    bench: 'Put a workbench in the room', replay: 'Play my latest room',
    invalidName: 'Enter a room name without the characters < > " \' `.',
    buildFailed: 'The room could not be created. Check your choices.',
    roomLimit: 'This project already has 20 rooms. Remove a room or open another project.',
    gemini: 'Plan with Gemini', geminiText: 'Open the planning advisor. You choose whether to send an AI request.',
    open: 'Open project', examples: 'Studio templates',
    optics: 'Mirrors and detectors', opticsText: 'Send a test pulse and follow its path off a mirror.',
    circuit: 'Switches and relay', circuitText: 'Close two virtual switches and watch the status light.',
    append: 'An example adds a room to your project. Use Undo to remove it.',
    mode: 'Workspace mode', studio: 'Studio', expert: 'Expert (CAD)', view: 'Main view', snap: 'Grid snap', off: 'Off',
    startup: 'On startup', workspace: 'Go straight to the last project', showStart: 'Show the home screen',
    egress: 'Show modeled routes in the viewport', save: 'Save settings', reset: 'Load defaults',
    leftPanel: 'Show components and projects', rightPanel: 'Show properties and checks',
    settingsInfo: 'These settings apply to this browser. Project files are stored separately.',
    settingsHint: 'Grid snap rounds positions to the selected interval while dragging. Use the precision fields to enter specific values.',
    unsaved: 'Your browser blocked storage. Settings will apply until you close this page.',
    figure: 'A room where mirrors guide a beam of light towards the door',
    dismiss: 'Dismiss message'
  }
};

export function welcomeLabel(lang: Language, key: WelcomePage | 'close' | 'unsaved' | 'dismiss' | 'sampleName' | 'invalidName' | 'buildFailed' | 'roomLimit') {
  return copy[lang][key];
}

export function renderWelcome(lang: Language, page: WelcomePage, prefs: StudioPreferences, help: string, hasStarterRoom: boolean): string {
  const s = copy[lang];
  const header = `<header class="ux-dialog-header">
    <div class="ux-dialog-tabs" role="group" aria-label="EscapeWorld">
      ${(['start', 'help', 'settings'] as const).map(tab =>
        `<button type="button" data-ux-page="${tab}" aria-pressed="${page === tab}">${s[tab]}</button>`).join('')}
    </div>
    <button type="button" class="ux-close" data-ux-close aria-label="${s.close}">×</button>
  </header>`;
  if (page === 'help') return `${header}<div class="ux-dialog-body">${help}</div>`;
  if (page === 'build') return `${header}<div class="ux-dialog-body ux-build">
    <h1 id="ux-dialog-title" tabindex="-1">${s.build}</h1>
    <form id="ux-build-room">
      <label>${s.name}<input type="text" name="roomName" maxlength="120" placeholder="${s.sampleName}"></label>
      <div class="ux-build-options">
        <label>${s.style}<select name="roomTheme"><option value="lab">${s.lab}</option><option value="observatory">${s.observatory}</option></select></label>
        <label>${s.size}<select name="roomSize"><option value="regular">8 × 6 m</option><option value="large">9 × 7 m</option></select></label>
      </div>
      <label class="ux-build-check"><input type="checkbox" name="workbench">${s.bench}</label>
      <p id="ux-build-error" role="alert" hidden></p>
      <div class="ux-form-actions">
        <button class="btn btn-primary" type="submit">${s.buildPlay}</button>
        <button class="btn" type="button" data-ux-page="start">${s.back}</button>
      </div>
    </form>
  </div>`;
  if (page === 'settings') return `${header}<div class="ux-dialog-body">
    <h1 id="ux-dialog-title">${s.settings}</h1><p>${s.settingsInfo}</p>
    <form id="ux-preferences">
      <div class="ux-preferences-grid">
        <label>${s.language}<select name="lang"><option value="de" ${prefs.lang === 'de' ? 'selected' : ''}>Deutsch</option><option value="en" ${prefs.lang === 'en' ? 'selected' : ''}>English</option></select></label>
        <label>${s.startup}<select name="startup"><option value="start">${s.showStart}</option><option value="workspace" ${prefs.startup === 'workspace' ? 'selected' : ''}>${s.workspace}</option></select></label>
        <label>${s.mode}<select name="mode"><option value="studio">${s.studio}</option><option value="expert" ${prefs.mode === 'expert' ? 'selected' : ''}>${s.expert}</option></select></label>
        <label>${s.view}<select name="view"><option value="3d">3D</option><option value="2d" ${prefs.view === '2d' ? 'selected' : ''}>2D</option></select></label>
        <label>${s.snap}<select name="snap" aria-describedby="ux-grid-hint">${GRID_STEPS.map(step =>
          `<option value="${step}" ${step === prefs.snap ? 'selected' : ''}>${step ? `${step * 1000} mm` : s.off}</option>`).join('')}</select></label>
        <label class="ux-check"><input type="checkbox" name="egress" ${prefs.showEgress ? 'checked' : ''}>${s.egress}</label>
        <label class="ux-check"><input type="checkbox" name="leftPanelOpen" ${prefs.leftPanelOpen ? 'checked' : ''}>${s.leftPanel}</label>
        <label class="ux-check"><input type="checkbox" name="rightPanelOpen" ${prefs.rightPanelOpen ? 'checked' : ''}>${s.rightPanel}</label>
      </div>
      <p id="ux-grid-hint">${s.settingsHint}</p>
      <div class="ux-form-actions"><button class="btn btn-primary" type="submit">${s.save}</button>
        <button class="btn" type="button" data-ux-reset>${s.reset}</button></div>
    </form></div>`;
  return `${header}<div class="ux-dialog-body ux-start">
    <div class="ux-hero">
      <section>
        <div class="ux-brand">EscapeWorld <span>Studio</span></div>
        <h1 id="ux-dialog-title">${s.title}</h1>
        <p>${s.intro}</p>

        <button type="button" class="ux-path ux-path-primary" data-ux-page="build"><strong>${s.build}</strong><small>${s.buildText}</small></button>
        <button type="button" class="ux-path" data-ux-action="try"><strong>${s.tryRoom}</strong><small>${s.tryText}</small></button>
        ${hasStarterRoom ? `<button type="button" class="ux-path" data-ux-action="replay"><strong>${s.replay}</strong></button>` : ''}
        <div class="ux-start-links">
          <button type="button" class="btn" data-ux-action="open">${s.open}</button>
          <div class="ux-languages" role="group" aria-label="${s.language}">
            <button type="button" data-ux-lang="de" lang="de" aria-pressed="${lang === 'de'}">Deutsch</button>
            <button type="button" data-ux-lang="en" lang="en" aria-pressed="${lang === 'en'}">English</button>
          </div>
        </div>
      </section>
      <figure class="ux-blueprint">
        <canvas id="ux-blueprint" width="680" height="500" role="img" aria-label="${s.figure}"></canvas>
      </figure>
    </div>
    <section class="ux-examples" aria-labelledby="ux-advanced-title">
      <h2 id="ux-advanced-title">${s.advanced}</h2>
      <div class="ux-examples-grid">
        <button type="button" class="ux-path" data-ux-action="manual"><strong>${s.manual}</strong><small>${s.manualText}</small></button>
        <button type="button" class="ux-path" data-ux-action="gemini"><strong>${s.gemini}</strong><small>${s.geminiText}</small></button>
      </div>
      <div class="ux-start-links"><button type="button" class="btn" data-ux-templates>${s.examples}</button></div>
    </section>
    <section class="ux-examples" aria-labelledby="ux-example-title">
      <h2 id="ux-example-title" tabindex="-1">${s.examples}</h2><p>${s.append}</p>
      <div class="ux-examples-grid">
        <button type="button" class="ux-path" data-ux-action="observatory"><strong>${lang === 'de' ? 'Die Meridian-Sternwarte' : 'Meridian Observatory'}</strong><small>${lang === 'de' ? 'Betritt den eingerichteten Raum und öffne die Tür mit Licht.' : 'Enter the furnished observatory and unlock the door with light.'}</small></button>
        <button type="button" class="ux-path" data-ux-action="optics"><strong>${s.optics}</strong><small>${s.opticsText}</small></button>
        <button type="button" class="ux-path" data-ux-action="circuit"><strong>${s.circuit}</strong><small>${s.circuitText}</small></button>
      </div>
    </section>
  </div>`;
}

export function preferencesFromForm(form: HTMLFormElement): StudioPreferences {
  const values = new FormData(form);
  return {
    lang: values.get('lang') === 'en' ? 'en' : 'de',
    mode: values.get('mode') === 'expert' ? 'expert' : 'studio',
    view: values.get('view') === '2d' ? '2d' : '3d',
    snap: GRID_STEPS.find(value => String(value) === values.get('snap')) ?? defaultPreferences.snap,
    startup: values.get('startup') === 'workspace' ? 'workspace' : 'start',
    showEgress: values.has('egress'),
    leftPanelOpen: values.has('leftPanelOpen'),
    rightPanelOpen: values.has('rightPanelOpen')
  };
}

export function drawWelcomePlan(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const line = (points: readonly (readonly [number, number])[], color: string, width: number) => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    points.forEach(([x, y], index) => index === 0 ? context.moveTo(x, y) : context.lineTo(x, y));
    context.stroke();
  };
  context.fillStyle = '#101c27';
  context.fillRect(0, 0, 680, 500);
  for (let x = 16; x < 680; x += 24) line([[x, 0], [x, 500]], '#20313f', 1);
  for (let y = 10; y < 500; y += 24) line([[0, y], [680, y]], '#20313f', 1);
  context.fillStyle = '#172735';
  context.fillRect(110, 84, 460, 330);
  line([[125, 414], [570, 414], [570, 84], [450, 84]], '#7ca6bc', 6);
  line([[390, 84], [110, 84], [110, 340]], '#7ca6bc', 6);
  line([[110, 341], [152, 341], [152, 382]], '#507183', 2);
  line([[390, 84], [450, 84]], '#65ddb7', 4);
  context.fillStyle = '#314756';
  context.fillRect(477, 292, 42, 46);
  context.fillRect(209, 132, 59, 49);
  line([[138, 267], [291, 267], [291, 163], [398, 163]], '#96efd5', 3);
  line([[271, 287], [311, 247]], '#cfeaf5', 6);
  line([[271, 183], [311, 143]], '#cfeaf5', 6);
  for (const [x, y] of [[141, 267], [398, 163], [427, 163]]) {
    context.beginPath();
    context.arc(x, y, 9, 0, Math.PI * 2);
    context.strokeStyle = '#96efd5';
    context.lineWidth = 2;
    context.stroke();
  }
  line([[110, 446], [570, 446]], '#7198ad', 1);
  line([[80, 84], [80, 414]], '#7198ad', 1);
  for (const x of [110, 570]) line([[x, 438], [x, 454]], '#7198ad', 2);
  for (const y of [84, 414]) line([[72, y], [88, y]], '#7198ad', 2);
  context.fillStyle = '#b9d3e2';
  context.font = '18px monospace';
  context.fillText('6.4 m', 301, 471);
  context.save();
  context.translate(64, 279);
  context.rotate(-Math.PI / 2);
  context.fillText('4.6 m', 0, 0);
  context.restore();
  context.fillText('N', 606, 80);
  line([[612, 123], [612, 93], [606, 102], [612, 93], [618, 102]], '#b9d3e2', 2);
}
