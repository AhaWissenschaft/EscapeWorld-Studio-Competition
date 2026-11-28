import { summarizeMaterialPower } from './core/materialPower';
import { billOfMaterialsCsv, buildBillOfMaterials } from './core/billOfMaterials';
import { readSavedProjects, removeProjectCopy, restoreProject, SAVED_PROJECTS_KEY, saveProjectCopy } from './core/workspace';
import type { Language, WorldRoom } from './types';

type ProjectHooks = {
  rooms: () => WorldRoom[];
  open: (rooms: WorldRoom[]) => void;
  create: (name: string) => void;
};

export function renderProjectPanel(host: HTMLElement, language: Language, hooks: ProjectHooks) {
  const tr = (de: string, en: string) => language === 'de' ? de : en;
  host.innerHTML = `
    <section class="card project-panel" aria-labelledby="project-library-title">
      <div class="card-title" id="project-library-title">${tr('Lokale Projekte', 'Local projects')}</div>
      <label for="project-copy-name">${tr('Projektname', 'Project name')}</label>
      <input id="project-copy-name" type="text" maxlength="80" autocomplete="off" />
      <div class="vp-actions">
        <button type="button" class="btn btn-primary" id="project-copy-save">${tr('Als Kopie speichern', 'Save a copy')}</button>
        <button type="button" class="btn" id="project-create">${tr('Leeres Projekt öffnen', 'Open blank project')}</button>
      </div>
      <div id="project-copies" class="project-copies"></div>
      <p class="vp-note" id="project-message" role="status"></p>
      <p class="vp-note">${tr('Kopien bleiben in diesem Browser. Für die Weitergabe und Sicherung Projekt-JSON exportieren.', 'Copies stay in this browser. Export project JSON for transfer or backup.')}</p>
    </section>`;
  const query = <T extends HTMLElement>(id: string) => host.querySelector<T>('#' + id)!;
  const name = query<HTMLInputElement>('project-copy-name');
  name.value = hooks.rooms()[0]?.title.slice(0, 80) ?? '';
  const copyList = query<HTMLElement>('project-copies');
  const message = query<HTMLElement>('project-message');
  const execute = (operation: () => void) => {
    try { operation(); }
    catch { message.textContent = tr('Aktion fehlgeschlagen. Name, Projektdaten und Browserspeicher prüfen.', 'Action failed. Check project name, data and browser storage.'); }
  };
  const update = () => {
    try {
      const saved = readSavedProjects(localStorage.getItem(SAVED_PROJECTS_KEY));
      copyList.replaceChildren();
      for (const entry of saved) {
        const row = document.createElement('div');
        row.className = 'project-copy';
        const title = document.createElement('strong');
        title.textContent = entry.name;
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'btn btn-xs project-open-copy';
        open.textContent = tr('Öffnen', 'Open');
        open.addEventListener('click', () => execute(() => hooks.open(restoreProject(entry.snapshot))));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn-xs project-delete-copy';
        remove.textContent = tr('Löschen', 'Delete');
        remove.setAttribute('aria-label', tr('Kopie löschen: ', 'Delete copy: ') + entry.name);
        remove.addEventListener('click', () => {
          if (!window.confirm(tr(`Lokale Kopie „${entry.name}“ löschen?`, `Delete local copy “${entry.name}”?`))) return;
          execute(() => {
            const latest = readSavedProjects(localStorage.getItem(SAVED_PROJECTS_KEY));
            localStorage.setItem(SAVED_PROJECTS_KEY, JSON.stringify(removeProjectCopy(latest, entry.id)));
            update();
            message.textContent = tr('Kopie gelöscht.', 'Copy deleted.');
          });
        });
        row.append(title, open, remove);
        copyList.append(row);
      }
      if (!saved.length) copyList.textContent = tr('Noch keine benannten Kopien.', 'No named copies yet.');
    } catch {
      query<HTMLButtonElement>('project-copy-save').disabled = true;
      message.textContent = tr('Gespeicherte Projekte sind derzeit nicht lesbar.', 'Saved projects are currently unreadable.');
    }
  };
  query('project-copy-save').addEventListener('click', () => execute(() => {
    const saved = readSavedProjects(localStorage.getItem(SAVED_PROJECTS_KEY));
    const entries = saveProjectCopy(saved, crypto.randomUUID(), name.value, hooks.rooms());
    localStorage.setItem(SAVED_PROJECTS_KEY, JSON.stringify(entries));
    update();
    message.textContent = tr('Projektkopie gespeichert.', 'Project copy saved.');
  }));
  query('project-create').addEventListener('click', () => execute(() => hooks.create(name.value)));
  update();
}

export function renderBillOfMaterials(host: HTMLElement, rooms: WorldRoom[], language: Language) {
  const tr = (de: string, en: string) => language === 'de' ? de : en;
  const rows = buildBillOfMaterials(rooms, language);
  const power = summarizeMaterialPower(rows);
  const { format } = new Intl.NumberFormat(language, { maximumFractionDigits: 3 });
  const count = rows.reduce((total, row) => total + row.quantity, 0);
  const roomLabel = rooms.length === 1 ? tr('Raum', 'room') : tr('Räume', 'rooms');
  host.innerHTML = `
    <section class="card" aria-labelledby="bom-title">
      <div class="card-title" id="bom-title">${tr('Stückliste', 'Bill of materials')}</div>
      <p class="vp-note">${format(count)} ${tr('Bauteile und Öffnungen', 'parts and openings')} · ${format(rooms.length)} ${roomLabel}</p>
      <p class="vp-note" id="bom-power-summary">${tr('Summe bekannter modellierter Leistungswerte', 'Sum of known modelled power ratings')}: ${format(power.knownPowerW)} W · ${format(power.knownQuantity)} ${tr('Bauteile mit Angabe', 'parts with ratings')} · ${format(power.unknownQuantity)} ${tr('Bauteile ohne gültige Angabe', 'parts without valid ratings')}</p>
      <p class="vp-note">${tr('Öffnungen nicht berücksichtigt. Keine vollständige Anschlussleistung, keine elektrische Auslegung. Fehlende Angaben vor Beschaffung klären.', 'Openings excluded. Not a complete connected load or electrical design. Resolve missing ratings before procurement.')}</p>
      <ul class="bom-preview"></ul>
      <button type="button" class="btn btn-primary" id="btn-bom-csv">${tr('Stückliste exportieren (CSV)', 'Export bill of materials (CSV)')}</button>
    </section>`;
  const preview = host.querySelector('.bom-preview')!;
  for (const row of rows.slice(0, 6)) {
    const element = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = row.label;
    const dimension = document.createElement('small');
    dimension.textContent = `${format(row.quantity)} × · ${format(row.widthM)} × ${format(row.depthM)} × ${format(row.heightM)} m`;
    element.append(label, dimension);
    preview.append(element);
  }
  host.querySelector('#btn-bom-csv')!.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', billOfMaterialsCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'escapeworld-bill-of-materials.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });
}
