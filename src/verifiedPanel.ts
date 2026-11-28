import sample from '../examples/verification-lab.json';
import { inspectDeviceModel, requestHybridJson, runHybridDiagnostic, type HybridDiagnostic } from './core/hybridAssistant';
import { buildCorrectionRequest, parseCorrectionResponse, requestPrivateDraft } from './core/planningAi';
import { analyzeRoom, confirmCorrection, createTechnicalReport, reviewCorrection, type CorrectionReview, type PlanningAnalysis } from './core/verifiedPlanning';
import { parseWorldFile } from './core/worldFile';
import type { Language, WorldRoom } from './types';

type Hooks = {
  room: () => WorldRoom;
  analysis: () => PlanningAnalysis;
  margin: () => number;
  addRoom: (room: WorldRoom) => void;
  replaceRoom: (room: WorldRoom) => void;
  refresh: () => void;
};

type Proposal = { room: WorldRoom; analysis: PlanningAnalysis; inferenceMs: number };
type Translation = readonly [string, string];
type Translate = (de: string, en: string) => string;
type Decision = {
  before: ReturnType<typeof createTechnicalReport>['project'];
  after: ReturnType<typeof createTechnicalReport>['project'];
  check: CorrectionReview['delta'];
  clearanceMargin: number;
  evidence: string;
  inference?: Awaited<ReturnType<typeof requestHybridJson>>['evidence'];
};

