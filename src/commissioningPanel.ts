import {
  acceptsCircuitInput,
  CIRCUIT_DETECTORS,
  CIRCUIT_NODE_KINDS,
  evaluateCommissioningCircuit,
  MAX_CIRCUIT_EDGES,
  MAX_CIRCUIT_NODES,
  providesCircuitOutput,
  readCommissioningDetectors,
  type CommissioningCircuit,
  type CommissioningCircuitError,
  type CommissioningDetector,
  type CommissioningDetectorSignals,
  type CommissioningNode,
  type CommissioningNodeKind
} from './core/commissioningCircuit';
import type { PlanningAnalysis } from './core/verifiedPlanning';
import type { Language, WorldRoom } from './types';

type Hooks = {
  room: () => WorldRoom & { commissioningCircuit?: CommissioningCircuit };
  analysis: () => PlanningAnalysis | undefined;
  save: (circuit: CommissioningCircuit) => void;
};

type EditorState = {
  selection?: string;
  closedSwitches: Set<string>;
  wiringOpen: boolean;
  scrollLeft: number;
  scrollTop: number;
};

const kindLabels: Record<CommissioningNodeKind, [string, string]> = {
  signal: ['Optischer Eingang', 'Optical input'],
  switch: ['Schalter', 'Switch'],
  relay: ['Relais', 'Relay'],
  indicator: ['Meldeleuchte', 'Indicator'],
  lock: ['Virtuelles Schloss', 'Virtual lock']
};
const graphErrors: Record<CommissioningCircuitError, [string, string]> = {
  'invalid-structure': ['Bauteildaten oder Schaltungsgröße ungültig.', 'Invalid component data or circuit size.'],
  'duplicate-node': ['Bauteil-ID doppelt vergeben.', 'Duplicate component ID.'],
  'duplicate-edge': ['Diese Leitung besteht bereits.', 'This wire already exists.'],
  'unknown-node': ['Ein Leitungsende verweist auf ein fehlendes Bauteil.', 'A wire refers to a missing component.'],
  'invalid-direction': ['Die Leitung braucht einen Ausgang und einen Eingang.', 'A wire needs an output and an input.'],
  cycle: ['Die Leitung würde einen Kreis bilden.', 'This wiring would create a cycle.']
};

const emptyCircuit: CommissioningCircuit = { nodes: [], edges: [] };
const nodeWidth = 116;
const nodeHeight = 68;
const horizontalPitch = 128;
const verticalPitch = 105;
const margin = 11;

function option(value: string, label: string) {
  return new Option(label, value);
}

function createNode(kind: CommissioningNodeKind, label: string): CommissioningNode {
  const base = { id: crypto.randomUUID(), label };
  if (kind === 'signal') return { ...base, kind, detector: 'A' };
  if (kind === 'relay') return { ...base, kind, mode: 'all' };
  return { ...base, kind };
}

function exampleCircuit(de: boolean): CommissioningCircuit {
  return {
    nodes: [
      { id: 'detector-a', kind: 'signal', label: de ? 'Detektor A' : 'Detector A', detector: 'A' },
      { id: 'enable', kind: 'switch', label: de ? 'Freigabeschalter' : 'Enable switch' },
      { id: 'interlock', kind: 'relay', label: de ? 'Freigaberelais' : 'Release relay', mode: 'all' },
      { id: 'indicator', kind: 'indicator', label: de ? 'Bereit-Lampe' : 'Ready lamp' },
      { id: 'puzzle-lock', kind: 'lock', label: de ? 'Rätselschloss' : 'Puzzle lock' }
    ],
    edges: [
      { from: 'detector-a', to: 'interlock' },
      { from: 'enable', to: 'interlock' },
      { from: 'interlock', to: 'indicator' },
      { from: 'interlock', to: 'puzzle-lock' }
    ]
  };
}

