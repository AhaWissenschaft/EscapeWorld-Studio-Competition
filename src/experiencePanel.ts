import { authorizeBriefCloudFallback, requestBriefingAdvice } from './core/briefingAdvisor';
import { inspectBriefingRuntime, type BriefingRuntime } from './core/hybridAssistant';
import { EXPERIENCE_MODULES, solveExperience, type ExperienceRequirements } from './core/experienceModules';
import { drawExperiencePreview } from './experiencePreview';
import type { Language, WorldRoom } from './types';

export const referenceModuleIds = ['optical-source', 'planar-mirror', 'optical-receiver', 'control-relay', 'status-indicator', 'puzzle-lock'];

const themes = {
  lab: ['Labor', 'Laboratory'],
  temple: ['Tempel', 'Temple'],
  cyber: ['Cyber', 'Cyber'],
  bio: ['Biologie', 'Biology'],
  observatory: ['Observatorium', 'Observatory']
} as const;

const referenceTitle = ['Optik-Werkstatt', 'Optical workshop'] as const;

const errorTranslations = new Map([
  ['Enter a briefing of 10–2,000 characters.', 'Eine Projektbeschreibung mit 10 bis 2.000 Zeichen eingeben.'],
  ['Device model unavailable. Cloud routing is disabled.', 'Auf diesem Gerät ist gerade kein KI-Modell verfügbar.'],
  ['Firebase web configuration is missing.', 'Die Firebase-Webkonfiguration fehlt.'],
  ['Firebase web configuration is incomplete.', 'Die Firebase-Webkonfiguration ist unvollständig.'],
  ['Firebase cloud configuration is incomplete.', 'Die Firebase-Cloudkonfiguration ist unvollständig.'],
  ['App Check did not issue an attestation token.', 'App Check hat kein Attestierungstoken ausgestellt.'],
  ['Authorize cloud fallback for this exact briefing before sending.', 'Den Cloud-Fallback für diese Projektbeschreibung vor dem Senden freigeben.'],
  ['The AI response does not match the briefing contract.', 'Die KI-Antwort entspricht nicht dem erwarteten Format.'],
  ['Firebase briefing inference failed. You can enter the requirements manually.', 'Firebase konnte die Beschreibung nicht auswerten. Die Anforderungen lassen sich manuell eingeben.'],
  ['Projects can contain up to 20 rooms.', 'Ein Projekt kann bis zu 20 Räume enthalten.']
]);

export class ExperiencePanel {
  private requirements: ExperienceRequirements = {
    title: referenceTitle[1], theme: 'lab', w: 8, d: 6, h: 3,
    moduleIds: referenceModuleIds, maxPowerW: 60
  };
  private brief = '';
  private moduleSearch = '';
  private guidance = '';
  private status?: readonly [string, string];
  private language: Language = 'en';
  private useReferenceTitle = true;
  private busy = false;
  private runtime?: BriefingRuntime;
  private checking?: Promise<BriefingRuntime>;
  private progress?: number;
  private aiSource?: 'on_device' | 'in_cloud';
  private aiFailed = false;
  private download?: AbortController;
  private result?: ReturnType<typeof solveExperience>;
  private spatialPreview = false;

