import type { Language } from './types';

export function renderStudioHelp(lang: Language): string {
  const t = (de: string, en: string) => lang === 'de' ? de : en;
  const report = t('Prüfbericht &amp; KI', 'Report &amp; AI');
  const library = t('Bibliothek', 'Library');
  const egress = t('Fluchtwege', 'Fire Egress');
  const rooms = t('Räume &amp; Tresor', 'Rooms &amp; Vault');
  const expert = t('Experten-Modus (CAD)', 'Expert Mode (CAD)');
  const ctrl = t('Strg', 'Ctrl');
  const sections = [
    ['walkthrough', t('Erste Schritte', 'Quick start')],
    ['designer', t('Raumplanung', 'Experience Designer')],
    ['tools', t('Werkzeuge', 'Tools')],
    ['diagnostics', t('Optik-Fehlersuche', 'Optical troubleshooting')],
    ['files', t('Speichern &amp; Exportieren', 'Save &amp; export')],
    ['privacy', t('KI &amp; Datenschutz', 'AI &amp; privacy')]
  ];
  const nav = sections.map(([id, label]) => `<a href="#studio-help-${id}">${label}</a>`).join('');
  const details = (title: string, content: string) => `<details><summary>${title}</summary>${content}</details>`;

  return `
    <div class="studio-help">
      <h1 id="ux-dialog-title">${t('Hilfezentrum', 'Help center')}</h1>
      <nav class="studio-help-nav" aria-label="${t('Hilfeabschnitte', 'Help sections')}">${nav}</nav>
      <section id="studio-help-walkthrough" tabindex="-1">
        <h3>${sections[0][1]}</h3>
        <p>${t('Verfolge am Prüfprojekt, wie eine Spiegelposition den Strahl, die Sensoren und das virtuelle Rätselsignal verändert.',
          'Use the reference project to see how a mirror position affects the ray, the detectors and the virtual puzzle signal.')}</p>
        <ol class="studio-help-steps">
          <li><strong>${t('Prüfprojekt öffnen', 'Open the reference project')}</strong>
            <p>${t(`Wähle in <b>${report}</b> die Option <b>Prüfprojekt öffnen</b>. Die Prüfkette zeigt eine Reflexion, A → B und ein aktives Kaltstartsignal.`,
              `In <b>${report}</b>, select <b>Open reference project</b>. The verification chain shows one reflection, A → B and an active cold-start signal.`)}</p>
            <figure class="studio-help-optics">
              <div class="studio-help-plan" aria-hidden="true">
                <span class="studio-help-ray studio-help-ray-in"></span>
                <span class="studio-help-ray studio-help-ray-out"></span>
                <span class="studio-help-source"></span>
                <span class="studio-help-mirror"></span>
                <span class="studio-help-sensor studio-help-sensor-a">A</span>
                <span class="studio-help-sensor studio-help-sensor-b">B</span>
              </div>
              <figcaption>
                <strong>${t('Draufsicht · 8 × 6 m', 'Top view · 8 × 6 m')}</strong>
                <span>${t('Der Strahl startet bei (1 | 1,5) m und trifft den 45°-Spiegel bei (3 | 1,5) m. Nach der Reflexion verläuft er durch A und B.',
                  'The ray starts at (1, 1.5) m and meets the 45° mirror at (3, 1.5) m. After reflecting, it passes through A and B.')}</span>
              </figcaption>
            </figure>
          </li>
          <li><strong>${t('Spiegel verschieben', 'Move the mirror')}</strong>
            <p>${t(`Öffne <b>Studio</b> im <b>${expert}</b>. Wähle den Planspiegel und ändere im Objektinspektor <b>Y</b> von 1,5 auf 2,2 m. Kehre zur Prüfkette zurück.`,
              `Open <b>Studio</b> in <b>${expert}</b>. Select the plane mirror and change <b>Y</b> from 1.5 to 2.2 m in the object inspector. Return to the verification chain.`)}</p>
            <dl class="studio-help-result">
              <div><dt>${t('Reflexionen', 'Reflections')}</dt><dd>1 → 0</dd></div>
              <div><dt>${t('Sensorfolge', 'Sensor order')}</dt><dd>${t('A → B wird zu „Keine“', 'A → B changes to none')}</dd></div>
              <div><dt>${t('Kaltstartsignal', 'Cold-start signal')}</dt><dd>${t('Aktiv → Inaktiv', 'Active → Inactive')}</dd></div>
            </dl>
          </li>
          <li><strong>${t('Korrektur prüfen und übernehmen', 'Review and apply a correction')}</strong>
            <p>${t(`Wähle unter <b>Korrektur prüfen</b> den Spiegel, setze Y auf 1,5 m und klicke <b>Änderung berechnen</b>. Kontrolliere die behobenen Befunde. Mit <b>Geprüfte Änderung übernehmen</b> wird der Spiegel versetzt. Exportiere anschließend den Prüfbericht.`,
              `In <b>Review correction</b>, select the mirror, set Y to 1.5 m and click <b>Check change</b>. Review the resolved findings. Choose <b>Apply verified change</b> to move the mirror, then export the technical report.`)}</p>
          </li>
        </ol>
      </section>

      <section id="studio-help-designer" tabindex="-1">
        <h3>${sections[1][1]}</h3>
        <ol class="studio-help-steps">
          <li>${t('Gib Maße, Thema, Leistungsgrenze und Funktionsmodule unter <b>Anforderungen</b> ein. Für ein Beispiel klicke <b>Optik-Beispiel laden</b>.',
            'Enter dimensions, theme, power limit and functional modules under <b>Requirements</b>. To start with an example, click <b>Load optical reference</b>.')}</li>
          <li>${t('Wähle <b>Anforderungen bestätigen und Entwurf prüfen</b>. Lies die Befunde und prüfe Platzierung und Modulliste in <b>2D-Grundriss</b> oder <b>3D-Vorschau</b>.',
            'Choose <b>Confirm requirements and check plan</b>. Read the findings and review placement and the module schedule in <b>2D plan</b> or <b>3D preview</b>.')}</li>
          <li>${t('Übernimm die geprüfte Vorschau mit <b>Editierbaren Raum zum Projekt hinzufügen</b>. Bearbeite den neuen Raum im Studio.',
            'Use <b>Add editable room to project</b> to add the checked layout, then edit the new room in Studio.')}</li>
        </ol>
        <p>${t('Mit einer Projektbeschreibung kann <b>Gemini fragen</b> Anforderungen vorschlagen. Die manuelle Eingabe ist auch ohne KI verfügbar.',
          'With a project brief, <b>Ask Gemini</b> can suggest requirements. Manual entry remains available without AI.')}</p>
      </section>

      <section id="studio-help-tools" tabindex="-1">
        <h3>${sections[2][1]}</h3>
        ${details(t('Ansichten, CAD und Bibliothek', 'Views, CAD and library'), `
          <ul>
            <li>${t('Ziehe auf einer freien Stelle in der 3D-Ansicht, um die Kamera zu drehen. Mit ⇄ tauschst du Hauptansicht und Minimap. Augenhöhe und Draufsicht findest du in den Ansichtsoptionen.',
              'Drag empty space in the 3D view to orbit the camera. Use ⇄ to swap the main view and minimap. Use the view controls for eye level and top view.')}</li>
            <li>${t(`Öffne <b>${expert}</b> für Raummaße, Raster und Objektinspektor. Wähle ein Objekt im Plan. Ziehe es zum Verschieben oder nutze die Eingabefelder für exakte Werte. Ziehe die Eckgriffe, um es zu skalieren.`,
              `Open <b>${expert}</b> for room dimensions, grid snap and the object inspector. Select an object in the plan. Drag it to move it or enter exact values in the fields. Drag the corner handles to resize.`)}</li>
            <li>${t(`Drehe ein ausgewähltes Objekt mit <kbd>R</kbd> um 5° oder mit <kbd>Umschalt</kbd> + <kbd>R</kbd> zurück. <kbd>Entf</kbd> löscht das Objekt. Füge über <b>${library}</b> weitere Bauteile hinzu.`,
              `Rotate the selected object by 5° with <kbd>R</kbd>, or in reverse with <kbd>Shift</kbd> + <kbd>R</kbd>. <kbd>Delete</kbd> removes it. Use <b>${library}</b> to place more components.`)}</li>
            <li>${t('Thema, Nebel und Abdunkelung beeinflussen die Vorschau. Sichte die technischen Befunde im Prüfbericht.',
              'Theme, fog and ambient darkness change the preview. Use the report to review technical findings.')}</li>
          </ul>`)}
        ${details(t('Optik und Detektorzonen', 'Optics and detector zones'), `
          <ul>
            <li>${t('Stelle im Optikbereich Start X/Y, Richtung, Höhe Z und maximale Reflexionen ein. Der 3D-Höhenfilter berücksichtigt die Höhe von Spiegeln und Hindernissen. Aktiviere die Hindernisprüfung, wenn Hindernisse den Modellstrahl stoppen sollen.',
              'In the optics section, set the origin X/Y, direction, elevation Z and reflection limit. The 3D elevation filter accounts for the height of mirrors and obstacles. Enable obstacle blocking for obstacles to stop the model ray.')}</li>
            <li>${t('Wähle zwei oder drei Detektorzonen und stelle den Trefferradius ein. Ziehe A, B oder C in der Draufsicht. Halte die Kreise innerhalb des Raums und voneinander getrennt.',
              'Select two or three detector zones and set the hit radius. Drag A, B or C in the top view. Keep the circles inside the room and clear of one another.')}</li>
          </ul>`)}
        ${details(t('Rätselregel und Schaltungseditor', 'Puzzle rules and circuit editor'), `
          <ul>
            <li>${t('Wähle in der Rätsellogik Sequenz, simultanes UND oder aufeinanderfolgende Treffer. Wähle bei Sequenz die Soll-Reihenfolge und teste sie mit <b>Testimpuls</b>. <b>Signal zurücksetzen</b> setzt den Testzustand zurück.',
              'Choose sequence, simultaneous AND or consecutive hits in the puzzle rules. Set the required sequence if applicable and use <b>Test Pulse</b> to try it. <b>Reset Signal</b> clears the test state.')}</li>
            <li>${t('Öffne <b>Schaltung</b> und lade bei leerer Schaltung das Beispiel. Wähle den Schalter und schließe ihn. Sensor A und der Schalter speisen ein virtuelles UND-Relais. Bauteile und Leitungen lassen sich im Editor ändern.',
              'Open <b>Circuit</b> and load the example if the circuit is empty. Select and close the switch. Detector A and the switch feed a virtual AND relay. Edit components and wiring in the circuit editor.')}</li>
            <li>${t('Der Schaltungseditor simuliert Rätselsignale. Reale Hardware und Fluchtwege bleiben unabhängig.',
              'The circuit editor simulates puzzle signals. Physical hardware and egress operate independently.')}</li>
          </ul>
          <figure class="studio-help-circuit">
            <div class="studio-help-circuit-flow" aria-hidden="true">
              <span>${t('Sensor A', 'Detector A')} + ${t('Schalter', 'Switch')}</span>
              <span>→</span><span>${t('UND', 'AND')}</span>
              <span>→</span><span>${t('Rätselsignal', 'Puzzle signal')}</span>
            </div>
            <figcaption>${t('Beispielschaltung. Das Rätselsignal wird nur aktiv, wenn Sensor A getroffen wird und der Schalter geschlossen ist.',
              'Example circuit. The puzzle signal is active only when the ray reaches detector A and the switch is closed.')}</figcaption>
          </figure>`)}
        ${details(t('Türen, Freihaltezonen und Fluchtwege', 'Doors, clearance and egress'), `
          <ul>
            <li>${t(`Stelle im CAD die Wand, Wandposition, Breite und Freihaltetiefe von Haupttür und Notausgang ein. Der Wartungsabstand ist der Puffer für die Objektprüfung. In <b>${egress}</b> siehst du blockierte Zugänge und berechnete Stationswege.`,
              `In CAD, set the wall, offset, width and clearance depth of the main door and emergency exit. Maintenance clearance is the buffer used in placement checks. In <b>${egress}</b>, review blocked approaches and calculated station routes.`)}</li>
            <li>${t('Für einen separaten Test verschiebe im Prüfprojekt den Schrank auf (6,5 | 0,5) m. Der nördliche Notausgang wird blockiert, während das optische Signal aktiv bleibt.',
              'For a separate test, move the cabinet in the reference project to (6.5, 0.5) m. The north emergency exit is blocked while the optical signal stays active.')}</li>
            <li>${t('Die Wegeprüfung arbeitet mit einem vereinfachten geometrischen Raster. Für den realen Betrieb brauchst du eine gesonderte Prüfung vor Ort.',
              'Route analysis runs on a simplified geometric grid. Real operation requires separate on-site review.')}</li>
          </ul>`)}
      </section>

      <section id="studio-help-diagnostics" tabindex="-1">
        <h3>${sections[3][1]}</h3>
        <p>${t('Ändere jeweils nur eine Einstellung und prüfe danach erneut. Nutze die Draufsicht und den Prüfbericht gemeinsam.',
          'Change one setting at a time and check again. Use the top view together with the verification report.')}</p>
        ${details(t('Keine Reflexion', 'No reflection'), `
          <ol><li>${t('Prüfe Startpunkt und Richtung des Strahls sowie den Reflexionsgrenzwert.',
          'Check ray origin, direction and reflection limit.')}</li>
          <li>${t('Kontrolliere, ob der Strahl die endliche Spiegelfläche erreicht und bei aktivem Höhenfilter auf deren Höhe liegt.',
          'Check whether the ray reaches the finite mirror surface and, with elevation filtering enabled, intersects its height.')}</li>
          <li>${t('Prüfe, ob eine Raumgrenze oder ein aktiviertes Hindernis den Strahl vorher stoppt.',
          'Check whether a room boundary or enabled obstacle stops the ray first.')}</li></ol>`)}
        ${details(t('Reflexion vorhanden, Sensorfolge falsch', 'Reflection present, detector order incorrect'), `
          <ol><li>${t('Vergleiche die berechnete Strahllinie mit den aktiven Detektorzonen A, B und C.',
          'Compare the computed ray path with active detector zones A, B and C.')}</li>
          <li>${t('Prüfe Spiegelwinkel, Detektorpositionen und Trefferradius. Ändere jeweils nur einen Wert.',
          'Check mirror angle, detector positions and hit radius. Change one value at a time.')}</li>
          <li>${t('Vergleiche die tatsächliche Trefferfolge mit der gewählten Funktionsregel.',
          'Compare the actual hit order with the selected logic rule.')}</li></ol>`)}
        ${details(t('Sensorfolge stimmt, Signal bleibt inaktiv', 'Detector order correct, signal inactive'), `
          <p>${t('Prüfe den gewählten Regeltyp, die erforderliche Trefferzahl und den aktuellen Testzustand. Setze das Signal zurück und starte einen neuen Testimpuls.',
          'Check the selected rule type, required hit count and current test state. Reset the signal and trigger a new test pulse.')}</p>`)}
        <p><strong>${t('Modellgrenze:', 'Model limitation:')}</strong> ${t('Die Strahlenlinie ist eine idealisierte geometrische Simulation. Sie bewertet weder Lichtstärke noch Sichtbarkeit, Laser-Augensicherheit oder reale Schalt- und Fluchtwegfreigaben.',
          'The ray path is an idealized geometric simulation. It does not assess light intensity, visibility, laser eye safety, or real switching and egress approvals.')}</p>
      </section>

      <section id="studio-help-files" tabindex="-1">
        <h3>${sections[4][1]}</h3>
        <ul>
          <li>${t(`Der aktive Entwurf wird im Browser gesichert. In <b>${rooms}</b> kannst du benannte lokale Kopien speichern oder öffnen und ein leeres Projekt anlegen.`,
            `The active draft is saved in the browser. In <b>${rooms}</b>, save or open named local copies or create a blank project.`)}</li>
          <li>${t(`Nutze Rückgängig und Wiederholen in der Werkzeugleiste oder <kbd>${ctrl}</kbd> + <kbd>Z</kbd> und <kbd>${ctrl}</kbd> + <kbd>Umschalt</kbd> + <kbd>Z</kbd>. Auf dem Mac verwendest du <kbd>⌘</kbd>.`,
            `Use Undo and Redo on the toolbar or <kbd>${ctrl}</kbd> + <kbd>Z</kbd> and <kbd>${ctrl}</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>. On Mac, use <kbd>⌘</kbd>.`)}</li>
          <li>${t(`Exportiere Projekt-JSON für ein übertragbares Backup und importiere es über die Werkzeugleiste. In <b>${report}</b> gibt es außerdem den technischen Prüfbericht und die Stückliste als CSV.`,
            `Export project JSON for a portable backup and import it from the toolbar. In <b>${report}</b>, you can also export the technical report and the bill of materials as CSV.`)}</li>
          <li>${t('In <b>Einstellungen</b> legst du die Sprache, den Startbildschirm, den Arbeitsmodus, die 2D-/3D-Hauptansicht, den Rasterfang und die Fluchtweg-Einblendung fest. Die Auswahl bleibt im selben Browser erhalten.',
            'Use <b>Settings</b> to select the language, startup screen, workspace mode, main 2D or 3D view, grid snap and egress overlay. The browser keeps your choices.')}</li>
        </ul>
      </section>

      <section id="studio-help-privacy" tabindex="-1">
        <h3>${sections[5][1]}</h3>
        <ul>
          <li>${t(`<b>Entwurf lokal erstellen</b> in <b>${report}</b> nutzt das Chrome-Gerätemodell für deinen Text. Falls es fehlt, nutze das Prüfprojekt oder die manuelle Eingabe.`,
            `<b>Generate on device</b> in <b>${report}</b> uses Chrome’s on-device model for your text. If it is unavailable, use the reference project or the manual editor.`)}</li>
          <li>${t('Die KI-Korrektur sendet mit deiner Freigabe ausgewählte Maße, Koordinaten und Modellbefunde an den Cloud-Fallback. Namen, Projekt-IDs und Briefingtext bleiben privat.',
            'With your permission, the AI correction can send selected dimensions, coordinates and model findings to the cloud fallback. Names, project IDs and brief text stay private.')}</li>
          <li>${t('Für <b>Gemini fragen</b> in der Raumplanung gilt die eigene Freigabe <b>Cloud-Fallback für diese Beschreibung erlauben</b>. Damit kann der vollständige Text an Firebase und Gemini gesendet werden. Verwende dafür nur Inhalte, die du teilen darfst.',
            '<b>Ask Gemini</b> in Experience Designer has its own <b>Allow cloud fallback for this brief</b> option. This can send the full brief to Firebase and Gemini. Use only content you can share.')}</li>
        </ul>
      </section>
    </div>`;
}