export function downloadJson(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const findingLabels: Record<string, Translation> = {
  'invalid-room': ['Ungültige Raummaße', 'Invalid room dimensions'],
  'out-of-bounds': ['Modul ragt aus dem Raum', 'Module extends outside the room'],
  'obstacle-out-of-bounds': ['Hindernis ragt aus dem Raum', 'Obstruction extends outside the room'],
  'module-overlap': ['Bauteile überschneiden sich', 'Components overlap'],
  'clearance-overlap': ['Wartungsabstand unterschritten', 'Maintenance clearance not met'],
  'obstacle-overlap': ['Bauteil überschneidet ein Hindernis', 'Component overlaps an obstruction'],
  'door-invalid': ['Türabmessungen ungültig', 'Invalid door dimensions'],
  'door-out-of-bounds': ['Tür ragt über Wand oder Raumhöhe hinaus', 'Door extends beyond the wall or room height'],
  'door-blocked': ['Türzugang blockiert', 'Door access obstructed'],
  'emergency-exit-blocked': ['Zugang zum Notausgang blockiert', 'Emergency exit access obstructed'],
  'sensor-missed': ['Sensor verfehlt', 'Sensor missed'],
  'sensor-config': ['Sensorkonfiguration ungültig', 'Invalid sensor setup'],
  'logic-unmet': ['Schaltbedingung nicht erfüllt', 'Logic condition unmet'],
  'ray-invalid': ['Strahl nicht berechenbar', 'Ray calculation invalid'],
  'exit-blocked': ['Ausgang zugestellt', 'Exit obstructed'],
  'route-unreachable': ['Weg nicht erreichbar', 'Route unreachable'],
  'route-narrow': ['Modell-Engstelle', 'Model bottleneck'],
  'route-long': ['Modell-Weglänge überschritten', 'Model route length exceeded'],
  'exit-invalid': ['Ausgangsöffnung ungültig', 'Invalid exit opening'],
  'exit-sign-unconfirmed': ['Ausgangszeichen unbestätigt', 'Exit sign unconfirmed'],
  'exit-release-unconfirmed': ['Ausgangsfreigabe unbestätigt', 'Exit release unconfirmed']
};

const detailLabels: Record<string, Translation> = {
  'invalid-source': ['Ungültige Lichtquelle', 'Invalid source'],
  'invalid-limit': ['Ungültiges Reflexionslimit', 'Invalid reflection limit'],
  'invalid-mirror': ['Ungültiger Spiegel', 'Invalid mirror'],
  'invalid-input': ['Ungültige Eingabedaten', 'Invalid inputs'],
  'invalid-zone': ['Ungültige Sensorzone', 'Invalid detector zone'],
  'zone-out-of-bounds': ['Sensorzone außerhalb des Raums', 'Detector zone extends outside the room'],
  'overlapping-zones': ['Sensorzonen überschneiden sich', 'Detector zones overlap'],
  sequence: ['Sensorfolge', 'Sensor sequence'],
  single: ['Einzelsignal', 'Single signal'],
  all_in_one: ['UND-Bedingung', 'AND condition'],
  'main-door': ['Haupttür', 'Main door'],
  'emergency-exit': ['Notausgang', 'Emergency exit'],
  'room-center': ['Raummitte', 'Room centre']
};

const errorTranslations = new Map([
  ['Device model unavailable. Cloud routing is disabled.', 'Das Gerätemodell ist nicht verfügbar. Die Cloud-Freigabe ist aus.'],
  ['The Chrome Prompt API is unavailable.', 'Die Chrome Prompt API ist nicht verfügbar.'],
  ['Firebase web configuration is missing.', 'Die Firebase-Webkonfiguration fehlt.'],
  ['Firebase web configuration is incomplete.', 'Die Firebase-Webkonfiguration ist unvollständig.'],
  ['Firebase cloud configuration is incomplete.', 'Die Firebase-Cloudkonfiguration ist unvollständig.'],
  ['App Check did not issue an attestation token.', 'App Check hat kein Attestierungstoken ausgestellt.'],
  ['Enter a brief of 10–2,000 characters.', 'Eine Projektbeschreibung mit 10 bis 2.000 Zeichen eingeben.'],
  ['Project changed while inference ran.', 'Das Projekt wurde während der Auswertung geändert.'],
  ['Project changed; review the correction again.', 'Das Projekt wurde geändert. Korrektur erneut prüfen.'],
  ['Check edited values again.', 'Bearbeitete Werte erneut prüfen.'],
  ['Unknown correction target.', 'Das ausgewählte Bauteil ist nicht mehr vorhanden.'],
  ['Correction did not pass model checks.', 'Die Korrektur hat die Modellprüfung nicht bestanden.'],
  ['This project already contains 20 rooms.', 'Das Projekt enthält bereits 20 Räume.']
]);

const availabilityLabels: Record<string, Translation> = {
  available: ['verfügbar', 'available'],
  downloadable: ['zum Download verfügbar', 'available to download'],
  downloading: ['Download läuft', 'downloading'],
  unavailable: ['nicht verfügbar', 'unavailable'],
  'not-exposed': ['in diesem Browser nicht verfügbar', 'unavailable in this browser'],
  'check-failed': ['Prüfung fehlgeschlagen', 'availability unavailable after a failed check']
};

function findingText(
  finding: PlanningAnalysis['findings'][number], room: WorldRoom, tr: Translate, clearance: string
) {
  const label = findingLabels[finding.code];
  if (!label) return [finding.code, finding.detail].filter(Boolean).join(' · ');
  const objects = [...room.modules, ...room.obstacles];
  const detail = detailLabels[finding.detail];
  const subjects = finding.subjectIds?.map(id => objects.find(item => item.id === id)?.name ?? id);
  const modelSubject = objects.find(item => item.id === finding.detail)?.name;
  const note = subjects?.join(', ') || modelSubject || (detail ? tr(...detail) : finding.detail);
  const hasMachineDetail = !['invalid-room', 'door-invalid', 'door-out-of-bounds'].includes(finding.code);
  return [
    tr(...label), hasMachineDetail ? note : '',
    finding.code === 'clearance-overlap' ? clearance : ''
  ].filter(Boolean).join(' · ');
}

export class VerifiedPanel {
  private brief = '';
  private draft?: Proposal;
  private review?: CorrectionReview;
  private explanation = '';
  private correctionEvidence = '';
  private correctionInference?: Awaited<ReturnType<typeof requestHybridJson>>['evidence'];
  private diagnosticsOpen = false;
  private modelDownload?: number | null;
  private downloadLabel: HTMLLabelElement | null = null;
  private availability?: string;
  private runs: HybridDiagnostic[] = [];
  private decisions = new WeakMap<WorldRoom, Decision[]>();
  private busy = false;
  private status?: Translation;

  render(host: HTMLElement, lang: Language, hooks: Hooks) {
    const tr = (de: string, en: string) => lang === 'de' ? de : en;
    const { format } = new Intl.NumberFormat(lang, { maximumFractionDigits: 3 });
    const sourceText = (source: 'on_device' | 'in_cloud') => source === 'on_device' ? tr('auf dem Gerät', 'on device') : tr('in der Cloud', 'in cloud');
    const clearance = `${format(hooks.margin())} m`;
    const room = hooks.room();
    const analysis = hooks.analysis();
    const targets = [...room.modules.filter(item => item.type === 'mirror'), ...room.obstacles];
    const currentReview = this.review?.sourceSnapshot === JSON.stringify(room) && this.review.clearanceMargin === hooks.margin() ? this.review : undefined;
    const stale = Boolean(this.review && !currentReview);
    const disabled = this.busy ? ' disabled' : '';

    host.innerHTML = `
      <section class="card verified-workflow" aria-labelledby="vp-title">
        <div class="card-title"><span id="vp-title">EscapeWorld · Verified Planning</span></div>
        <div class="vp-section">
          <h3>${tr('Entwurf', 'Draft')}</h3>
          <label for="vp-brief">${tr('Raummaße, Bauteile und gewünschten Lichtweg beschreiben', 'Describe room dimensions, equipment and the intended light path')}</label>
          <textarea id="vp-brief" rows="3" maxlength="2000"></textarea>
          <p class="vp-note">${tr('Der Text bleibt im lokalen Gerätemodell. Für diesen Schritt ist Cloud-Routing gesperrt.', 'The brief stays with the on-device model. Cloud routing is disabled for this step.')}</p>
          <div class="vp-actions">
            <button class="btn btn-primary" id="vp-generate"${disabled}>${tr('Entwurf lokal erstellen', 'Generate on device')}</button>
            <button class="btn" id="vp-reference"${disabled}>${tr('Prüfprojekt öffnen', 'Open reference project')}</button>
          </div>
          ${this.draft ? `<div class="vp-review" id="vp-draft-review"><p id="vp-draft-metrics"></p><ul class="vp-findings" id="vp-draft-findings"></ul>
            <button class="btn btn-success" id="vp-use-draft"${disabled}>${tr('Als editierbaren Raum übernehmen', 'Add as editable room')}</button>
            <button class="btn" id="vp-drop-draft"${disabled}>${tr('Verwerfen', 'Discard')}</button></div>` : ''}
        </div>
        <div class="vp-section">
          <h3>${tr('Technische Prüfkette', 'Verification chain')}</h3>
          <dl class="vp-metrics">
            <div><dt>${tr('Reflexionen', 'Reflections')}</dt><dd id="vp-reflections"></dd></div>
            <div><dt>${tr('Sensorfolge', 'Sensor order')}</dt><dd id="vp-hits"></dd></div>
            <div><dt>${tr('Kaltstart', 'Cold start')}</dt><dd id="vp-logic"></dd></div>
            <div><dt>${tr('Erreichbare Stationen', 'Reachable stations')}</dt><dd id="vp-routes"></dd></div>
          </dl>
          <ul id="vp-findings" class="vp-findings"></ul>
          <p class="vp-note">${tr('Geometrisches Modell. Idealoptik, virtuelle Schaltung und vereinfachte Wegeprüfung.', 'Geometric model. Ideal optics, virtual logic and simplified route analysis.')}</p>
          <button class="btn" id="vp-report">${tr('Prüfbericht exportieren', 'Export technical report')}</button>
        </div>
        ${targets.length ? `<div class="vp-section">
          <h3>${tr('Korrektur prüfen', 'Review correction')}</h3>
          <label for="vp-target">${tr('Spiegel oder Hindernis', 'Mirror or obstruction')}</label>
          <select id="vp-target"${disabled}></select>
          <div class="vp-controls">
            <label>X (m)<input id="vp-x" type="number" step="0.01" min="0" max="20"${disabled}></label>
            <label>Y (m)<input id="vp-y" type="number" step="0.01" min="0" max="20"${disabled}></label>
            <label>${tr('Winkel', 'Angle')} (°)<input id="vp-angle" type="number" step="1" min="-180" max="180"${disabled}></label>
          </div>
          <div class="vp-actions">
            <button class="btn" id="vp-check"${disabled}>${tr('Änderung berechnen', 'Check change')}</button>
            <button class="btn" id="vp-ai-fix"${disabled}>${tr('KI-Korrektur vorschlagen', 'Suggest AI correction')}</button>
          </div>
          <label class="vp-consent"><input id="vp-cloud" type="checkbox"${disabled}> ${tr('Cloud-Fallback für diese Anfrage erlauben', 'Allow cloud fallback for this request')}</label>
          <p class="vp-note">${tr('Erlaubte Daten sind Maße, ausgewählte Koordinaten und Modellbefunde. Namen, IDs und Freitext bleiben privat.', 'The request includes dimensions, selected coordinates and model findings. Names, IDs and free text stay private.')}</p>
          ${stale ? `<p class="vp-note">${tr('Der Raum hat sich geändert. Korrektur erneut prüfen.', 'The room changed. Review the correction again.')}</p>` : ''}
          ${currentReview ? `<div class="vp-review"><p id="vp-correction-summary"></p><p id="vp-explanation"></p>
            <button class="btn btn-success" id="vp-confirm"${currentReview.eligible ? disabled : ' disabled'}>${tr('Geprüfte Änderung übernehmen', 'Apply verified change')}</button></div>` : ''}
        </div>` : ''}
        <details class="vp-section" id="vp-diagnostics"${this.diagnosticsOpen ? ' open' : ''}>
          <summary>${tr('Hybrid-Laufzeitdiagnose', 'Hybrid runtime diagnostics')}</summary>
          <p class="vp-note">${tr('Testet Firebase mit synthetischen Daten. Ein Token bestätigt keine serverseitige Erzwingung.', 'Tests Firebase with synthetic data. A token does not establish server-side enforcement.')}</p>
          <div class="vp-actions">
            <button class="btn" id="vp-capability"${disabled}>${tr('Gerätemodell prüfen', 'Check device model')}</button>
            <button class="btn" id="vp-diagnose-local"${disabled}>${tr('Firebase lokal testen', 'Test Firebase locally')}</button>
            <button class="btn" id="vp-diagnose-cloud"${disabled}>${tr('Firebase mit Cloud-Freigabe testen', 'Test Firebase with cloud consent')}</button>
            ${this.runs.length ? `<button class="btn" id="vp-diagnose-export">${tr('Diagnose-JSON exportieren', 'Export diagnostic JSON')}</button>` : ''}
          </div>
          <label id="vp-model-download" hidden>${tr('Gerätemodell wird vorbereitet', 'Preparing device model')}
            <progress max="1"></progress> <span></span></label>
          <p class="vp-note" id="vp-diagnose-result" aria-live="polite"></p>
        </details>
        <p id="vp-status" role="status" aria-live="polite"></p>
      </section>`;

    const select = <T extends HTMLElement>(id: string) => host.querySelector<T>('#' + id);
    const set = (id: string, text: string) => { const node = select(id); if (node) node.textContent = text; };
    const button = (id: string, handler: () => void) => select<HTMLButtonElement>(id)?.addEventListener('click', handler);
    const run = async (
      job: () => void | Promise<void>,
      fallback: Translation = ['Der Vorgang ist fehlgeschlagen.', 'The action failed.']
    ) => {
      if (this.busy) return;
      this.status = undefined;
      this.busy = true;
      try {
        const task = job();
        hooks.refresh();
        await task;
      } catch (error) {
        const detail = error instanceof Error ? error.message : '';
        const german = errorTranslations.get(detail);
        this.status = german ? [german, detail] : fallback;
      } finally {
        this.busy = false;
        hooks.refresh();
      }
    };
    const status = this.status ? tr(...this.status) : '';
    set('vp-status', this.busy ? tr('Prüfung läuft …', 'Working…') : status);
    const brief = select<HTMLTextAreaElement>('vp-brief')!;
    brief.value = this.brief;
    brief.disabled = this.busy;
    brief.addEventListener('input', () => { this.brief = brief.value; });
    button('vp-generate', () => void run(async () => {
      const result = await requestPrivateDraft(this.brief, 'ai-' + crypto.randomUUID(), lang);
      this.draft = { room: result.room, analysis: analyzeRoom(result.room, hooks.margin()), inferenceMs: result.inferenceMs };
      this.brief = '';
    }, ['Der lokale Entwurf konnte nicht erstellt werden.', 'The on-device draft could not be generated.']));
    button('vp-reference', () => void run(() => {
      const reference = parseWorldFile(JSON.stringify(sample))[0];
      reference.id += '-' + crypto.randomUUID();
      hooks.addRoom(reference);
    }));
    if (this.draft) {
      const { room: draft, analysis: checks, inferenceMs } = this.draft;
      const count = draft.modules.length + draft.obstacles.length;
      const findingsCount = checks.findings.length;
      set('vp-draft-metrics', [
        `${format(draft.w)} × ${format(draft.d)} × ${format(draft.h)} m`,
        `${count} ${count === 1 ? tr('Bauteil', 'part') : tr('Bauteile', 'parts')}`,
        `${findingsCount} ${findingsCount === 1 ? tr('Befund', 'finding') : tr('Befunde', 'findings')}`,
        `Chrome Prompt API · ${sourceText('on_device')} · ${format(inferenceMs)} ms`
      ].join(' · '));
      const list = select('vp-draft-findings');
      for (const finding of checks.findings) {
        const row = document.createElement('li');
        row.textContent = findingText(finding, draft, tr, clearance);
        list?.append(row);
      }
      button('vp-use-draft', () => void run(() => {
        hooks.addRoom(draft);
        this.draft = undefined;
      }));
      button('vp-drop-draft', () => { this.draft = undefined; hooks.refresh(); });
    }

    set('vp-reflections', String(analysis.trace.hits.length));
    set('vp-hits', analysis.logic.hitIds.join(' → ') || tr('Keine', 'None'));
    set('vp-logic', analysis.logic.ready ? tr('Aktiv', 'Active') : tr('Inaktiv', 'Inactive'));
    set('vp-routes', `${analysis.egress.routes.filter(route => route.reachable).length}/${analysis.egress.routes.length}`);
    const findings = select<HTMLUListElement>('vp-findings')!;
    const writeFindings = analysis.findings.length ? analysis.findings : [{ code: 'clear', detail: '' }];
    for (const finding of writeFindings) {
      const li = document.createElement('li');
      li.dataset.finding = finding.code;
      li.textContent = finding.code === 'clear' ? tr('Keine Befunde im Modell', 'No model findings')
        : findingText(finding, room, tr, clearance);
      findings.append(li);
    }
    button('vp-report', () => void run(() => downloadJson({
      ...createTechnicalReport(room, hooks.margin()), confirmedChanges: this.decisions.get(room) ?? []
    }, 'escape-world-technical-report.json')));

    const target = select<HTMLSelectElement>('vp-target');
    if (target) {
      for (const item of targets) target.add(new Option(item.name, item.id));
      target.value = currentReview?.correction.id ?? targets[0].id;
      const x = select<HTMLInputElement>('vp-x')!;
      const y = select<HTMLInputElement>('vp-y')!;
      const angle = select<HTMLInputElement>('vp-angle')!;
      const fill = () => {
        const item = targets.find(candidate => candidate.id === target.value)!;
        const change = currentReview?.correction.id === item.id ? currentReview.correction : item;
        x.value = String(change.x);
        y.value = String(change.y);
        angle.value = String(change.angle ?? 0);
      };
      const invalidateReview = () => {
        const confirm = select<HTMLButtonElement>('vp-confirm');
        if (!confirm) return;
        this.review = undefined;
        confirm.disabled = true;
        set('vp-status', tr('Bearbeitete Werte erneut prüfen.', 'Check edited values again.'));
      };
      target.addEventListener('change', () => { fill(); invalidateReview(); });
      for (const field of [x, y, angle]) field.addEventListener('input', invalidateReview);
      fill();
      button('vp-check', () => void run(() => {
        this.review = undefined;
        this.review = reviewCorrection(room, { id: target.value, x: x.valueAsNumber, y: y.valueAsNumber, angle: angle.valueAsNumber }, hooks.margin());
        this.explanation = '';
        this.correctionEvidence = 'Manual geometry proposal';
        this.correctionInference = undefined;
      }, ['X, Y und Winkel prüfen.', 'Check X, Y and angle.']));
      button('vp-ai-fix', () => void run(async () => {
        this.review = undefined;
        const selected = targets.find(item => item.id === target.value)!;
        const snapshot = JSON.stringify(room);
        const { ax, ay, bx, by, cx, cy, r: radius, count } = room.zones;
        const points = [{ x: ax, y: ay }, { x: bx, y: by }, ...(count === '3' ? [{ x: cx, y: cy }] : [])];
        const prompt = buildCorrectionRequest({
          roomWidthM: room.w, roomDepthM: room.d, source: room.ray,
          sensors: points.map((sensor, index) => ({
            ...sensor, radius, hit: analysis.logic.hitIds.includes(['A', 'B', 'C'][index])
          })),
          reflections: analysis.trace.hits.length, ready: analysis.logic.ready,
          requiredOrder: room.rule.mode === 'sequence' ? room.rule.order : undefined,
          exitsClear: analysis.egress.allExitsClear,
          reachableStations: analysis.egress.routes.filter(route => route.reachable).length,
          minimumClearanceM: analysis.egress.minMeasuredCorridorM,
          selected: { x: selected.x, y: selected.y, angle: selected.angle ?? 0,
            kind: selected.type === 'mirror' ? 'mirror' : 'obstacle' }
        }, lang);
        const { text, evidence } = await requestHybridJson(prompt, select<HTMLInputElement>('vp-cloud')!.checked);
        if (hooks.room() !== room || JSON.stringify(room) !== snapshot) throw new Error('Project changed while inference ran.');
        const { correction, explanation } = parseCorrectionResponse(text, selected.id);
        this.review = reviewCorrection(room, correction, hooks.margin());
        this.explanation = explanation;
        this.correctionInference = evidence;
        this.correctionEvidence = `Firebase AI Logic · ${evidence.source} · ${evidence.inferenceMs} ms`;
      }, ['Die KI-Korrektur konnte nicht berechnet werden.', 'The AI correction could not be calculated.']));
      if (currentReview) {
        const { eligible, delta, after, targetGeometryValid } = currentReview;
        set('vp-correction-summary', `${eligible ? tr('Modellprüfung bestanden', 'Model checks passed') : tr('Nicht zur Übernahme freigegeben', 'Not eligible to apply')} · ${delta.resolved.length} ${tr('gelöst', 'resolved')} · ${delta.added.length} ${tr('neu', 'new')} · ${tr('Sensorfolge', 'sensor order')}: ${after.logic.hitIds.join(' → ') || '—'} · X ${format(currentReview.correction.x)} m, Y ${format(currentReview.correction.y)} m, ${format(currentReview.correction.angle)}°`);
        set('vp-explanation', [
          !targetGeometryValid ? tr('Geometrie des bearbeiteten Objekts bleibt fehlerhaft.', 'Moved object still has geometry errors.') : '',
          this.correctionInference
            ? `Firebase AI Logic · ${sourceText(this.correctionInference.source)} · ${format(this.correctionInference.inferenceMs)} ms`
            : tr('Manuelle Geometrieänderung', 'Manual geometry proposal'),
          this.explanation
        ].filter(Boolean).join(' · '));
        for (const finding of [...delta.resolved, ...delta.added]) {
          const row = document.createElement('small');
          row.textContent = (delta.added.includes(finding) ? '+ ' : '− ') + findingText(finding, room, tr, clearance);
          select('vp-correction-summary')?.append(document.createElement('br'), row);
        }
        button('vp-confirm', () => void run(() => {
          if (this.review !== currentReview) throw new Error('Check edited values again.');
          const candidate = confirmCorrection(hooks.room(), currentReview, hooks.margin());
          const history = this.decisions.get(room) ?? [];
          this.decisions.set(candidate, [...history, {
            before: createTechnicalReport(room, hooks.margin()).project,
            after: createTechnicalReport(candidate, hooks.margin()).project,
            check: currentReview.delta, clearanceMargin: currentReview.clearanceMargin,
            evidence: this.correctionEvidence, inference: this.correctionInference
          }].slice(-3));
          this.review = undefined;
          hooks.replaceRoom(candidate);
          this.status = ['Geprüfte Änderung übernommen.', 'Verified change applied.'];
        }));
      }
    }

    select<HTMLDetailsElement>('vp-diagnostics')?.addEventListener('toggle', event => {
      const details = event.currentTarget as HTMLDetailsElement;
      if (details.isConnected) this.diagnosticsOpen = details.open;
    });
    button('vp-capability', () => void run(async () => { this.availability = await inspectDeviceModel(); }));
    this.downloadLabel = select<HTMLLabelElement>('vp-model-download');
    const updateModelDownload = () => {
      const label = this.downloadLabel;
      if (!label) return;
      label.hidden = this.modelDownload === undefined;
      if (this.modelDownload !== undefined) {
        const progress = label.querySelector('progress')!;
        const number = label.querySelector('span')!;
        if (this.modelDownload === null) {
          progress.removeAttribute('value');
          number.textContent = '';
        } else {
          progress.value = this.modelDownload;
          const percent = Math.floor(this.modelDownload * 100);
          number.textContent = percent === 0 && this.modelDownload > 0 ? '<1%' : percent + '%';
        }
      }
    };
    updateModelDownload();
    const diagnose = (allowCloud: boolean) => void run(async () => {
      try {
        const result = await runHybridDiagnostic(allowCloud, fraction => {
          this.modelDownload = fraction;
          updateModelDownload();
        });
        this.runs = [...this.runs, result].slice(-8);
      } finally {
        this.modelDownload = undefined;
      }
    });
    button('vp-diagnose-local', () => diagnose(false));
    button('vp-diagnose-cloud', () => diagnose(true));
    button('vp-diagnose-export', () => downloadJson({ runs: this.runs }, 'escape-world-hybrid-diagnostics.json'));
    const last = this.runs.at(-1);
    const reason = last && 'reason' in last ? last.reason : undefined;
    const info = last && 'source' in last
      ? [
        sourceText(last.source), `${format(last.inferenceMs)} ms`,
        last.appCheckTokenObtained ? tr('App-Check-Token erhalten', 'App Check token obtained')
          : tr('Kein App-Check-Token', 'No App Check token')
      ].join(' · ')
      : last ? [
        last.requestedMode === 'only-on-device'
          ? tr('Nur auf dem Gerät', 'On device only') : tr('Gerät mit Cloud-Fallback', 'On device with cloud fallback'),
        tr('Fehlgeschlagen', 'Failed'),
        reason ? tr(errorTranslations.get(reason) ?? reason, reason)
          : last.code === 'diagnostic-failed' ? tr('Keine weiteren Details verfügbar', 'No further details available') : last.code
      ].join(' · ') : '';
    const availability = this.availability && availabilityLabels[this.availability];
    set('vp-diagnose-result', [this.availability ? `Chrome Prompt API · ${availability ? tr(...availability) : this.availability}` : '', info].filter(Boolean).join(' · '));
  }
}