  render(host: HTMLElement, stage: HTMLElement, apply: (room: WorldRoom) => void, language = this.language) {
    this.language = language;
    const tr = (de: string, en: string) => language === 'de' ? de : en;
    const { format } = new Intl.NumberFormat(language, { maximumFractionDigits: 3 });
    if (this.useReferenceTitle && !this.result) this.requirements.title = tr(...referenceTitle);
    host.innerHTML = `
      <section class="experience-designer" aria-label="${tr('Raumplanung', 'Experience Designer')}">
        <header><h2>${tr('Raumplanung', 'Experience Designer')}</h2><p class="vp-note">${tr('Einen begehbaren Raum mit Funktionsmodulen aus dem Katalog planen.', 'Plan a physical room with functional modules from the catalog.')}</p></header>
        <p class="vp-note" id="exp-workflow">${tr('1. Beschreibung (optional) · 2. Anforderungen bestätigen · 3. Entwurf prüfen und übernehmen', '1. Brief (optional) · 2. Confirm requirements · 3. Review and add draft')}</p>
        <div class="experience-step">
          <h3>${tr('Projektbeschreibung', 'Project brief')}</h3>
          <label for="exp-brief">${tr('Raum und gewünschten Effekt beschreiben', 'Describe the room and the effect you want')}</label>
          <textarea id="exp-brief" rows="4" maxlength="2000"></textarea>
          <button type="button" id="exp-demo-brief" class="btn">${tr('Beispielbeschreibung einsetzen', 'Insert sample brief')}</button>
          <div id="exp-cloud" hidden>
            <label><input id="exp-consent" type="checkbox"> ${tr('Online-KI für diesen Text erlauben', 'Allow online AI for this brief')}</label>
            <p class="vp-note">${tr('Mit deiner Zustimmung kann der Text an Google Gemini gesendet werden. Lass vertrauliche Angaben weg.', 'With your permission the text may be sent to Google Gemini. Leave out confidential information.')}</p>
          </div>
          <div class="experience-ai">
            <button type="button" id="exp-ask" class="btn btn-primary" aria-describedby="exp-capability exp-status">${tr('Gemini fragen', 'Ask Gemini')}</button>
            <progress id="exp-progress" max="1" aria-label="${tr('Fortschritt der Gemini-Anfrage', 'Gemini request progress')}" hidden></progress>
            <p id="exp-status" role="status"></p>
            <button type="button" id="exp-cancel" class="btn" hidden>${tr('Anfrage abbrechen', 'Cancel request')}</button>
            <p class="vp-note" id="exp-capability" aria-live="polite"></p>
            <button type="button" id="exp-retry" class="btn" hidden>${tr('Verfügbarkeit neu prüfen', 'Check availability again')}</button>
            <button type="button" id="exp-offline" class="btn" hidden>${tr('Mit einer Vorlage starten', 'Start from a template')}</button>
          </div>
          <section id="exp-ai-result" aria-labelledby="exp-ai-title" hidden>
            <h3 id="exp-ai-title" tabindex="-1"></h3>
            <output id="exp-guidance"></output>
            <p id="exp-ai-summary" hidden></p>
            <canvas id="exp-ai-canvas" width="640" height="400" aria-label="${tr('Grundriss des Raumvorschlags', 'Floor plan of the suggested room')}" hidden></canvas>
            <button type="button" id="exp-ai-apply" class="btn btn-success" hidden>${tr('Raum zum Projekt hinzufügen', 'Add room to project')}</button>
            <details id="exp-ai-original" hidden><summary>${tr('Originalantwort von Gemini', 'Original Gemini response')}</summary></details>
          </section>
        </div>
        <div class="experience-step">
          <h3>${tr('Anforderungen', 'Requirements')}</h3>
          <p class="vp-note">${tr('Dieser Schritt funktioniert auch ohne KI und Internet. Vorlagen ändern nur die Modulauswahl.', 'This step works without AI or internet. Templates change only the module selection.')}</p>
          <label>${tr('Projektname', 'Project name')} <input type="text" id="exp-title" maxlength="80"></label>
          <div class="experience-dimensions">
            <label>${tr('Breite (m)', 'Width (m)')}<input type="number" id="exp-w" step="0.01"></label>
            <label>${tr('Tiefe (m)', 'Depth (m)')}<input type="number" id="exp-d" step="0.01"></label>
            <label>${tr('Höhe (m)', 'Height (m)')}<input type="number" id="exp-h" step="0.01"></label>
          </div>
          <label>${tr('Thema', 'Theme')} <select id="exp-theme"></select></label>
          <label>${tr('Leistungsgrenze (W)', 'Power limit (W)')}<input type="number" id="exp-maxPowerW" step="1"></label>
          <fieldset id="exp-goals">
            <legend>${tr('Gewünschter Effekt (optional)', 'Desired effect (optional)')}</legend>
            <p class="vp-note">${tr('Eine Vorlage schlägt Module vor. Raummaße und Leistungsgrenze bleiben unverändert. Die technische Prüfung folgt separat.', 'A template suggests modules. Dimensions and power limit remain unchanged. Technical review follows separately.')}</p>
            <button type="button" class="btn" data-exp-goal="optics">${tr('Licht umlenken und Signal auslösen', 'Redirect light and trigger a signal')}</button>
            <button type="button" class="btn" data-exp-goal="switch">${tr('Schalter betätigen und Rückmeldung erhalten', 'Operate a switch and receive feedback')}</button>
            <button type="button" class="btn" data-exp-goal="layout">${tr('Arbeitsbereich einrichten', 'Arrange a work area')}</button>
          </fieldset>
          <fieldset id="exp-module-picker">
            <legend>${tr('Funktionsmodule auswählen', 'Select functional modules')}</legend>
            <label for="exp-module-search">${tr('Module suchen', 'Search modules')}</label>
            <input type="search" id="exp-module-search" maxlength="100" aria-describedby="exp-filter-summary">
            <button type="button" id="exp-clear-search" class="btn">${tr('Suche zurücksetzen', 'Clear search')}</button>
            <output id="exp-filter-summary" aria-live="polite"></output>
            <div id="exp-module-options"></div>
            <p id="exp-module-empty" hidden>${tr('Keine passenden Module. Suche ändern.', 'No matching modules. Change the search.')}</p>
            <output id="exp-selection-summary" aria-live="polite"></output>
          </fieldset>
          <select id="exp-modules" multiple hidden aria-hidden="true" tabindex="-1"></select>
          <p class="vp-note">${tr('Alle Angaben sind Demo-Modellwerte, keine Herstellerdaten. Die Auswahl wird erst bei der technischen Prüfung bewertet.', 'All values are demo model data, not manufacturer specifications. Selection is evaluated during technical review.')}</p>
          <button type="button" id="exp-example" class="btn">${tr('Optik-Beispiel laden', 'Load optical reference')}</button>
          <button type="button" id="exp-check" class="btn btn-primary">${tr('Anforderungen bestätigen und Entwurf prüfen', 'Confirm requirements and check plan')}</button>
        </div>
        <div class="experience-step" id="exp-review" hidden>
          <h3>${tr('Technische Prüfung', 'Technical review')}</h3>
          <output id="exp-metrics" aria-live="polite"></output>
          <button type="button" id="exp-edit-requirements" class="btn">${tr('Zurück zu den Anforderungen', 'Back to requirements')}</button>
          <p class="vp-note">${tr('Die Prüfung bezieht sich auf das digitale Modell, nicht auf die Sicherheit einer realen Anlage.', 'Review covers the digital model, not the safety of a physical installation.')}</p>
          <ul id="exp-findings" class="experience-warn"></ul>
          <details id="exp-module-summary" hidden><summary>${tr('Modulliste', 'Module schedule')}</summary><ul id="exp-bom"></ul></details>
          <div id="exp-preview" hidden>
            <div class="experience-actions">
              <button type="button" class="btn" id="exp-2d" aria-pressed="true">${tr('2D-Grundriss', '2D plan')}</button>
              <button type="button" class="btn" id="exp-3d" aria-pressed="false">${tr('3D-Vorschau', '3D preview')}</button>
            </div>
            <button type="button" class="btn btn-success" id="exp-apply">${tr('Editierbaren Raum zum Projekt hinzufügen', 'Add editable room to project')}</button>
          </div>
        </div>
      </section>`;

    stage.innerHTML = `<div class="experience-stage-body"><h2 id="experience-stage-title">${tr('Raumentwurf vor der Übernahme prüfen', 'Review the room layout before adding it')}</h2>
        <p id="experience-stage-message">${tr('Anforderungen bestätigen, um die Anordnung der Module zu berechnen.', 'Confirm requirements to calculate a module layout.')}</p>
        <button type="button" class="btn btn-success" id="exp-stage-apply" hidden>${tr('Raum zum Projekt hinzufügen', 'Add room to project')}</button>
        <canvas id="exp-canvas" width="960" height="600" aria-label="${tr('Vorschau der Modulanordnung', 'Draft placement preview')}" hidden></canvas>
      </div>`;
    const canvas = stage.querySelector<HTMLCanvasElement>('canvas')!;
    const stageTitle = stage.querySelector<HTMLElement>('#experience-stage-title')!;
    const stageHeading = stageTitle.textContent;
    const stageAdd = stage.querySelector<HTMLButtonElement>('#exp-stage-apply')!;
    const stageMessage = stage.querySelector<HTMLElement>('#experience-stage-message')!;
    const find = <T extends HTMLElement = HTMLElement>(id: string) => host.querySelector<T>('#exp-' + id)!;
    const brief = find<HTMLTextAreaElement>('brief');
    brief.value = this.brief;
    const demoBrief = find<HTMLButtonElement>('demo-brief');
    demoBrief.disabled = this.busy;
    demoBrief.onclick = () => {
      brief.value = tr('Plane einen Optik-Raum mit Lichtquelle, Spiegel, Sensor und einem virtuellen Signal. Raum: 8 × 6 × 3 m, Demo-Leistungsgrenze: 60 W.', 'Plan an optical room with a light source, mirror, sensor and a virtual signal. Room: 8 × 6 × 3 m, demo power limit: 60 W.');
      brief.dispatchEvent(new Event('input', { bubbles: true }));
      brief.focus();
    };
    const title = find<HTMLInputElement>('title');
    title.value = this.requirements.title;
    const keys = ['w', 'd', 'h', 'maxPowerW'] as const;
    for (const key of keys) find<HTMLInputElement>(key).value = String(this.requirements[key]);
    const theme = find<HTMLSelectElement>('theme');
    const themeIds = Object.keys(themes) as Array<keyof typeof themes>;
    for (const id of themeIds) {
      const [de, en] = themes[id];
      theme.add(new Option(tr(de, en), id));
    }
    theme.value = this.requirements.theme;
    const modules = find<HTMLSelectElement>('modules');
    for (const module of EXPERIENCE_MODULES) {
      const option = new Option(tr(module.nameDe, module.nameEn), module.id);
      option.selected = this.requirements.moduleIds.includes(module.id);
      option.title = tr(module.descriptionDe, module.descriptionEn);
      modules.add(option);
    }
    const picker = find('module-options');
    const search = find<HTMLInputElement>('module-search');
    search.value = this.moduleSearch;
    const clearSearch = find<HTMLButtonElement>('clear-search');
    const filterRows = () => {
      const query = search.value.trim().toLocaleLowerCase(language);
      let visible = 0;
      let hiddenSelected = 0;
      for (const row of Array.from(picker.children) as HTMLElement[]) {
        row.hidden = !(row.dataset.search ?? '').includes(query);
        row.style.display = row.hidden ? 'none' : 'block';
        if (!row.hidden) visible++;
        else if (row.querySelector<HTMLInputElement>('input')?.checked) hiddenSelected++;
      }
      find('module-empty').hidden = visible > 0;
      clearSearch.disabled = search.value.length === 0;
      find('filter-summary').textContent = `${visible} / ${picker.children.length} ${tr('Module sichtbar', 'modules visible')}${hiddenSelected ? ` · ${hiddenSelected} ${tr('ausgewählte Module durch Suche ausgeblendet', 'selected modules hidden by search')}` : ''}`;
    };
    search.addEventListener('input', () => {
      this.moduleSearch = search.value;
      filterRows();
    });
    clearSearch.onclick = () => {
      search.value = '';
      this.moduleSearch = '';
      filterRows();
      search.focus();
    };
    const summary = find('selection-summary');
    const syncPicker = () => {
      for (const input of picker.querySelectorAll<HTMLInputElement>('input')) {
        input.checked = Array.from(modules.selectedOptions).some(option => option.value === input.value);
      }
      const selected = EXPERIENCE_MODULES.filter(module => Array.from(modules.selectedOptions).some(option => option.value === module.id));
      for (const button of host.querySelectorAll<HTMLButtonElement>('[data-exp-goal]')) {
        const ids = goals[button.dataset.expGoal ?? ''];
        button.setAttribute('aria-pressed', String(!!ids && ids.length === selected.length && ids.every(id => selected.some(module => module.id === id))));
      }
      const load = selected.reduce((sum, module) => sum + module.powerW, 0);
      const limit = find<HTMLInputElement>('maxPowerW').valueAsNumber;
      const comparison = Number.isFinite(limit) && limit >= 0
        ? ` / ${format(limit)} W · ${load > limit
          ? tr('Demo-Leistungsgrenze überschritten', 'Demo power limit exceeded')
          : tr('Demo-Leistungsgrenze nicht überschritten', 'Demo power limit not exceeded')}`
        : ` · ${tr('Leistungsgrenze prüfen', 'Check power limit')}`;
      summary.textContent = `${selected.length} ${tr('Module', 'modules')} · ${format(load)} W ${tr('Demo-Last', 'demo load')}${comparison} · ${tr('Technische Prüfung erforderlich', 'Technical review required')}`;
    };
    for (const module of EXPERIENCE_MODULES) {
      const row = document.createElement('label');
      row.style.display = 'block';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = module.id;
      input.disabled = this.busy;
      const description = document.createElement('small');
      description.style.display = 'block';
      description.textContent = tr(module.descriptionDe, module.descriptionEn);
      const specs = document.createElement('small');
      specs.style.display = 'block';
      const dimensions = module.parts.map(part => [part.dimensions.w, part.dimensions.d, part.dimensions.h].map(value => format(value)).join(' × ')).join(' / ');
      const names = (ids: readonly string[]) => ids.map(id => {
        const entry = EXPERIENCE_MODULES.find(item => item.id === id);
        return entry ? tr(entry.nameDe, entry.nameEn) : id;
      });
      const dependencies = [
        module.requiresAll.length ? tr('Benötigt: ', 'Requires: ') + names(module.requiresAll).join(', ') : '',
        module.requiresAny.length ? tr('Mindestens eines: ', 'At least one: ') + names(module.requiresAny).join(tr(' oder ', ' or ')) : ''
      ].filter(Boolean);
      specs.textContent = [
        dimensions + ' m (B/T/H · W/D/H)',
        format(module.powerW) + ' W',
        module.contract.interface === 'virtual-boolean' ? tr('Virtuelle Signalschnittstelle', 'Virtual signal interface') : tr('Keine Signalschnittstelle', 'No signal interface'),
        ...dependencies
      ].join(' · ');
      row.dataset.search = [module.id, module.nameDe, module.nameEn, module.descriptionDe, module.descriptionEn, specs.textContent].join(' ').toLocaleLowerCase(language);
      row.append(input, document.createTextNode(' ' + tr(module.nameDe, module.nameEn)), description, specs);
      picker.append(row);
      input.onchange = () => {
        const option = Array.from(modules.options).find(item => item.value === input.value);
        if (option) option.selected = input.checked;
        modules.dispatchEvent(new Event('input', { bubbles: true }));
      };
    }
    const goals: Record<string, readonly string[]> = {
      optics: referenceModuleIds,
      switch: ['manual-switch', 'control-relay', 'status-indicator'],
      layout: ['workbench', 'storage-cabinet']
    };
    for (const button of host.querySelectorAll<HTMLButtonElement>('[data-exp-goal]')) {
      button.disabled = this.busy;
      button.onclick = () => {
        const ids = goals[button.dataset.expGoal ?? ''];
        if (!ids) return;
        for (const option of Array.from(modules.options)) option.selected = ids.includes(option.value);
        modules.dispatchEvent(new Event('input', { bubbles: true }));
      };
    }
    syncPicker();
    filterRows();
    const fields = [brief, title, theme, modules, ...keys.map(key => find(key))];
    const consent = find<HTMLInputElement>('consent');
    const ask = find<HTMLButtonElement>('ask');
    const confirm = find<HTMLButtonElement>('check');
    const retry = find<HTMLButtonElement>('retry');
    const offline = find<HTMLButtonElement>('offline');
    const updateFeedback = () => {
      const status = host.querySelector<HTMLElement>('#exp-status');
      if (!status) return;
      status.textContent = this.status ? this.status[this.language === 'de' ? 0 : 1] : '';
      if (this.busy && this.status) {
        const message = stage.querySelector('#experience-stage-message');
        if (message) message.textContent = status.textContent;
      }
      status.dataset.failed = String(this.aiFailed);
      host.querySelector<HTMLElement>('#exp-capability')!.hidden = this.busy;
      const progress = host.querySelector<HTMLProgressElement>('#exp-progress')!;
      const button = host.querySelector<HTMLButtonElement>('#exp-ask')!;
      button.textContent = this.busy
        ? (this.language === 'de' ? 'Gemini arbeitet …' : 'Gemini is working…')
        : (this.language === 'de' ? 'Gemini fragen' : 'Ask Gemini');
      button.setAttribute('aria-busy', String(this.busy));
      const cancel = host.querySelector<HTMLButtonElement>('#exp-cancel')!;
      cancel.hidden = !this.download;
      cancel.disabled = Boolean(this.download?.signal.aborted);
      progress.hidden = !this.busy;
      if (this.progress === undefined) progress.removeAttribute('value');
      else progress.value = this.progress;
    };
    const syncAvailability = () => {
      const runtime = this.runtime;
      const ready = runtime?.device === 'available';
      const downloadable = ['downloadable', 'downloading'].includes(runtime?.device ?? '');
      find('cloud').hidden = !runtime?.cloud;
      ask.disabled = this.busy || !runtime;
      retry.hidden = this.busy || !runtime || (ready && !this.aiFailed);
      offline.hidden = this.busy || (!this.aiFailed && (!runtime || ready || downloadable || Boolean(runtime.cloud)));
      const capability = !runtime
        ? tr('KI-Verfügbarkeit wird geprüft …', 'Checking AI availability…')
        : ready
          ? tr('KI auf diesem Gerät bereit.', 'AI is ready on this device.')
          : downloadable
            ? tr('Chrome kann das Modell beim ersten Aufruf laden.', 'Chrome can download the model on first use.')
            : runtime.cloud
              ? tr('Online-KI verfügbar. Entscheide, ob du diesen Text senden möchtest.', 'Online AI is available. You choose whether to send this brief.')
              : tr('Hier ist gerade keine KI verfügbar. Du kannst mit einer Vorlage weiterarbeiten.', 'AI is currently unavailable here. You can continue with a template.');
      find('capability').textContent = capability;
      updateFeedback();
    };
    const checkAvailability = () => {
      this.checking ??= inspectBriefingRuntime().then(runtime => {
        this.runtime = runtime;
        this.checking = undefined;
        return runtime;
      });
      void this.checking.then(() => { if (host.contains(ask)) syncAvailability(); });
    };
    if (!this.runtime) checkAvailability();
    syncAvailability();
    find('cancel').onclick = () => { this.download?.abort(); updateFeedback(); };
    retry.onclick = () => {
      this.runtime = undefined;
      this.status = undefined;
      this.aiFailed = false;
      syncAvailability();
      checkAvailability();
    };
    offline.onclick = () => {
      find<HTMLButtonElement>('example').click();
      find<HTMLButtonElement>('check').click();
    };
    find('ai-result').hidden = !this.guidance;
    find('ai-result').dataset.source = this.aiSource ?? '';
    find('ai-title').textContent = this.result?.ok
      ? tr('Dein Raumvorschlag', 'Your room suggestion')
      : tr('Antwort von Gemini', 'Gemini’s response');
    find('guidance').textContent = this.guidance;
    const readFields = () => ({
      title: title.value.trim(), theme: themeIds.find(id => id === theme.value) ?? this.requirements.theme,
      w: find<HTMLInputElement>('w').valueAsNumber, d: find<HTMLInputElement>('d').valueAsNumber,
      h: find<HTMLInputElement>('h').valueAsNumber,
      maxPowerW: find<HTMLInputElement>('maxPowerW').valueAsNumber,
      moduleIds: Array.from(modules.selectedOptions, option => option.value)
    });
    for (const field of fields) {
      (field as HTMLInputElement).disabled = this.busy;
      field.addEventListener('input', () => {
        this.brief = brief.value;
        if (field === title) this.useReferenceTitle = false;
        consent.checked = false;
        this.status = undefined;
        this.guidance = '';
        this.aiSource = undefined;
        this.aiFailed = false;
        find('ai-result').hidden = true;
        stageTitle.textContent = stageHeading;
        stageAdd.hidden = true;
        syncAvailability();
        this.requirements = readFields();
        syncPicker();
        filterRows();
        this.result = undefined;
        find('review').hidden = true;
        find('workflow').textContent = tr('2. Anforderungen bestätigen, danach Entwurf prüfen', '2. Confirm requirements, then review draft');
        canvas.hidden = true;
        stageMessage.textContent = tr('Anforderungen geändert. Entwurf erneut prüfen.', 'Requirements changed. Check the plan again.');
      });
    }
    confirm.disabled = consent.disabled = this.busy;
    ask.onclick = async () => {
      if (this.busy || !this.runtime) return;
      const text = brief.value;
      const approved = this.runtime.cloud && consent.checked;
      const runtime = this.runtime;
      consent.checked = false;
      if (text.trim().length < 10) {
        this.status = ['Beschreibe deinen Raum in mindestens zehn Zeichen.', 'Describe your room in at least ten characters.'];
        this.aiFailed = true;
        syncAvailability();
        brief.focus();
        return;
      }
      this.brief = text;
      this.result = undefined;
      this.guidance = '';
      this.aiSource = undefined;
      this.aiFailed = false;
      this.progress = undefined;
      const download = ['downloadable', 'downloading'].includes(runtime.device) && !approved ? new AbortController() : undefined;
      this.download = download;
      this.status = ['Gemini wird gestartet …', 'Starting Gemini…'];
      this.busy = true;
      find('ai-result').hidden = find('review').hidden = canvas.hidden = true;
      stageTitle.textContent = stageHeading;
      stageAdd.hidden = true;
      for (const control of host.querySelectorAll<HTMLInputElement>('button, input, textarea, select')) control.disabled = true;
      syncAvailability();
      const setProgress = (status: readonly [string, string], fraction?: number) => {
        this.status = status;
        this.progress = fraction;
        updateFeedback();
      };
      try {
        const cloudConsent = approved ? authorizeBriefCloudFallback(text) : undefined;
        if (download) {
          setProgress(['Chrome lädt das KI-Modell zum ersten Mal. Das kann je nach Verbindung dauern.', 'Chrome is downloading the AI model for the first time. This may take a while, depending on your connection.']);
        }
        const advice = await requestBriefingAdvice(text, {
          cloudConsent, language, runtime, signal: download?.signal,
          onDesign: () => {
            this.download = undefined;
            setProgress(['Gemini entwirft deinen Raum …', 'Gemini is designing your room…']);
          },
          onProgress: fraction => setProgress([
            `Chrome lädt das KI-Modell … ${Math.round(fraction * 100)} %`,
            `Chrome is downloading the AI model… ${Math.round(fraction * 100)}%`
          ], fraction)
        });
        if (advice.requirements) {
          this.requirements = advice.requirements;
          this.useReferenceTitle = false;
          this.spatialPreview = false;
          this.result = solveExperience(advice.requirements);
        }
        this.guidance = [advice.summary, ...advice.questions].join('\n');
        this.aiSource = advice.evidence.source;
        if (this.aiSource === 'on_device') this.runtime = { ...runtime, device: 'available' };
        this.status = this.result?.ok
          ? ['Dein Raumvorschlag ist fertig.', 'Your room suggestion is ready.']
          : ['Gemini hat geantwortet. Sieh dir die Rückmeldung an.', 'Gemini has responded. Review its feedback.'];
      } catch (error) {
        const detail = error instanceof Error ? error.message : '';
        this.aiFailed = true;
        if (download?.signal.aborted) {
          this.status = ['Anfrage abgebrochen. Du kannst erneut fragen oder eine Vorlage wählen.', 'Request cancelled. Ask again or choose a template.'];
        } else if (detail === 'Device model unavailable. Cloud routing is disabled.') {
          this.status = runtime.cloud
            ? ['Die Geräte-KI ist nicht verfügbar. Du kannst die Online-KI für diese Beschreibung freigeben.', 'Device AI is unavailable. You can allow online AI for this brief.']
            : ['Auf diesem Gerät ist gerade keine KI verfügbar. Du kannst sofort mit einer Vorlage weiterarbeiten.', 'AI is currently unavailable on this device. You can continue with a template now.'];
        } else if (detail === 'App Check did not issue an attestation token.') {
          this.status = ['Die Online-KI konnte die Verbindung nicht bestätigen. Versuche es erneut oder nutze eine Vorlage.', 'Online AI could not verify the connection. Try again or use a template.'];
        } else if (detail === 'The Chrome model download stalled.') {
          this.status = ['Chrome hat den Download längere Zeit nicht fortgesetzt. Versuche es erneut oder nutze eine Vorlage.', 'Chrome stopped making download progress. Try again or use a template.'];
        } else if (detail === 'The AI response does not match the briefing contract.') {
          this.status = ['Aus der Antwort konnte kein Raum erstellt werden. Beschreibe kurz das Rätsel und versuche es erneut.', 'The response could not be turned into a room. Briefly describe the puzzle and try again.'];
        } else {
          this.status = ['Gemini konnte gerade keinen Vorschlag erstellen. Versuche es erneut oder nutze eine Vorlage.', 'Gemini could not make a suggestion. Try again or use a template.'];
        }
      } finally {
        this.busy = false;
        this.download = undefined;
        this.progress = undefined;
        if (host.querySelector('#exp-status')) {
          this.render(host, stage, apply);
          const target = find(this.guidance ? 'ai-title' : 'status');
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: 'nearest' });
        }
      }
    };
    const example = find<HTMLButtonElement>('example');
    example.disabled = this.busy;
    example.onclick = () => {
      this.useReferenceTitle = true;
      this.moduleSearch = '';
      this.spatialPreview = false;
      this.requirements = { title: tr(...referenceTitle), theme: 'lab', w: 8, d: 6, h: 3, maxPowerW: 60, moduleIds: referenceModuleIds };
      this.result = undefined;
      this.status = undefined;
      this.guidance = '';
      this.aiSource = undefined;
      this.aiFailed = false;
      this.render(host, stage, apply);
    };
    confirm.onclick = () => {
      this.requirements = readFields();
      try {
        this.result = solveExperience(this.requirements);
        this.status = undefined;
      } catch {
        this.result = undefined;
        this.status = [
          'Projektname, Abmessungen, ausgewählte Module und Leistungsgrenze prüfen.',
          'Check the project name, dimensions, selected modules and power limit.'
        ];
      }
      this.render(host, stage, apply);
      const target = this.result ? find('review') : find('status');
      target.tabIndex = -1;
      target.focus();
    };

    const result = this.result;
    if (!result) return;
    find('review').hidden = false;
    find<HTMLButtonElement>('edit-requirements').onclick = () => {
      title.focus();
    };
    find('workflow').textContent = result.ok ? tr('3. Entwurf prüfen und bewusst übernehmen', '3. Review and explicitly add draft') : tr('2. Anforderungen korrigieren und erneut prüfen', '2. Correct requirements and check again');
    for (const diagnostic of result.diagnostics) {
      const li = document.createElement('li');
      li.textContent = tr(diagnostic.messageDe, diagnostic.messageEn);
      find('findings').append(li);
    }
    if (!result.ok) {
      find('metrics').textContent = tr('Die Anforderungen sind unvereinbar. Bitte korrigieren und erneut prüfen.', 'Incompatible configuration. Please correct and check again.');
      stageMessage.textContent = tr('Die Befunde vor der Vorschau korrigieren.', 'Resolve the compatibility findings before previewing a room.');
      if (this.guidance) find('guidance').textContent += '\n' + tr(
        'Der Raum lässt sich so noch nicht bauen. Passe die Beschreibung oder die Anforderungen an.',
        'This room cannot be built as proposed. Edit the brief or the requirements.');
      return;
    }
    find('preview').hidden = false;
    canvas.hidden = false;
    stageMessage.textContent = `${format(result.room.w)} × ${format(result.room.d)} × ${format(result.room.h)} m · ${tr('Entwurf', 'Proposed layout')}`;
    const { detectorHits, releasedVirtualLocks } = result.verification;
    const reflections = result.analysis.trace.hits.length;
    find('metrics').textContent = [
      `${format(result.powerW)} W ${tr('geplant', 'planned')}`,
      `${reflections} ${reflections === 1 ? tr('Reflexion', 'reflection') : tr('Reflexionen', 'reflections')}`,
      detectorHits.join(' → ') || tr('Keine Sensortreffer', 'No detector hits'),
      `${releasedVirtualLocks} ${releasedVirtualLocks === 1
        ? tr('virtueller Ausgang freigegeben', 'virtual output released')
        : tr('virtuelle Ausgänge freigegeben', 'virtual outputs released')}`
    ].join(' · ');
    find('module-summary').hidden = false;
    for (const module of result.billOfMaterials) {
      const row = document.createElement('li');
      row.textContent = `${tr(module.nameDe, module.nameEn)} · ${module.quantity} ${module.quantity === 1 ? tr('Bauteil', 'part') : tr('Bauteile', 'parts')} · ${format(module.powerW)} W`;
      find('bom').append(row);
    }
    const setView = (spatial: boolean) => {
      this.spatialPreview = spatial;
      find('2d').setAttribute('aria-pressed', String(!spatial));
      find('3d').setAttribute('aria-pressed', String(spatial));
      drawExperiencePreview(canvas, result.room, spatial, result.analysis);
    };
    find('2d').onclick = () => setView(false);
    find('3d').onclick = () => setView(true);
    setView(this.spatialPreview);
    const applyDraft = () => {
      if (this.busy || this.result !== result) return;
      try {
        const room = structuredClone(result.room);
        room.id = 'experience-' + crypto.randomUUID();
        const applyButton = find<HTMLButtonElement>('apply');
        const statusOutput = find('status');
        apply(room);
        this.result = undefined;
        if (host.contains(applyButton)) {
          applyButton.disabled = true;
          this.status = ['Raum zum Projekt hinzugefügt.', 'Room added to project.'];
          statusOutput.textContent = tr(...this.status);
        }
      } catch (error) {
        const detail = error instanceof Error ? error.message : '';
        this.status = [
          errorTranslations.get(detail) ?? 'Der Raum konnte nicht hinzugefügt werden.',
          errorTranslations.has(detail) ? detail : 'The room could not be added.'
        ];
        find('status').textContent = this.status ? tr(...this.status) : '';
      }
    };
    find('apply').onclick = applyDraft;
    if (this.aiSource && this.guidance) {
      const inline = find<HTMLCanvasElement>('ai-canvas');
      inline.hidden = false;
      drawExperiencePreview(inline, result.room, false, result.analysis);
      find('ai-title').textContent = result.room.title;
      stageTitle.textContent = result.room.title;
      const summary = find('ai-summary');
      const [lookDe, lookEn] = themes[this.requirements.theme];
      const look = tr(lookDe, lookEn);
      const effect = releasedVirtualLocks > 0
        ? tr('Im Test hat die Schaltung das Schloss freigegeben.', 'In the test, the circuit unlocked the door.')
        : tr('Der Grundriss zeigt die vorgeschlagenen Bauteile.', 'The floor plan shows the suggested components.');
      summary.textContent = `${look} · ${format(result.room.w)} × ${format(result.room.d)} m. ${effect}`;
      summary.hidden = false;
      stageMessage.textContent = summary.textContent;
      const original = find('ai-original');
      original.hidden = false;
      original.append(find('guidance'));
      const add = find<HTMLButtonElement>('ai-apply');
      add.hidden = false;
      stageAdd.hidden = false;
      add.onclick = stageAdd.onclick = applyDraft;
    }
  }
}