function wirePath(from: { x: number; y: number }, to: { x: number; y: number }) {
  const x1 = from.x + nodeWidth / 2;
  const y1 = from.y + nodeHeight;
  const x2 = to.x + nodeWidth / 2;
  const y2 = to.y;
  const bend = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${bend} ${x2} ${bend} ${x2} ${y2}`;
}

export class CommissioningPanel {
  private states = new WeakMap<WorldRoom, EditorState>();

  doorReleased(room: WorldRoom, analysis: PlanningAnalysis) {
    if (!room.puzzleState.active) return false;
    if (!room.experienceDesign?.modules.some(module => module.id === 'puzzle-lock')) return true;
    const circuit = room.commissioningCircuit;
    if (!circuit?.nodes.some(node => node.kind === 'lock' && node.id === 'puzzle-lock')) return false;
    const result = evaluateCommissioningCircuit(circuit, readCommissioningDetectors(analysis),
      this.states.get(room)?.closedSwitches);
    return result.valid && result.outputs.get('puzzle-lock') === true;
  }

  render(host: HTMLElement, lang: Language, hooks: Hooks) {
    const tr = (de: string, en: string) => lang === 'de' ? de : en;
    const kindName = (kind: CommissioningNodeKind) => tr(...kindLabels[kind]);
    const room = hooks.room();
    let editor = this.states.get(room);
    if (!editor) {
      editor = { closedSwitches: new Set(), wiringOpen: true, scrollLeft: 0, scrollTop: 0 };
      this.states.set(room, editor);
    }
    const state = editor;
    const graph = room.commissioningCircuit ?? emptyCircuit;
    const detectors = readCommissioningDetectors(hooks.analysis());
    const result = evaluateCommissioningCircuit(graph, detectors, state.closedSwitches);
    const active = (id: string) => result.outputs.get(id) === true;
    const stateText = (node: CommissioningNode) => this.stateText(node, active(node.id), detectors, lang);
    const locks = result.valid ? graph.nodes.filter(node => node.kind === 'lock') : [];
    const tripped = locks.filter(node => active(node.id)).length;

    host.innerHTML = `
      <section class="card commissioning-panel" aria-labelledby="commissioning-title">
        <div class="commissioning-heading">
          <h3 id="commissioning-title">${tr('Schaltungseditor', 'Circuit editor')}</h3>
          <output data-cp-locks class="commissioning-lock-count" data-active="${tripped > 0}" aria-live="polite">
            ${result.valid
              ? tr(`${tripped}/${locks.length} virtuelle Schlösser freigegeben`, `${tripped}/${locks.length} virtual locks released`)
              : tr('Ausgänge gesperrt', 'Outputs inhibited')}
          </output>
        </div>
        <p class="commissioning-note">${tr('Virtuelle Signale für Rätseltechnik. Fluchtwege und Hardware bleiben unabhängig.', 'Virtual signals for puzzle equipment. Egress and hardware operate independently.')}</p>
        <p class="commissioning-status" data-cp-status role="status"></p>
        ${result.valid ? `
          <div class="commissioning-detectors" aria-label="${tr('Optische CAD-Eingänge', 'CAD optical inputs')}" data-cp-detectors></div>
          <div class="commissioning-stage" data-cp-stage tabindex="0" role="region" aria-label="${tr('Schaltbild', 'Circuit diagram')}"></div>
          <form class="commissioning-add" data-cp-add>
            <label>${tr('Bauteiltyp', 'Component type')}<select name="kind" data-cp-focus="add-kind"></select></label>
            <button class="btn" type="submit" data-cp-focus="add">${tr('Hinzufügen', 'Add component')}</button>
          </form>
          ${graph.nodes.length ? `
            <section class="commissioning-inspector" data-cp-inspector aria-label="${tr('Bauteil bearbeiten', 'Edit component')}"></section>
            <details class="commissioning-wiring" data-cp-wiring>
              <summary>${tr('Leitungen', 'Wiring')} <span>${graph.edges.length}</span></summary>
              <ul class="commissioning-wire-list" data-cp-wires></ul>
              <form data-cp-connect class="commissioning-connect">
                <label>${tr('Von Ausgang', 'From output')}<select name="from"></select></label>
                <label>${tr('Zu Eingang', 'To input')}<select name="to"></select></label>
                <button class="btn" type="submit" data-cp-focus="connect">${tr('Leitung verbinden', 'Connect wire')}</button>
              </form>
            </details>` : ''}
          ${state.closedSwitches.size ? `<button class="btn commissioning-reset" data-cp-reset>${tr('Schalter zurücksetzen', 'Reset switches')}</button>` : ''}
        ` : ''}
      </section>`;
    const status = host.querySelector<HTMLElement>('[data-cp-status]')!;
    if (!result.valid) {
      status.textContent = tr(...graphErrors[result.error]);
      return;
    }

    function redraw(focus?: string) {
      if (!host.isConnected) return;
      const stage = host.querySelector<HTMLElement>('[data-cp-stage]');
      if (stage) {
        state.scrollLeft = stage.scrollLeft;
        state.scrollTop = stage.scrollTop;
      }
      panel.render(host, lang, hooks);
      if (focus) {
        [...host.querySelectorAll<HTMLElement>('[data-cp-focus]')]
          .find(element => element.dataset.cpFocus === focus)?.focus({ preventScroll: true });
      }
    }
    const panel = this;
    function save(next: CommissioningCircuit, focus?: string) {
      if (hooks.room() !== room) return;
      const check = evaluateCommissioningCircuit(next);
      if (!check.valid) {
        status.textContent = tr(...graphErrors[check.error]);
        return;
      }
      hooks.save(next);
      redraw(focus);
    }

    const detectorStrip = host.querySelector<HTMLDivElement>('[data-cp-detectors]')!;
    const calcLabel = document.createElement('span');
    calcLabel.className = 'commissioning-note';
    calcLabel.textContent = tr('CAD-Optik', 'CAD optics');
    detectorStrip.append(calcLabel);
    for (const detector of CIRCUIT_DETECTORS) {
      const badge = document.createElement('span');
      badge.className = 'commissioning-detector';
      badge.dataset.active = String(detectors[detector] === true);
      badge.dataset.detector = detector;
      const value = detectors[detector] === undefined ? '–' : detectors[detector] ? '1' : '0';
      badge.textContent = `${detector} ${value}`;
      badge.title = detectors[detector] === undefined
        ? tr('Kein gültiges CAD-Signal', 'No valid CAD signal')
        : detectors[detector] ? tr('Treffer', 'Hit') : tr('Verfehlt', 'Miss');
      detectorStrip.append(badge);
    }

    const stage = host.querySelector<HTMLDivElement>('[data-cp-stage]')!;
    if (graph.nodes.length) {
      const selected = graph.nodes.find(node => node.id === state.selection) ?? graph.nodes[0];
      this.draw(stage, graph, result.ranks, active, selected.id, kindName, stateText, id => {
        state.selection = id;
        redraw(`node-${id}`);
      });
      this.renderInspector(
        host.querySelector<HTMLElement>('[data-cp-inspector]')!,
        selected, stateText(selected), active(selected.id), lang,
        replacement => save({ ...graph, nodes: graph.nodes.map(node => node.id === selected.id ? replacement : node) }, 'save-node'),
        () => {
          state.closedSwitches.delete(selected.id);
          state.selection = undefined;
          save({
            nodes: graph.nodes.filter(node => node.id !== selected.id),
            edges: graph.edges.filter(edge => edge.from !== selected.id && edge.to !== selected.id)
          }, 'add-kind');
        },
        () => {
          if (active(selected.id)) state.closedSwitches.delete(selected.id);
          else state.closedSwitches.add(selected.id);
          redraw('toggle-switch');
        }
      );
      const wiring = host.querySelector<HTMLDetailsElement>('[data-cp-wiring]')!;
      wiring.open = state.wiringOpen;
      wiring.addEventListener('toggle', () => { state.wiringOpen = wiring.open; });
      this.renderWiring(wiring, graph, lang, save);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'commissioning-empty';
      const message = document.createElement('p');
      message.textContent = tr('Bauteile einsetzen und ihre Leitungen verbinden.', 'Add components and connect their wires.');
      const example = document.createElement('button');
      example.type = 'button';
      example.className = 'btn';
      example.setAttribute('data-cp-example', '');
      example.textContent = tr('Beispiel laden', 'Load example');
      example.onclick = () => {
        const next = exampleCircuit(lang === 'de');
        state.selection = 'enable';
        save(next, 'toggle-switch');
      };
      placeholder.append(message, example);
      stage.append(placeholder);
    }
    stage.scrollLeft = state.scrollLeft;
    stage.scrollTop = state.scrollTop;
    stage.addEventListener('scroll', () => {
      if (!stage.isConnected) return;
      state.scrollLeft = stage.scrollLeft;
      state.scrollTop = stage.scrollTop;
    });

    const add = host.querySelector<HTMLFormElement>('[data-cp-add]')!;
    const kinds = add.elements.namedItem('kind') as HTMLSelectElement;
    for (const kind of CIRCUIT_NODE_KINDS) kinds.add(option(kind, kindName(kind)));
    if (graph.nodes.length >= MAX_CIRCUIT_NODES) {
      kinds.disabled = true;
      add.querySelector('button')!.disabled = true;
      add.title = tr('Bauteilgrenze erreicht', 'Component limit reached');
    }
    add.onsubmit = event => {
      event.preventDefault();
      const kind = CIRCUIT_NODE_KINDS.find(candidate => candidate === kinds.value);
      if (!kind || graph.nodes.length >= MAX_CIRCUIT_NODES) return;
      const node = createNode(kind, kindName(kind));
      state.selection = node.id;
      save({ ...graph, nodes: [...graph.nodes, node] }, 'node-label');
    };
    host.querySelector('[data-cp-reset]')?.addEventListener('click', () => {
      state.closedSwitches.clear();
      redraw('toggle-switch');
    });
  }

  private stateText(node: CommissioningNode, active: boolean, detectors: CommissioningDetectorSignals, lang: Language) {
    const tr = (de: string, en: string) => lang === 'de' ? de : en;
    switch (node.kind) {
      case 'signal':
        return detectors[node.detector] === undefined ? tr('Nicht verfügbar', 'Unavailable') : active ? tr('Treffer', 'Hit') : tr('Verfehlt', 'Miss');
      case 'switch': return active ? tr('Geschlossen', 'Closed') : tr('Offen', 'Open');
      case 'relay': return active ? tr('Angezogen', 'Energized') : tr('Abgefallen', 'De-energized');
      case 'indicator': return active ? tr('Leuchtet', 'Lit') : tr('Aus', 'Off');
      case 'lock': return active ? tr('Freigegeben', 'Released') : tr('Verriegelt', 'Locked');
    }
  }

  private draw(
    stage: HTMLElement,
    graph: CommissioningCircuit,
    ranks: ReadonlyMap<string, number>,
    active: (id: string) => boolean,
    selected: string,
    kindName: (kind: CommissioningNodeKind) => string,
    stateText: (node: CommissioningNode) => string,
    select: (id: string) => void
  ) {
    const rows: CommissioningNode[][] = [];
    for (const node of graph.nodes) (rows[ranks.get(node.id)!] ??= []).push(node);
    const lanes = Math.max(...rows.map(row => row.length));
    const width = 2 * margin + nodeWidth + (lanes - 1) * horizontalPitch;
    const height = 2 * margin + nodeHeight + (rows.length - 1) * verticalPitch;
    const positions = new Map<string, { x: number; y: number }>();
    const board = document.createElement('div');
    board.className = 'commissioning-board';
    board.style.width = `${width}px`;
    board.style.height = `${height}px`;

    const ns = 'http://www.w3.org/2000/svg';
    const wires = document.createElementNS(ns, 'svg');
    wires.setAttribute('width', String(width));
    wires.setAttribute('height', String(height));
    wires.setAttribute('aria-hidden', 'true');
    wires.setAttribute('class', 'commissioning-paths');
    board.append(wires);

    for (const [row, nodes] of rows.entries()) {
      for (const [column, node] of nodes.entries()) {
        const x = margin + (column + (lanes - nodes.length) / 2) * horizontalPitch;
        const y = margin + row * verticalPitch;
        positions.set(node.id, { x, y });
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'commissioning-node';
        card.dataset.nodeId = node.id;
        card.dataset.kind = node.kind;
        card.dataset.active = String(active(node.id));
        card.dataset.cpFocus = `node-${node.id}`;
        card.dataset.hasInput = String(acceptsCircuitInput(node));
        card.dataset.hasOutput = String(providesCircuitOutput(node));
        card.style.left = `${x}px`;
        card.style.top = `${y}px`;
        card.title = node.label;
        card.setAttribute('aria-pressed', String(node.id === selected));
        const kind = document.createElement('span');
        kind.className = 'commissioning-node-kind';
        kind.textContent = node.kind === 'signal' ? `${kindName(node.kind)} ${node.detector}` : kindName(node.kind);
        const label = document.createElement('strong');
        label.textContent = node.label;
        const output = document.createElement('span');
        output.className = 'commissioning-node-output';
        output.textContent = stateText(node);
        card.append(kind, label, output);
        card.onclick = () => select(node.id);
        board.append(card);
      }
    }
    for (const edge of graph.edges) {
      const line = document.createElementNS(ns, 'path');
      line.setAttribute('d', wirePath(positions.get(edge.from)!, positions.get(edge.to)!));
      line.dataset.from = edge.from;
      line.dataset.to = edge.to;
      line.dataset.active = String(active(edge.from));
      wires.append(line);
    }
    stage.append(board);
  }

  private renderInspector(
    inspector: HTMLElement,
    node: CommissioningNode,
    currentState: string,
    active: boolean,
    lang: Language,
    save: (replacement: CommissioningNode) => void,
    remove: () => void,
    toggle: () => void
  ) {
    const tr = (de: string, en: string) => lang === 'de' ? de : en;
    inspector.innerHTML = `
      <div class="commissioning-inspector-header">
        <h4>${tr(...kindLabels[node.kind])}</h4>
        <output data-active="${active}" aria-live="polite">${currentState}</output>
      </div>
      <form>
        <label>${tr('Name', 'Name')}<input type="text" name="label" maxlength="80" required data-cp-focus="node-label"></label>
        ${node.kind === 'signal' ? `<label>${tr('Optischer CAD-Kanal', 'CAD optical channel')}<select name="detector"></select></label>` : ''}
        ${node.kind === 'relay' ? `<label>${tr('Eingangsbedingung', 'Input condition')}<select name="mode"></select></label>` : ''}
        <div class="commissioning-inspector-actions">
          <button type="submit" class="btn" data-cp-focus="save-node">${tr('Übernehmen', 'Apply')}</button>
          ${node.kind === 'switch' ? `<button type="button" class="btn" data-cp-focus="toggle-switch" data-cp-toggle>${active ? tr('Schalter öffnen', 'Open switch') : tr('Schalter schließen', 'Close switch')}</button>` : ''}
          <button type="button" class="btn commissioning-remove" data-cp-remove>${tr('Bauteil entfernen', 'Remove component')}</button>
        </div>
      </form>`;
    const form = inspector.querySelector('form')!;
    const label = form.elements.namedItem('label') as HTMLInputElement;
    label.value = node.label;
    const detector = form.elements.namedItem('detector') as HTMLSelectElement | null;
    if (detector && node.kind === 'signal') {
      for (const id of CIRCUIT_DETECTORS) detector.add(option(id, id));
      detector.value = node.detector;
    }
    const mode = form.elements.namedItem('mode') as HTMLSelectElement | null;
    if (mode && node.kind === 'relay') {
      mode.add(option('all', tr('UND · alle Eingänge', 'AND · all inputs')));
      mode.add(option('any', tr('ODER · mindestens ein Eingang', 'OR · any input')));
      mode.value = node.mode;
    }
    form.onsubmit = event => {
      event.preventDefault();
      const name = label.value.trim();
      if (node.kind === 'signal' && detector) save({ ...node, label: name, detector: detector.value as CommissioningDetector });
      else if (node.kind === 'relay' && mode) save({ ...node, label: name, mode: mode.value === 'any' ? 'any' : 'all' });
      else save({ ...node, label: name });
    };
    inspector.querySelector('[data-cp-remove]')!.addEventListener('click', remove);
    inspector.querySelector('[data-cp-toggle]')?.addEventListener('click', toggle);
  }

  private renderWiring(
    wiring: HTMLDetailsElement,
    graph: CommissioningCircuit,
    lang: Language,
    save: (next: CommissioningCircuit, focus?: string) => void
  ) {
    const tr = (de: string, en: string) => lang === 'de' ? de : en;
    const names = new Map(graph.nodes.map(node => [node.id, node.label]));
    const list = wiring.querySelector('ul')!;
    if (graph.edges.length === 0) {
      const item = document.createElement('li');
      item.textContent = tr('Noch keine Leitungen verbunden.', 'No wires connected yet.');
      list.append(item);
    }
    for (const edge of graph.edges) {
      const item = document.createElement('li');
      const description = document.createElement('span');
      description.textContent = `${names.get(edge.from)} → ${names.get(edge.to)}`;
      const remove = document.createElement('button');
      remove.className = 'btn commissioning-remove';
      remove.type = 'button';
      remove.textContent = tr('Trennen', 'Disconnect');
      remove.setAttribute('aria-label', `${remove.textContent} ${description.textContent}`);
      remove.onclick = () => save({ ...graph, edges: graph.edges.filter(wire => wire !== edge) }, 'connect');
      item.append(description, remove);
      list.append(item);
    }

    const form = wiring.querySelector('form')!;
    const from = form.elements.namedItem('from') as HTMLSelectElement;
    const to = form.elements.namedItem('to') as HTMLSelectElement;
    for (const node of graph.nodes.filter(providesCircuitOutput)) from.add(option(node.id, node.label));
    const submit = form.querySelector('button')!;
    if (graph.edges.length >= MAX_CIRCUIT_EDGES) form.title = tr('Leitungsgrenze erreicht', 'Wire limit reached');
    const updateTargets = () => {
      const previous = to.value;
      const wired = new Set(graph.edges.filter(edge => edge.from === from.value).map(edge => edge.to));
      const compatible = graph.nodes.filter(node => acceptsCircuitInput(node) && node.id !== from.value && !wired.has(node.id));
      to.replaceChildren(...compatible.map(node => option(node.id, node.label)));
      if (compatible.some(node => node.id === previous)) to.value = previous;
      submit.disabled = !from.value || !to.value || graph.edges.length >= MAX_CIRCUIT_EDGES;
    };
    from.onchange = updateTargets;
    updateTargets();
    form.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled) return;
      save({ ...graph, edges: [...graph.edges, { from: from.value, to: to.value }] }, 'connect');
    };
  }
}
