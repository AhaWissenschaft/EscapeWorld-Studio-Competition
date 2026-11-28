/**
 * Warum existiert diese Datei?
 * Haupt-Controller und UI/3D-Orchestrator für das „Escape World · Experimentier- & Architekturstudio“ (MVP 2.5 Institutional).
 *
 * Welches Problem löst sie?
 * Vereint den aufgeräumten „🎬 Studio-Modus“ (Standard: 100%-Hauptviewport, interaktive 2D/3D-Minimap, solide
 * schattierte 3D-Architekturkörper, direkte Manipulation über Dreh-Regler & Schnell-Buttons, kompaktes Fluchtweg-Badge)
 * und den „📐 Experten-Modus (CAD)“ (Hüllkörper/Schwenkbögen, A*-Fluchtweg-Tabellen, x/y/z/w/d/h-Präzisionsfelder
 * und 44 deterministische Unit-Tests) auf derselben verifizierten Mathematik-Engine (`EscapeGeometry`).
 */

import * as xb from 'xrblocks';
import opticalExample from '../examples/verification-lab.json';
import observatoryExample from '../examples/meridian-observatory.json';
import { EscapeGeometry } from './core/escapeGeometry';
import { runAllVerificationTests } from './core/testSuiteRunner';
import { CATALOG_ITEMS, PUZZLE_IDEAS_CATALOG, THEMES } from './data/catalog';
import { getCatalogSvgThumbnail, getThemeSvgThumbnail } from './data/thumbnails';
import { t } from './i18n';
import { MAX_WORLD_FILE_BYTES, MIN_ROOM_SIDE, MAX_ROOM_SIDE, MIN_ROOM_HEIGHT, MAX_ROOM_HEIGHT, parseWorldFile } from './core/worldFile';
import { requestPlanningAdvice } from './core/hybridAssistant';
import { analyzeRoom, applyPulse, PLANNING_CLEARANCE_M, type PlanningAnalysis } from './core/verifiedPlanning';
import { solveExperience } from './core/experienceModules';
import { ExperiencePanel, referenceModuleIds } from './experiencePanel';
import { VerifiedPanel } from './verifiedPanel';
import { CommissioningPanel } from './commissioningPanel';
import { cadProjection } from './core/cadProjection';
import { ACTIVE_PROJECT_KEY, captureProject, restoreProject, RoomHistory } from './core/workspace';
import { renderBillOfMaterials, renderProjectPanel } from './projectPanel';
import type {
  CatalogEntry,
  Language,
  PuzzleEventLogItem,
  StudioItem,
  ThemeId,
  VariantSnapshot,
  VaultEntry,
  WallSide,
  WorldRoom,
} from './types';
import { EscapeWorldXRScene } from './xr/EscapeWorldXRScene';
import { defaultPreferences, readPreferences, writePreferences, type StudioPreferences } from './core/studioPreferences';
import { drawWelcomePlan, preferencesFromForm, renderWelcome, welcomeLabel, type WelcomeAction, type WelcomePage } from './studioWelcome';
import { renderStudioHelp } from './studioHelp';
import { PremiumRoomViewport } from './premiumViewport';

const adviceErrorKeys: Record<string, string> = {
  'Device model unavailable. Cloud routing is disabled.': 'aiDeviceUnavailable',
  'Firebase web configuration is missing.': 'aiFirebaseMissing',
  'Firebase web configuration is incomplete.': 'aiFirebaseIncomplete',
  'Firebase cloud configuration is incomplete.': 'aiCloudIncomplete',
  'App Check did not issue an attestation token.': 'aiAppCheckMissing',
  'Model output did not match the planning advice contract.': 'aiAdviceInvalid'
};

function localizeAdviceError(lang: Language, error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return Object.hasOwn(adviceErrorKeys, message)
    ? t(lang, adviceErrorKeys[message])
    : message || t(lang, 'aiAdviceError');
}

const VAULT_STORAGE_KEY = 'escape_world_idea_vault_v2_5';
const STARTER_ROOM_PREFIX = 'starter-';

function getStudioItemThumbnail(item: StudioItem): string {
  if (item.catalogId) {
    return getCatalogSvgThumbnail(item.catalogId);
  }
  if (item.type === 'mirror') return getCatalogSvgThumbnail('cat-mirror-precision');
  if (item.type === 'projector') return getCatalogSvgThumbnail('cat-peppers-ghost');
  if (item.type === 'puzzle') return getCatalogSvgThumbnail('cat-puzzle-console');
  if (item.type === 'pressure_plate') return getCatalogSvgThumbnail('cat-pressure-plate');
  if (item.type === 'uv_lamp') return getCatalogSvgThumbnail('cat-uv-monolith');
  if (item.type === 'sound_beacon') return getCatalogSvgThumbnail('cat-sound-beacon');
  if (item.type === 'fog_jet') return getCatalogSvgThumbnail('cat-fog-hazer');
  if (item.type === 'beam') return getCatalogSvgThumbnail('cat-beam-emitter');
  if (item.type === 'emergency_exit') return getCatalogSvgThumbnail('cat-emergency-terminal');
  if (item.kind === 'obstacle') {
    return Math.max(item.w, item.d) / Math.min(item.w, item.d) > 1.6
      ? getCatalogSvgThumbnail('cat-obstacle-wall')
      : getCatalogSvgThumbnail('cat-obstacle-pillar');
  }
  return getCatalogSvgThumbnail('cat-puzzle-console');
}

function createInitialRooms(): WorldRoom[] {
  return [
    {
      id: 'room-1',
      title: 'Raum 1: Quanten-Vorhalle',
      w: 6.4,
      d: 5.2,
      h: 3.0,
      theme: 'lab',
      modules: [
        {
          kind: 'module',
          id: 'mod-m1',
          type: 'mirror',
          catalogId: 'cat-mirror-precision',
          name: 'Planspiegel 1',
          x: 2.0,
          y: 3.5,
          z: 0,
          w: 1.15,
          d: 0.15,
          h: 2.0,
          angle: 45,
          evidenceGrade: 'belegt',
        },
        {
          kind: 'module',
          id: 'mod-m2',
          type: 'mirror',
          catalogId: 'cat-mirror-precision',
          name: 'Planspiegel 2',
          x: 4.6,
          y: 3.5,
          z: 0,
          w: 1.15,
          d: 0.15,
          h: 2.0,
          angle: -45,
          evidenceGrade: 'belegt',
        },
        {
          kind: 'module',
          id: 'mod-desk',
          type: 'puzzle',
          catalogId: 'cat-puzzle-console',
          name: 'Kryptex-Steuerpult',
          x: 1.05,
          y: 1.75,
          z: 0,
          w: 0.9,
          d: 0.65,
          h: 1.15,
          angle: 0,
          evidenceGrade: 'abgeleitet',
        },
        {
          kind: 'module',
          id: 'mod-ghost',
          type: 'projector',
          catalogId: 'cat-peppers-ghost',
          name: 'Pepper’s-Ghost-Vitrine',
          x: 5.45,
          y: 0.85,
          z: 0,
          w: 0.85,
          d: 0.75,
          h: 2.0,
          angle: 0,
          evidenceGrade: 'belegt',
        },
      ],
      obstacles: [
        {
          kind: 'obstacle',
          id: 'obs-1',
          catalogId: 'cat-obstacle-pillar',
          name: 'Tragende Betonsäule',
          x: 5.05,
          y: 2.15,
          z: 0,
          w: 0.65,
          d: 0.65,
          h: 3.0,
          angle: 0,
          evidenceGrade: 'belegt',
        },
      ],
      door: {
        wall: 'south',
        offset: 3.2,
        width: 1.05,
        height: 2.1,
        depth: 0.95,
        panicHardware: true,
      },
      emergencyExit: {
        id: 'exit-r1',
        name: 'Notausgang Nord',
        wall: 'north',
        offset: 3.2,
        width: 1.05,
        height: 2.1,
        clearanceDepth: 1.1,
        illuminatedSign: true,
        failSafeUnlocked: true,
      },
      ray: {
        x: 2.0,
        y: 0.85,
        z: 1.0,
        angle: 90,
        limit: 8,
        check3dZ: false,
        blockByObstacles: true,
      },
      zones: {
        ax: 3.3,
        ay: 3.5,
        bx: 4.6,
        by: 1.6,
        cx: 5.1,
        cy: 2.5,
        r: 0.35,
        count: '2',
      },
      rule: {
        mode: 'sequence',
        order: 'AB',
        req: 2,
      },
      puzzleState: {
        step: 2,
        consecutiveHits: 1,
        attempts: 1,
        active: true,
      },
      idea: { ...PUZZLE_IDEAS_CATALOG[1] },
    },
    {
      id: 'room-2',
      title: 'Raum 2: Sonnentempel-Kammer',
      w: 7.0,
      d: 5.5,
      h: 3.2,
      theme: 'temple',
      modules: [
        {
          kind: 'module',
          id: 'mod-r2-m1',
          type: 'mirror',
          catalogId: 'cat-mirror-precision',
          name: 'Bronzespiegel Ost',
          x: 5.2,
          y: 1.4,
          z: 0,
          w: 1.15,
          d: 0.15,
          h: 2.1,
          angle: 45,
          evidenceGrade: 'belegt',
        },
        {
          kind: 'module',
          id: 'mod-r2-m2',
          type: 'mirror',
          catalogId: 'cat-mirror-precision',
          name: 'Bronzespiegel Süd',
          x: 5.2,
          y: 3.9,
          z: 0,
          w: 1.15,
          d: 0.15,
          h: 2.1,
          angle: -45,
          evidenceGrade: 'belegt',
        },
        {
          kind: 'module',
          id: 'mod-r2-ghost',
          type: 'projector',
          catalogId: 'cat-peppers-ghost',
          name: 'Pepper’s-Ghost-Altar',
          x: 1.3,
          y: 2.8,
          z: 0,
          w: 1.1,
          d: 0.85,
          h: 2.1,
          evidenceGrade: 'belegt',
        },
      ],
      obstacles: [
        {
          kind: 'obstacle',
          id: 'obs-r2-1',
          catalogId: 'cat-obstacle-pillar',
          name: 'Obelisk-Sockel',
          x: 3.4,
          y: 2.6,
          z: 0,
          w: 0.75,
          d: 0.75,
          h: 3.2,
          evidenceGrade: 'belegt',
        },
      ],
      door: {
        wall: 'west',
        offset: 2.7,
        width: 1.05,
        height: 2.1,
        depth: 0.95,
        panicHardware: true,
      },
      emergencyExit: {
        id: 'exit-r2',
        name: 'Notausgang Ost',
        wall: 'east',
        offset: 2.7,
        width: 1.05,
        height: 2.1,
        clearanceDepth: 1.15,
        illuminatedSign: true,
        failSafeUnlocked: true,
      },
      ray: {
        x: 1.2,
        y: 1.4,
        z: 1.1,
        angle: 0,
        limit: 8,
        check3dZ: false,
        blockByObstacles: true,
      },
      zones: {
        ax: 5.2,
        ay: 2.65,
        bx: 2.4,
        by: 3.9,
        cx: 1.5,
        cy: 3.9,
        r: 0.38,
        count: '2',
      },
      rule: {
        mode: 'sequence',
        order: 'AB',
        req: 2,
      },
      puzzleState: {
        step: 0,
        consecutiveHits: 0,
        attempts: 0,
        active: false,
      },
      idea: { ...PUZZLE_IDEAS_CATALOG[0] },
    },
  ];
}

type StudioTab = 'experience' | 'studio' | 'library' | 'safety' | 'world' | 'report';
type ViewMode = 'studio' | 'expert';
type CameraPreset = 'iso' | 'eye' | 'top3d';

interface ScreenBoxHitTarget {
  kind: 'module' | 'obstacle';
  index: number;
  cx: number;
  cy: number;
  radiusPx: number;
}

interface ScreenResizeHandle {
  kind: 'module' | 'obstacle';
  index: number;
  cx: number;
  cy: number;
}

class EscapeWorldStudioApp {
  private startup: StudioPreferences['startup'] = 'start';
  private welcomePage: WelcomePage = 'start';
  private welcomeDialog!: HTMLDialogElement;
  private settingsDraft: StudioPreferences | undefined;
  private workspaceNotice: ((lang: Language) => string) | undefined;
  private visitorNoticeRoomId?: string;
  private lang: Language = 'de';
  private viewMode: ViewMode = 'studio'; // 'studio' (Standard) | 'expert' (CAD & Prüfung)
  private primaryViewport: '3d' | '2d' = '3d'; // '3d' main + '2d' minimap, swappable on click
  private leftPanelOpen = defaultPreferences.leftPanelOpen;
  private rightPanelOpen = defaultPreferences.rightPanelOpen;
  private materialView = false;
  private materialViewport: PremiumRoomViewport | null = null;
  private activeTab: StudioTab = 'studio';
  private catalogQuery = '';
  private catalogFilter: 'all' | CatalogEntry['category'] = 'all';
  private worldRooms: WorldRoom[] = createInitialRooms();
  private activeRoomIdx = 0;
  private history!: RoomHistory;
  private workspaceStatus: 'ready' | 'saved' | 'recovered' | 'unavailable' = 'ready';
  private rangeGesture = false;

  private selectedItem: { kind: 'module' | 'obstacle'; index: number } | null = {
    kind: 'module',
    index: 0,
  };
  private hoveredItem: { kind: 'module' | 'obstacle'; index: number } | null = null;

  private camYawDeg = 36;
  private camPitchFactor = 0.52;
  private camHeightScale = 0.85;
  private camPreset: CameraPreset = 'iso';
  private autoRotate = false;
  private showDoorSwing = true;
  private fireSimulationMode = true;
  private clearanceMargin = PLANNING_CLEARANCE_M;
  private gridSnap = 0.05;

  private hazeIntensity = 75;
  private ambientDarkness = 55;
  private showFlashUntil = 0;

  private pulseDistance = 0;
  private pulsePlaying = false;
  private pulseVisible = false;
  private pulseFrameTime = 0;
  private readonly previewMetersPerSecond = 4;
  private pulsePlaybackRate = 1;

  private eventLog: PuzzleEventLogItem[] = [];
  private vaultEntries: VaultEntry[] = [];
  private variantA: VariantSnapshot | null = null;
  private variantB: VariantSnapshot | null = null;

  private lastPlanning!: PlanningAnalysis;
  private get lastIssues() { return this.lastPlanning.issues; }
  private get lastTrace() { return this.lastPlanning.trace; }
  private get lastZoneInfo() { return this.lastPlanning.zones; }
  private get lastFireAnalysis() { return this.lastPlanning.egress; }
  private experiencePanel = new ExperiencePanel();
  private verifiedPanel = new VerifiedPanel();
  private commissioningPanel = new CommissioningPanel();
  private get doorReleased() { return this.commissioningPanel.doorReleased(this.curRoom, this.lastPlanning); }
  private testSummary = runAllVerificationTests();

  private aiOutputText = '';
  private aiBusy = false;

  private mainCanvas!: HTMLCanvasElement;
  private mainCtx!: CanvasRenderingContext2D;
  private miniCanvas!: HTMLCanvasElement;
  private miniCtx!: CanvasRenderingContext2D;
  private workspaceResizeObserver: ResizeObserver | null = null;

  private screenTargets3D: ScreenBoxHitTarget[] = [];
  private resizeHandles3D: ScreenResizeHandle[] = [];

  private dragState:
    | {
        surface: '2d' | '3d';
        targetType: 'item' | 'zone' | 'orbit' | 'resize';
        kind?: 'module' | 'obstacle';
        index?: number;
        zoneId?: 'A' | 'B' | 'C';
        lastClientX: number;
        lastClientY: number;
        unsnapped?: { x: number; y: number };
      }
    | null = null;

  private xrScene: EscapeWorldXRScene | null = null;
  private xrInitialized = false;
  private xrPeekMode = false;

  constructor(xrScene: EscapeWorldXRScene | null) {
    this.xrScene = xrScene;
    try { this.applyPreferences(readPreferences(window.localStorage)); } catch { /* storage is disabled */ }
    this.loadVaultFromStorage();
    try {
      const snapshot = localStorage.getItem(ACTIVE_PROJECT_KEY);
      if (snapshot) {
        this.worldRooms = restoreProject(snapshot);
        this.workspaceStatus = 'recovered';
      }
    } catch { this.workspaceStatus = 'unavailable'; }
    this.history = new RoomHistory(this.worldRooms);
    this.buildShell();
    this.recomputeCurrentRoom();
    this.renderAllPanels();
    this.startAnimationLoop();
    if (this.startup === 'start') this.showWelcome('start');
  }

  private readCurrentPreferences(): StudioPreferences {
    return {
      lang: this.lang, mode: this.viewMode, view: this.primaryViewport, snap: this.gridSnap,
      startup: this.startup, showEgress: this.fireSimulationMode,
      leftPanelOpen: this.leftPanelOpen, rightPanelOpen: this.rightPanelOpen
    };
  }

  private applyPreferences(preferences: StudioPreferences) {
    this.lang = preferences.lang;
    this.viewMode = preferences.mode;
    this.primaryViewport = preferences.view;
    this.gridSnap = preferences.snap;
    this.startup = preferences.startup;
    this.fireSimulationMode = preferences.showEgress;
    this.leftPanelOpen = preferences.leftPanelOpen;
    this.rightPanelOpen = preferences.rightPanelOpen;
    document.documentElement.lang = preferences.lang;
  }

  private savePreferences() {
    let saved = false;
    try { saved = writePreferences(window.localStorage, this.readCurrentPreferences()); } catch { /* storage is disabled */ }
    if (!saved) this.showNotice(lang => welcomeLabel(lang, 'unsaved'));
  }

  private showNotice(message: ((lang: Language) => string) | undefined, visitorRoomId?: string) {
    this.workspaceNotice = message;
    this.visitorNoticeRoomId = visitorRoomId;
    this.renderNotice();
  }

  private renderNotice() {
    if (this.visitorNoticeRoomId !== undefined && (!this.visitorMode || this.visitorNoticeRoomId !== this.curRoom.id)) {
      this.workspaceNotice = undefined;
      this.visitorNoticeRoomId = undefined;
    }
    const notice = document.getElementById('ux-notice')!;
    notice.hidden = !this.workspaceNotice;
    notice.querySelector('span')!.textContent = this.workspaceNotice?.(this.lang) ?? '';
    notice.querySelector('button')!.setAttribute('aria-label', welcomeLabel(this.lang, 'dismiss'));
  }

  private showWelcome(page: WelcomePage) {
    if (page !== 'settings' || this.welcomePage !== 'settings') this.settingsDraft = undefined;
    this.welcomePage = page;
    const help = page === 'help' ? renderStudioHelp(this.lang) : '';
    const hasStarterRoom = this.worldRooms.some(room => room.id.startsWith(STARTER_ROOM_PREFIX));
    this.welcomeDialog.innerHTML = renderWelcome(this.lang, page, this.settingsDraft ?? this.readCurrentPreferences(), help, hasStarterRoom);
    const canvas = this.welcomeDialog.querySelector('canvas#ux-blueprint') as HTMLCanvasElement | null;
    if (canvas) drawWelcomePlan(canvas);
    if (!this.welcomeDialog.open) this.welcomeDialog.showModal();
    this.welcomeDialog.scrollTop = 0;
    // Leave the phone keyboard closed until the user taps the name field.
    const buildFocus = matchMedia('(pointer: coarse)').matches ? '#ux-dialog-title' : '[name="roomName"]';
    const focusTarget = page === 'start' ? '[data-ux-page="build"]' : page === 'build' ? buildFocus
      : '.ux-dialog-tabs [data-ux-page="' + page + '"]';
    this.welcomeDialog.querySelector<HTMLElement>(focusTarget)?.focus();
  }

  private bindWelcome() {
    this.welcomeDialog = document.getElementById('ux-dialog') as HTMLDialogElement;
    for (const page of ['start', 'help', 'settings'] as const) {
      document.getElementById('ux-' + page)?.addEventListener('click', () => this.showWelcome(page));
    }
    document.getElementById('ux-notice-dismiss')?.addEventListener('click', () => {
      this.showNotice(undefined);
      document.getElementById('btn-world-import')?.focus();
    });
    this.welcomeDialog.addEventListener('close', () => { this.settingsDraft = undefined; });
    this.welcomeDialog.addEventListener('click', event => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (!button) return;
      const { uxPage, uxLang, uxAction } = button.dataset;
      if ('uxClose' in button.dataset) this.welcomeDialog.close();
      if (uxPage) this.showWelcome(uxPage as WelcomePage);
      if (uxLang === 'de' || uxLang === 'en') {
        this.lang = uxLang;
        document.documentElement.lang = uxLang;
        this.savePreferences();
        this.renderAllPanels();
        this.showWelcome('start');
        this.welcomeDialog.querySelector<HTMLButtonElement>('[data-ux-lang="' + uxLang + '"]')?.focus();
      }
      if ('uxReset' in button.dataset) {
        this.settingsDraft = { ...defaultPreferences };
        this.showWelcome('settings');
        this.welcomeDialog.querySelector<HTMLElement>('[data-ux-reset]')?.focus();
      }
      if ('uxTemplates' in button.dataset) {
        const title = this.welcomeDialog.querySelector<HTMLElement>('#ux-example-title');
        title?.focus();
        title?.scrollIntoView({ block: 'nearest' });
      }
      if (uxAction) this.runWelcomeAction(uxAction as WelcomeAction);
    });
    this.welcomeDialog.addEventListener('submit', event => {
      event.preventDefault();
      if (!(event.target instanceof HTMLFormElement)) return;
      if (event.target.id === 'ux-build-room') {
        this.buildStarterRoom(event.target);
        return;
      }
      if (event.target.id !== 'ux-preferences') return;
      if (this.simplePlay) this.switchStudioMode('studio');
      this.applyPreferences(preferencesFromForm(event.target));
      this.savePreferences();
      this.welcomeDialog.close();
      this.renderAllPanels();
      document.getElementById('ux-settings')?.focus();
    });
  }

  private buildStarterRoom(form: HTMLFormElement) {
    const error = form.querySelector<HTMLElement>('#ux-build-error')!;
    const showError = (key: 'roomLimit' | 'invalidName' | 'buildFailed') => {
      error.textContent = welcomeLabel(this.lang, key);
      error.hidden = false;
    };
    if (this.worldRooms.length >= 20) return showError('roomLimit');
    const fields = new FormData(form);
    const title = String(fields.get('roomName') ?? '').trim() || welcomeLabel(this.lang, 'sampleName');
    if (/[<>"'\x60\u0000-\u001f\u007f]/.test(title)) {
      form.querySelector<HTMLInputElement>('[name="roomName"]')?.focus();
      return showError('invalidName');
    }
    const theme = fields.get('roomTheme') === 'observatory' ? 'observatory' : 'lab';
    const large = fields.get('roomSize') === 'large';
    const result = solveExperience({
      title, theme, w: large ? 9 : 8, d: large ? 7 : 6, h: 3, maxPowerW: 60,
      moduleIds: fields.has('workbench') ? [...referenceModuleIds, 'workbench'] : referenceModuleIds
    });
    if (!result.ok) return showError('buildFailed');

    const room = result.room;
    room.id = STARTER_ROOM_PREFIX + crypto.randomUUID();
    this.addExperienceRoom(room);
    this.welcomeDialog.close();
    this.startSimplePlay();
  }

  private addExperienceRoom(room: WorldRoom) {
    if (this.worldRooms.length >= 20) throw new Error('Projects can contain up to 20 rooms.');
    captureProject([...this.worldRooms, room]);
    this.worldRooms.push(room);
    this.activeRoomIdx = this.worldRooms.length - 1;
    this.selectedItem = room.modules.length ? { kind: 'module', index: 0 } : null;
    this.eventLog = [];
    this.activeTab = 'studio';
    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  private startSimplePlay() {
    this.simplePlay = true;
    this.simplePlaySolved = false;
    this.curRoom.puzzleState = { attempts: 0, active: false };
    this.selectedItem = null;
    this.pulsePlaying = false;
    this.pulseVisible = false;
    this.pulseDistance = 0;
    this.eventLog = [];
    this.recomputeCurrentRoom();
    this.showNotice(undefined);
    this.switchStudioMode('visitor');
    if (this.materialView) document.getElementById('simple-play-action')?.focus();
  }

  private runWelcomeAction(action: WelcomeAction) {
    this.welcomeDialog.close();
    if (action === 'replay') {
      const index = this.worldRooms.findLastIndex(room => room.id.startsWith(STARTER_ROOM_PREFIX));
      if (index === -1) return;
      this.activeRoomIdx = index;
      this.startSimplePlay();
      return;
    }
    if (action === 'open') {
      document.getElementById('btn-world-import')?.click();
      return;
    }
    if (action === 'manual') {
      this.switchStudioMode('studio');
      document.getElementById('btn-mode-studio')?.focus();
      return;
    }
    if (action === 'gemini') {
      if (this.visitorMode) this.switchStudioMode('studio');
      this.activeTab = 'experience';
      this.leftPanelOpen = true;
      this.renderAllPanels();
      document.getElementById('exp-brief')?.focus();
      return;
    }
    if (this.worldRooms.length >= 20) {
      this.showNotice(lang => lang === 'de'
        ? 'Das Projekt enthält bereits 20 Räume. Schaffe Platz oder öffne ein anderes Projekt, um ein Beispiel hinzuzufügen.'
        : 'This project already contains 20 rooms. Free up space or open another project to add an example.');
      return;
    }
    const observatory = action === 'observatory' || action === 'try';
    const sample = action === 'optics' ? opticalExample : observatory ? observatoryExample : undefined;
    const room = sample ? parseWorldFile(JSON.stringify(sample))[0] : createInitialRooms()[0];
    room.id = 'sample-' + crypto.randomUUID();
    if (observatory) {
      if (this.lang === 'de') {
        room.title = 'Die Meridian-Sternwarte';
        for (const item of [...room.modules, ...room.obstacles]) {
          const entry = CATALOG_ITEMS.find(entry => entry.catalogId === item.catalogId);
          if (entry) item.name = entry.nameDe;
        }
        room.emergencyExit.name = 'Nordausgang';
      }
    } else if (action === 'optics') {
      room.title = this.lang === 'de' ? 'Beispiel: Spiegel und Detektoren' : 'Example: Mirrors and detectors';
      if (this.lang === 'de') {
        room.modules[0].name = 'M1 Planspiegel';
        room.emergencyExit.name = 'Notausgang Nord';
      }
    } else {
      const de = this.lang === 'de';
      room.title = de ? 'Beispiel: Schalter und Relais' : 'Example: Switches and relay';
      room.modules = [];
      room.obstacles = [];
      room.commissioningCircuit = {
        nodes: [
          { id: 'switch-a', kind: 'switch', label: de ? 'Schalter A' : 'Switch A' },
          { id: 'switch-b', kind: 'switch', label: de ? 'Schalter B' : 'Switch B' },
          { id: 'relay', kind: 'relay', mode: 'all', label: de ? 'UND-Relais' : 'AND relay' },
          { id: 'status', kind: 'indicator', label: de ? 'Statusleuchte' : 'Status light' }
        ],
        edges: [
          { from: 'switch-a', to: 'relay' }, { from: 'switch-b', to: 'relay' },
          { from: 'relay', to: 'status' }
        ]
      };
    }
    this.worldRooms.push(room);
    this.activeRoomIdx = this.worldRooms.length - 1;
    this.selectedItem = action === 'optics' ? { kind: 'module', index: 0 } : null;
    this.eventLog = [];
    this.activeTab = 'studio';
    this.recomputeCurrentRoom();
    this.renderAllPanels();
    if (action === 'try') {
      this.startSimplePlay();
      return;
    }
    if (this.simplePlay) this.switchStudioMode('studio');
    if (action === 'observatory') {
      this.switchStudioMode('visitor');
      this.showNotice(lang => lang === 'de' ? room.idea.textDe : room.idea.textEn, room.id);
    }
    document.getElementById(action === 'circuit' ? 'btn-jump-circuit' : 'btn-hdr-pulse')?.focus();
    if (action === 'circuit') document.getElementById('btn-jump-circuit')?.click();
  }

  private get curRoom(): WorldRoom {
    return this.worldRooms[this.activeRoomIdx] || this.worldRooms[0];
  }

  private snap(val: number): number {
    if (this.gridSnap > 0) {
      return Math.round(val / this.gridSnap) * this.gridSnap;
    }
    return val;
  }

  private loadVaultFromStorage() {
    try {
      const raw = localStorage.getItem(VAULT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.vaultEntries = parsed;
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    const r0 = this.worldRooms[0];
    this.vaultEntries = [
      {
        id: 'vault-seed-1',
        createdAt: '2026-11-14',
        title: 'Quanten-Vorhalle (Z-Periskop · Wegmodell)',
        rating: 5,
        notes: 'Verifiziertes Start-Layout mit 2 Planspiegeln, Betonsäule und freiem Nord-Notausgang.',
        idea: { ...r0.idea },
        theme: r0.theme,
        room: { w: r0.w, d: r0.d, h: r0.h },
        modules: JSON.parse(JSON.stringify(r0.modules)),
        obstacles: JSON.parse(JSON.stringify(r0.obstacles)),
        door: { ...r0.door },
        emergencyExit: { ...r0.emergencyExit },
        ray: { ...r0.ray },
        zones: { ...r0.zones },
        rule: { ...r0.rule },
        verificationPassed: true,
      },
    ];
  }

  private saveVaultToStorage() {
    try {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(this.vaultEntries));
    } catch {
      // ignore
    }
  }

  private updateWorkspaceToolbar() {
    const undo = document.getElementById('btn-project-undo') as HTMLButtonElement;
    const redo = document.getElementById('btn-project-redo') as HTMLButtonElement;
    const status = document.getElementById('project-status')!;
    const de = this.lang === 'de';
    undo.disabled = !this.history.canUndo;
    redo.disabled = !this.history.canRedo;
    undo.title = de ? 'Rückgängig (Strg+Z)' : 'Undo (Ctrl+Z)';
    undo.setAttribute('aria-label', undo.title);
    redo.title = de ? 'Wiederholen (Strg+Umschalt+Z)' : 'Redo (Ctrl+Shift+Z)';
    redo.setAttribute('aria-label', redo.title);
    document.getElementById('btn-jump-circuit')!.textContent = de ? 'Schaltung' : 'Circuit';
    const labels = {
      ready: de ? 'Lokal' : 'Local',
      recovered: de ? 'Wiederhergestellt' : 'Restored',
      saved: de ? 'Lokal gespeichert' : 'Saved locally',
      unavailable: de ? 'Lokale Sicherung nicht möglich' : 'Local save unavailable'
    };
    status.textContent = labels[this.workspaceStatus];
    status.dataset.status = this.workspaceStatus;
    status.title = this.workspaceStatus === 'unavailable'
      ? de ? 'Exportiere eine Projektdatei, um deinen Entwurf zu sichern.' : 'Export a project file to save your work.'
      : '';
  }

  private persistWorkspace() {
    try {
      localStorage.setItem(ACTIVE_PROJECT_KEY, captureProject(this.worldRooms));
      this.workspaceStatus = 'saved';
    } catch {
      // Preserve the last valid recovery copy if the working model or storage is unavailable.
      this.workspaceStatus = 'unavailable';
    }
    this.updateWorkspaceToolbar();
  }

  private recordWorkspace() {
    if (!this.dragState && this.history.capture(this.worldRooms)) this.persistWorkspace();
  }

  private openWorkspace(rooms: WorldRoom[]) {
    this.worldRooms = rooms;
    this.activeRoomIdx = 0;
    this.selectedItem = null;
    this.eventLog = [];
    this.recomputeCurrentRoom();
    if (this.simplePlay) this.switchStudioMode('studio');
    else this.renderAllPanels();
  }

  private replayWorkspace(direction: 'undo' | 'redo') {
    const roomId = this.curRoom.id;
    const itemId = this.getSelectedStudioItem()?.id;
    const restored = this.history[direction]();
    if (!restored) return;
    this.worldRooms = restored;
    this.activeRoomIdx = Math.max(0, restored.findIndex(room => room.id === roomId));
    const moduleIndex = this.curRoom.modules.findIndex(item => item.id === itemId);
    const obstacleIndex = this.curRoom.obstacles.findIndex(item => item.id === itemId);
    this.selectedItem = moduleIndex >= 0 ? { kind: 'module', index: moduleIndex }
      : obstacleIndex >= 0 ? { kind: 'obstacle', index: obstacleIndex } : null;
    this.eventLog = [];
    this.persistWorkspace();
    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  private recomputeCurrentRoom() {
    const r = this.curRoom;
    this.lastPlanning = analyzeRoom(r, r.clearanceMargin ?? this.clearanceMargin);
    this.recordWorkspace();

    if (this.xrScene && this.xrInitialized) {
      this.xrScene.syncRoomState(
        r,
        this.lastIssues,
        this.lastTrace,
        this.lastZoneInfo,
        this.lastFireAnalysis
      );
    }
  }

  private buildShell() {
    const mount = document.getElementById('studio-overlay');
    if (!mount) return;

    mount.innerHTML = `
      <!-- Single Clean Unified Top-Bar -->
      <header class="studio-topbar">
        <div class="topbar-left">
          <div class="brand-mark">EW</div>
          <div class="brand-text-wrap">
            <div class="brand-title" id="hdr-title">Escape World · Architekturstudio</div>
            <div class="brand-subtitle" id="hdr-sub">3D-Raum · Strahlenoptik · Fluchtwege</div>
          </div>

          <div class="divider-v"></div>

          <!-- Prominent Studio-Mode vs Expert-Mode Switcher -->
          <div class="mode-pill-switch" role="group" aria-label="Darstellungsmodus">
            <button type="button" class="mode-pill-btn active" data-viewmode="studio" id="btn-mode-studio">
              🎬 Studio-Modus
            </button>
            <button type="button" class="mode-pill-btn" data-viewmode="expert" id="btn-mode-expert">
              Engineering Studio
            </button>
            <button type="button" class="mode-pill-btn" data-viewmode="visitor" id="btn-mode-visitor">Erlebniswelt</button>
          </div>
        </div>

        <!-- Center Navigation Tabs -->
        <nav class="nav-tabs" id="main-nav-tabs" aria-label="Studio Navigation">
          <button type="button" class="nav-tab-btn" data-tab="experience" id="tab-btn-experience"></button>
          <button type="button" class="nav-tab-btn active" data-tab="studio" id="tab-btn-studio"></button>
          <button type="button" class="nav-tab-btn" data-tab="library" id="tab-btn-library"></button>
          <button type="button" class="nav-tab-btn" data-tab="safety" id="tab-btn-safety"></button>
          <button type="button" class="nav-tab-btn" data-tab="world" id="tab-btn-world"></button>
          <button type="button" class="nav-tab-btn" data-tab="report" id="tab-btn-report"></button>
        </nav>

        <!-- Right Compact Actions -->
        <div class="topbar-right">
          <button type="button" class="btn btn-subtle-accent btn-sm" id="btn-hdr-random">🎲 Zufalls-Raum</button>
          <button type="button" class="btn btn-success btn-sm" id="btn-hdr-pulse">⚡ Testimpuls</button>
          <div class="divider-v"></div>
          <button type="button" class="btn btn-sm" id="btn-world-import" title="JSON laden">📂</button>
          <button type="button" class="btn btn-sm" id="btn-world-export" title="Welt-JSON exportieren">💾</button>
          <button type="button" class="btn btn-sm" id="btn-hdr-xr" title="WebXR 3D-Ansicht">🥽 XR</button>
          <div class="lang-switch" role="group" aria-label="Language Switch">
            <button type="button" class="lang-btn active" data-lang="de" id="lang-btn-de">DE</button>
            <button type="button" class="lang-btn" data-lang="en" id="lang-btn-en">EN</button>
          </div>
        </div>
      </header>

      <div class="workspace-tools" role="group" aria-label="CAD workspace tools">
        <button type="button" class="btn btn-xs" id="btn-view-2d" aria-pressed="false">2D</button>
        <button type="button" class="btn btn-xs" id="btn-view-3d" aria-pressed="true">3D</button>
        <button type="button" class="btn btn-xs btn-live-preview" id="btn-material-view" aria-pressed="false">✨ Echtzeit</button>
        <span class="workspace-tool-divider" aria-hidden="true"></span>
        <button type="button" class="btn btn-xs" id="btn-toggle-left-panel" aria-controls="sidebar-left" aria-expanded="true">◂</button>
        <button type="button" class="btn btn-xs" id="btn-toggle-right-panel" aria-controls="sidebar-right" aria-expanded="true">▸</button>
        <label for="cad-snap" id="cad-snap-label">Raster</label>
        <select id="cad-snap">
          <option value="0.01">10 mm</option>
          <option value="0.05" selected>50 mm</option>
          <option value="0.1">100 mm</option>
          <option value="0">—</option>
        </select>
        <span class="divider-v" aria-hidden="true"></span>
        <button type="button" class="btn btn-xs" id="btn-project-undo">↶</button>
        <button type="button" class="btn btn-xs" id="btn-project-redo">↷</button>
        <button type="button" class="btn btn-xs" id="btn-jump-circuit">Schaltung</button>
        <div class="visitor-walk" id="visitor-walk" hidden>
          <button type="button" class="btn" data-walk="forward">↑</button>
          <button type="button" class="btn" data-walk="left">←</button>
          <button type="button" class="btn" data-walk="back">↓</button>
          <button type="button" class="btn" data-walk="right">→</button>
          <button type="button" class="btn" id="visitor-face-door"></button>
        </div>
        <span id="project-status" role="status"></span>
        <div class="ux-workspace-actions">
          <button type="button" class="btn btn-xs" id="ux-start"></button>
          <button type="button" class="btn btn-xs" id="ux-help"></button>
          <button type="button" class="btn btn-xs" id="ux-settings"></button>
        </div>
      </div>

      <!-- Main 3-Column Studio Workspace -->
      <main class="studio-workspace" id="studio-workspace">
        <!-- Left Sidebar -->
        <aside class="sidebar-left" id="sidebar-left"></aside>

        <!-- Center Stage: 100% Full-Height Main Viewport + Floating 268x204 Minimap -->
        <section class="center-stage">
          <div id="experience-stage" hidden></div>
          <div class="main-viewport-container" id="main-viewport-box">
            <!-- Floating Top Status Pills -->
            <div class="viewport-hud-top">
              <!-- Left Pill Group: Room Selector + Signal Status -->
              <div class="hud-pill-group">
                <div class="hud-pill" style="padding:3px 6px 3px 10px;">
                  <span style="color:var(--muted);font-size:11px;" id="lbl-hud-room">Raum:</span>
                  <select id="sel-hud-room" style="background:transparent;border:none;color:#fff;font-weight:600;padding:2px 4px;width:auto;font-size:11.5px;cursor:pointer;"></select>
                  <button type="button" class="btn btn-xs" id="btn-hud-add-room" title="Folgeraum anfügen">＋</button>
                </div>
                <div class="hud-pill" id="hud-signal-pill">
                  <span>⚪ Signal bereit</span>
                </div>
              </div>

              <!-- Right Pill Group: Compact Fire-Safety Pill + Quick Camera Presets -->
              <div class="hud-pill-group">
                <div class="hud-pill status-safe" id="hud-safety-pill">
                  <span id="hud-safety-text">🟢 Wege im Modell erreichbar</span>
                  <button type="button" class="btn btn-xs btn-success" id="btn-hud-auto-opt" style="display:none;">Auto-Optimieren</button>
                </div>
                <div class="hud-pill" style="padding:3px 6px;">
                  <button type="button" class="btn btn-xs" id="btn-cam-rot" title="Ansicht +15° drehen">↻ +15°</button>
                  <button type="button" class="btn btn-xs" id="btn-cam-auto" title="Kamera-Orbit">▶ Orbit</button>
                  <button type="button" class="btn btn-xs" id="btn-cam-eye" title="Spieler-Sicht (Augenhöhe vom Steuerpult)">👁️ Spieler-Sicht</button>
                  <button type="button" class="btn btn-xs" id="btn-cam-top3d" title="Steile 3D-Vogelperspektive (Top-Down 3D)">📐 Top-Down 3D</button>
                  <button type="button" class="btn btn-xs" id="btn-fire-toggle" title="Fluchtweg-Linien ein/aus">🚒 Wege</button>
                </div>
              </div>
            </div>

            <!-- Main Full-Height Canvas -->
            <canvas id="canvas-main" width="1100" height="780"></canvas>
            <canvas id="canvas-material" class="material-preview-canvas" width="1100" height="780" tabindex="0" aria-label="Echtzeit-Materialansicht" hidden></canvas>
            <section id="simple-play" class="simple-play" aria-labelledby="simple-play-room" hidden>
              <h2 id="simple-play-room"></h2>
              <p id="simple-play-step" aria-live="polite"></p>
              <div class="simple-play-buttons">
                <button type="button" class="btn btn-primary" id="simple-play-action"></button>
                <button type="button" class="btn" id="simple-play-edit"></button>
                <button type="button" class="btn" id="simple-play-home"></button>
              </div>
            </section>
            <div id="material-preview-meta" class="material-preview-meta" hidden aria-live="polite">
              <strong id="material-preview-mode-label">LIVE PBR</strong>
              <span id="material-preview-model-note">Solver-Strahlbahn · visuelle Materialschätzung</span>
            </div>

            <!-- Floating Interactive Minimap (Bottom-Right) -->
            <div class="minimap-card" id="minimap-card">
              <div class="minimap-header" id="minimap-swap-header" title="Klicken, um 2D- und 3D-Ansicht im Hauptfenster zu tauschen">
                <span id="minimap-title">🗺️ 2D-Draufsicht (Minimap)</span>
                <span id="minimap-swap-label" style="color:#60A5FA;font-size:10px;">⇄ Vollbild</span>
              </div>
              <div class="minimap-body">
                <canvas id="canvas-mini" width="268" height="176"></canvas>
              </div>
            </div>

            <details id="pulse-timeline" class="pulse-timeline">
              <summary>Impulsverlauf / Pulse timeline</summary>
              <div class="pulse-controls">
                <button type="button" id="pulse-playback">▶ / ⏸</button>
                <button type="button" id="pulse-restart"></button>
                <label><span id="pulse-rate-label"></span>
                  <select id="pulse-rate">
                    <option value="1">1×</option>
                    <option value="2">2×</option>
                    <option value="5">5×</option>
                    <option value="10">10×</option>
                  </select>
                </label>
              </div>
              <div class="pulse-controls">
                <input id="pulse-seek" type="range" min="0" max="0" step="0.01" value="0"
                  aria-label="Vorschauzeit / Preview time">
                <output id="pulse-preview-time" for="pulse-seek">0.00 s</output>
              </div>
              <ol id="pulse-events"></ol>
            </details>
            <!-- Subtle Single-Line Help Hint at Bottom Edge -->
            <div class="viewport-footer-hint">
              <span id="footer-help-text">
                Maus ziehen: 3D-Kamera / Objekt verschieben · Eck-Punkte ziehen: Größe skalieren · Mausrad / R: Drehen · Minimap (⇄): 2D/3D tauschen
              </span>
              <span class="mono" id="lbl-pulse-dist" style="color:var(--text-secondary);">Laser-Impuls: 0.00 m</span>
            </div>
          </div>
        </section>

        <!-- Right Sidebar -->
        <aside class="sidebar-right" id="sidebar-right"></aside>
      </main>

      <dialog class="ux-dialog" id="ux-dialog" aria-labelledby="ux-dialog-title"></dialog>
      <div class="ux-notice" id="ux-notice" hidden>
        <span role="alert"></span>
        <button class="ux-close" type="button" id="ux-notice-dismiss">×</button>
      </div>

      <!-- Hidden File Input for JSON Import -->
      <input type="file" id="json-file-input" accept=".json,application/json" style="display:none;" />
    `;

    this.mainCanvas = document.getElementById('canvas-main') as HTMLCanvasElement;
    this.mainCtx = this.mainCanvas.getContext('2d')!;
    this.miniCanvas = document.getElementById('canvas-mini') as HTMLCanvasElement;
    this.miniCtx = this.miniCanvas.getContext('2d')!;

    this.setupResponsiveCanvases();
    this.bindGlobalEvents();
    this.bindWelcome();
    document.getElementById('simple-play-action')?.addEventListener('click', () => {
      if (!this.doorReleased) {
        this.triggerTestPulse();
        return;
      }
      this.materialViewport?.facePuzzleDoor();
      for (let step = 0; step < 5 && !this.simplePlaySolved; step++) this.materialViewport?.walkVisitor(0.3, 0);
    });
    document.getElementById('simple-play-edit')?.addEventListener('click', () => {
      this.switchStudioMode('studio');
      this.catalogFilter = 'furniture';
      document.getElementById('tab-btn-library')?.click();
      document.querySelector<HTMLElement>('[data-cat-filter="furniture"]')?.focus();
    });
    document.getElementById('simple-play-home')?.addEventListener('click', () => this.showWelcome('start'));
  }

  private setupResponsiveCanvases() {
    const resize = () => {
      const box = document.getElementById('main-viewport-box');
      if (box && this.mainCanvas) {
        const rect = box.getBoundingClientRect();
        if (rect.width > 100 && rect.height > 100) {
          this.mainCanvas.width = Math.round(rect.width);
          this.mainCanvas.height = Math.round(rect.height);
        }
      }
      const miniBody = this.miniCanvas?.parentElement;
      if (miniBody && this.miniCanvas) {
        const mRect = miniBody.getBoundingClientRect();
        if (mRect.width > 50 && mRect.height > 50) {
          this.miniCanvas.width = Math.round(mRect.width);
          this.miniCanvas.height = Math.round(mRect.height);
        }
      }
    };
    window.addEventListener('resize', resize);
    const viewport = document.getElementById('main-viewport-box');
    if (viewport) {
      this.workspaceResizeObserver = new ResizeObserver(() => {
        resize();
        this.materialViewport?.resize();
      });
      this.workspaceResizeObserver.observe(viewport);
    }
    setTimeout(resize, 30);
  }

  private setCameraPreset(preset: CameraPreset) {
    this.camPreset = preset;
    if (preset === 'eye') {
      this.camYawDeg = 22;
      this.camPitchFactor = 0.24;
      this.camHeightScale = 1.05;
    } else if (preset === 'top3d') {
      this.camYawDeg = 0;
      this.camPitchFactor = 0.86;
      this.camHeightScale = 0.36;
    } else {
      this.camYawDeg = 36;
      this.camPitchFactor = 0.52;
      this.camHeightScale = 0.85;
    }
    document.getElementById('btn-cam-eye')?.classList.toggle('btn-primary', this.camPreset === 'eye');
    document.getElementById('btn-cam-top3d')?.classList.toggle('btn-primary', this.camPreset === 'top3d');
  }

  private bindGlobalEvents() {
    document.querySelectorAll<HTMLButtonElement>('.mode-pill-btn').forEach(button => {
      button.addEventListener('click', () => {
        const mode = button.dataset.viewmode;
        if (mode === 'visitor' && this.curRoom.id.startsWith(STARTER_ROOM_PREFIX)) this.startSimplePlay();
        else if (mode === 'studio' || mode === 'expert' || mode === 'visitor') this.switchStudioMode(mode);
      });
    });

    const walk = { forward: [0.3, 0], left: [0, -0.3], back: [-0.3, 0], right: [0, 0.3] } as const;
    document.getElementById('visitor-face-door')?.addEventListener('click', () => this.materialViewport?.facePuzzleDoor());
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-walk]')) {
      const direction = walk[button.dataset.walk as keyof typeof walk];
      button.addEventListener('click', () => this.materialViewport?.walkVisitor(direction[0], direction[1]));
    }

    // Navigation Tabs
    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = (btn as HTMLElement).dataset.tab as StudioTab;
        if (tab) {
          this.activeTab = tab;
          if (tab !== 'studio') this.leftPanelOpen = true;
          this.renderAllPanels();
        }
      });
    });

    // Language Switcher (DE / EN)
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const l = (btn as HTMLElement).dataset.lang as Language;
        if (l === 'de' || l === 'en') {
          this.lang = l;
          document.documentElement.lang = l;
          this.savePreferences();
          this.renderAllPanels();
        }
      });
    });

    // Topbar Actions
    document.getElementById('btn-hdr-random')?.addEventListener('click', () => {
      this.generateRandomRoomAndPuzzle();
    });
    document.getElementById('btn-hdr-pulse')?.addEventListener('click', () => {
      this.triggerTestPulse();
    });
    document.getElementById('btn-hdr-xr')?.addEventListener('click', () => {
      this.xrPeekMode = !this.xrPeekMode;
      const overlay = document.getElementById('studio-overlay');
      overlay?.classList.toggle('xr-peek-mode', this.xrPeekMode);
      document.body.classList.toggle('xr-peek-active', this.xrPeekMode);

      if (this.xrPeekMode && !this.xrInitialized && this.xrScene) {
        this.xrInitialized = true;
        try {
          const options = new xb.Options();
          // XRBlocks' default desktop environments fetch scene models from a
          // CDN. Keep the simulator backdrop local; EscapeWorldXRScene supplies
          // the designed room content above this empty environment.
          options.simulator.environments = [{
            name: 'EscapeWorld Studio',
            manifestPath: `data:application/json,${encodeURIComponent(JSON.stringify({
              name: 'EscapeWorld Studio',
              objects: [],
            }))}`,
          }];
          options.setAppTitle(t(this.lang, 'appTitle'));
          xb.add(this.xrScene);
          void xb.init(options);
          this.recomputeCurrentRoom();
        } catch (err) {
          console.warn('XR initialization warning:', err);
        }
      }
    });

    // HUD Room Selector & Add Room
    document.getElementById('sel-hud-room')?.addEventListener('change', (e) => {
      const idx = Number((e.target as HTMLSelectElement).value);
      if (Number.isInteger(idx) && idx >= 0 && idx < this.worldRooms.length) {
        this.activeRoomIdx = idx;
        this.selectedItem =
          this.curRoom.modules.length > 0 ? { kind: 'module', index: 0 } : null;
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });

    document.getElementById('btn-hud-add-room')?.addEventListener('click', () => {
      this.appendNextRoom();
    });

    document.getElementById('btn-hud-auto-opt')?.addEventListener('click', () => {
      this.runAutoOptimizeFireSafety();
    });

    // JSON Import & Export
    document.getElementById('btn-world-import')?.addEventListener('click', () => {
      (document.getElementById('json-file-input') as HTMLInputElement)?.click();
    });

    for (const view of ['2d', '3d'] as const) {
      document.getElementById('btn-view-' + view)?.addEventListener('click', () => {
        if (this.materialView) this.setMaterialView(false);
        this.primaryViewport = view;
        this.savePreferences();
        this.renderViewportHeaders();
      });
    }
    document.getElementById('btn-material-view')?.addEventListener('click', () => {
      this.setMaterialView(!this.materialView);
    });
    document.getElementById('btn-toggle-left-panel')?.addEventListener('click', () => {
      this.leftPanelOpen = !this.leftPanelOpen;
      this.applyWorkspacePanels();
      this.savePreferences();
    });
    document.getElementById('btn-toggle-right-panel')?.addEventListener('click', () => {
      this.rightPanelOpen = !this.rightPanelOpen;
      this.applyWorkspacePanels();
      this.savePreferences();
    });
    document.getElementById('cad-snap')?.addEventListener('change', event => {
      this.gridSnap = Number((event.target as HTMLSelectElement).value);
      this.savePreferences();
    });
    document.getElementById('btn-jump-circuit')?.addEventListener('click', () => {
      this.activeTab = 'report';
      this.renderAllPanels();
      document.querySelector<HTMLElement>('#commissioning-editor [data-cp-stage]')?.focus({ preventScroll: true });
      document.getElementById('commissioning-editor')?.scrollIntoView({ block: 'start' });
    });
    document.getElementById('btn-project-undo')?.addEventListener('click', () => this.replayWorkspace('undo'));
    document.getElementById('btn-project-redo')?.addEventListener('click', () => this.replayWorkspace('redo'));
    window.addEventListener('pointerdown', event => {
      if (this.rangeGesture || !(event.target instanceof HTMLInputElement) || event.target.type !== 'range') return;
      this.rangeGesture = true;
      this.history.beginGesture();
    });
    const finishRange = () => {
      if (!this.rangeGesture) return;
      this.rangeGesture = false;
      if (this.history.endGesture(this.worldRooms)) this.persistWorkspace();
    };
    window.addEventListener('pointerup', finishRange);
    window.addEventListener('pointercancel', finishRange);
    window.addEventListener('blur', finishRange);
    document.getElementById('btn-world-export')?.addEventListener('click', () => {
      this.exportWorldJson();
    });

    const fileInput = document.getElementById('json-file-input') as HTMLInputElement;
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      fileInput.value = '';
      if (file.size > MAX_WORLD_FILE_BYTES) {
        this.showNotice(lang => lang === 'de'
          ? 'Die Datei ist größer als 2 MB. Öffne einen kleineren EscapeWorld-JSON-Export.'
          : 'This file exceeds 2 MB. Open a smaller EscapeWorld JSON export.');
        return;
      }
      try {
        const rooms = parseWorldFile(await file.text());
        this.showNotice(undefined);
        this.openWorkspace(rooms);
      } catch {
        this.showNotice(lang => lang === 'de'
          ? 'Die Projektdatei ist ungültig oder wird nicht unterstützt. Wähle einen EscapeWorld-JSON-Export im Format 2.5.0 oder MVP 1.6. Dein aktueller Entwurf ist weiterhin geöffnet.'
          : 'The project file is invalid or unsupported. Choose an EscapeWorld JSON export in format 2.5.0 or MVP 1.6. Your current design is still open.');
      }
    });

    // Camera & Viewport Controls
    document.getElementById('btn-cam-rot')?.addEventListener('click', () => {
      if (this.materialView) this.materialViewport?.rotateCamera(15);
      else this.camYawDeg = (this.camYawDeg + 15) % 360;
    });
    document.getElementById('btn-cam-auto')?.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      this.materialViewport?.setAutoRotate(this.materialView && this.autoRotate);
      const b = document.getElementById('btn-cam-auto');
      if (b) b.textContent = this.autoRotate ? '⏸ Orbit' : '▶ Orbit';
    });
    document.getElementById('btn-cam-eye')?.addEventListener('click', () => {
      if (this.materialView) {
        this.materialViewport?.setVisitorPerspective(true);
      } else {
        this.setCameraPreset(this.camPreset === 'eye' ? 'iso' : 'eye');
      }
      this.updateCameraButtonLabels();
    });
    document.getElementById('btn-cam-top3d')?.addEventListener('click', () => {
      if (this.materialView) {
        this.materialViewport?.setArchitecturalPerspective();
      } else {
        this.setCameraPreset(this.camPreset === 'top3d' ? 'iso' : 'top3d');
      }
      this.updateCameraButtonLabels();
    });
    document.getElementById('btn-fire-toggle')?.addEventListener('click', () => {
      this.fireSimulationMode = !this.fireSimulationMode;
      this.savePreferences();
      this.renderAllPanels();
    });

    // Swap 2D and 3D between Main Viewport and Minimap
    document.getElementById('minimap-swap-header')?.addEventListener('click', () => {
      const next = this.primaryViewport === '3d' ? '2d' : '3d';
      if (next === '2d' && this.materialView) this.setMaterialView(false);
      this.primaryViewport = next;
      this.savePreferences();
      this.renderViewportHeaders();
    });

    // HTML5 Drag & Drop from Library onto Main Viewport
    const vpBox = document.getElementById('main-viewport-box');
    if (vpBox) {
      vpBox.addEventListener('dragover', (e) => {
        e.preventDefault();
        vpBox.classList.add('drop-hover');
      });
      vpBox.addEventListener('dragleave', () => {
        vpBox.classList.remove('drop-hover');
      });
      vpBox.addEventListener('drop', (e) => {
        e.preventDefault();
        vpBox.classList.remove('drop-hover');
        const catId = e.dataTransfer?.getData('text/plain');
        if (!catId) return;
        const entry = CATALOG_ITEMS.find((c) => c.catalogId === catId);
        if (!entry) return;

        if (this.materialView) {
          const point = this.materialViewport?.floorAt(e.clientX, e.clientY);
          if (point) this.placeCatalogEntryInRoom(entry, this.snap(point.x), this.snap(point.y));
        } else if (this.primaryViewport === '2d') {
          const rect = this.mainCanvas.getBoundingClientRect();
          const cx = ((e.clientX - rect.left) / rect.width) * this.mainCanvas.width;
          const cy = ((e.clientY - rect.top) / rect.height) * this.mainCanvas.height;
          const worldPt = this.canvas2DToWorld(this.mainCanvas, cx, cy);
          this.placeCatalogEntryInRoom(entry, worldPt.x, worldPt.y);
        } else {
          const rect = this.mainCanvas.getBoundingClientRect();
          const point = this.projection3D(this.mainCanvas, false).unprojectFloor(
            (e.clientX - rect.left) * this.mainCanvas.width / rect.width,
            (e.clientY - rect.top) * this.mainCanvas.height / rect.height
          );
          this.placeCatalogEntryInRoom(entry, this.snap(point.x), this.snap(point.y));
        }
      });
    }

    // Bind Mouse & Wheel Interactions for both Main Canvas and Minimap Canvas
    this.bindCanvasPointerEvents(this.mainCanvas, () => this.primaryViewport);
    this.bindCanvasPointerEvents(this.miniCanvas, () =>
      this.primaryViewport === '3d' ? '2d' : '3d'
    );

    // Keyboard Shortcuts (Rotate any selected object with R, delete with Delete/Backspace)
    window.addEventListener('keydown', (e) => {
      if (this.welcomeDialog.open || this.visitorMode) return;
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        this.replayWorkspace(e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo');
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'r' || e.key === 'R') {
        const sel = this.getSelectedStudioItem();
        if (sel) {
          sel.angle = EscapeGeometry.normAngleDeg((sel.angle || 0) + (e.shiftKey ? -5 : 5));
          this.recomputeCurrentRoom();
          this.renderAllPanels();
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        this.deleteSelectedItem();
      }
    });
  }

  private clampRoomEntitiesToRoomBounds() {
    const r = this.curRoom;
    for (const m of r.modules) {
      m.w = Math.min(m.w, r.w - 0.3);
      m.d = Math.min(m.d, r.d - 0.3);
      m.x = +Math.max(m.w / 2 + 0.1, Math.min(r.w - m.w / 2 - 0.1, m.x)).toFixed(2);
      m.y = +Math.max(m.d / 2 + 0.1, Math.min(r.d - m.d / 2 - 0.1, m.y)).toFixed(2);
    }
    for (const o of r.obstacles) {
      o.w = Math.min(o.w, r.w - 0.3);
      o.d = Math.min(o.d, r.d - 0.3);
      o.x = +Math.max(o.w / 2 + 0.1, Math.min(r.w - o.w / 2 - 0.1, o.x)).toFixed(2);
      o.y = +Math.max(o.d / 2 + 0.1, Math.min(r.d - o.d / 2 - 0.1, o.y)).toFixed(2);
    }
    r.ray.x = +Math.max(0.25, Math.min(r.w - 0.25, r.ray.x)).toFixed(2);
    r.ray.y = +Math.max(0.25, Math.min(r.d - 0.25, r.ray.y)).toFixed(2);
    r.zones.ax = +Math.max(r.zones.r + 0.1, Math.min(r.w - r.zones.r - 0.1, r.zones.ax)).toFixed(2);
    r.zones.ay = +Math.max(r.zones.r + 0.1, Math.min(r.d - r.zones.r - 0.1, r.zones.ay)).toFixed(2);
    r.zones.bx = +Math.max(r.zones.r + 0.1, Math.min(r.w - r.zones.r - 0.1, r.zones.bx)).toFixed(2);
    r.zones.by = +Math.max(r.zones.r + 0.1, Math.min(r.d - r.zones.r - 0.1, r.zones.by)).toFixed(2);
    r.zones.cx = +Math.max(r.zones.r + 0.1, Math.min(r.w - r.zones.r - 0.1, r.zones.cx)).toFixed(2);
    r.zones.cy = +Math.max(r.zones.r + 0.1, Math.min(r.d - r.zones.r - 0.1, r.zones.cy)).toFixed(2);

    const doorSpan = r.door.wall === 'north' || r.door.wall === 'south' ? r.w : r.d;
    r.door.offset = +Math.max(
      r.door.width / 2 + 0.1,
      Math.min(doorSpan - r.door.width / 2 - 0.1, r.door.offset)
    ).toFixed(2);

    const exitSpan =
      r.emergencyExit.wall === 'north' || r.emergencyExit.wall === 'south' ? r.w : r.d;
    r.emergencyExit.offset = +Math.max(
      r.emergencyExit.width / 2 + 0.1,
      Math.min(exitSpan - r.emergencyExit.width / 2 - 0.1, r.emergencyExit.offset)
    ).toFixed(2);
  }

  /**
   * Smart Auto-Aim Solver for Optical Plane Mirrors:
   * Computes the exact mirror angle α in (-180°, 180°] so the incoming laser beam
   * reflects directly toward the center of the selected target (next mirror, Zone A/B/C, or Door).
   */
  public autoAimMirrorAtTarget(mirrorItem: StudioItem, targetSpec: string) {
    if (!mirrorItem || mirrorItem.type !== 'mirror') return;
    const r = this.curRoom;

    // 1. Resolve target coordinates (tx, ty)
    let tx = r.zones.ax;
    let ty = r.zones.ay;
    if (targetSpec === 'zone-A') {
      tx = r.zones.ax;
      ty = r.zones.ay;
    } else if (targetSpec === 'zone-B') {
      tx = r.zones.bx;
      ty = r.zones.by;
    } else if (targetSpec === 'zone-C') {
      tx = r.zones.cx;
      ty = r.zones.cy;
    } else if (targetSpec === 'door') {
      if (r.door.wall === 'north') {
        tx = r.door.offset;
        ty = 0.1;
      } else if (r.door.wall === 'south') {
        tx = r.door.offset;
        ty = r.d - 0.1;
      } else if (r.door.wall === 'west') {
        tx = 0.1;
        ty = r.door.offset;
      } else {
        tx = r.w - 0.1;
        ty = r.door.offset;
      }
    } else if (targetSpec.startsWith('mirror-')) {
      const mIdx = Number(targetSpec.replace('mirror-', ''));
      const otherM = r.modules[mIdx];
      if (otherM) {
        tx = otherM.x;
        ty = otherM.y;
      }
    }

    // 2. Determine incoming ray direction vector (dInX, dInY) at this mirror
    let dInX = Math.cos((r.ray.angle * Math.PI) / 180);
    let dInY = Math.sin((r.ray.angle * Math.PI) / 180);

    // Check if the ray currently hits this mirror in lastTrace
    const existingHit = this.lastTrace.hits.find((h) => h.mirrorName === mirrorItem.name);
    if (existingHit) {
      const inRad = (existingHit.rayIncomingDeg * Math.PI) / 180;
      dInX = Math.cos(inRad);
      dInY = Math.sin(inRad);
    } else {
      // Otherwise vector from the last hit before this mirror (or laser origin) to this mirror
      let srcX = r.ray.x;
      let srcY = r.ray.y;
      if (this.lastTrace.hits.length > 0) {
        const lastHit = this.lastTrace.hits[this.lastTrace.hits.length - 1];
        if (lastHit.mirrorName !== mirrorItem.name) {
          srcX = lastHit.x;
          srcY = lastHit.y;
        }
      }
      const vx = mirrorItem.x - srcX;
      const vy = mirrorItem.y - srcY;
      const len = Math.hypot(vx, vy);
      if (len > 1e-5) {
        dInX = vx / len;
        dInY = vy / len;
      }
    }

    // 3. Desired outgoing unit vector from mirror center to target (tx, ty)
    const outVx = tx - mirrorItem.x;
    const outVy = ty - mirrorItem.y;
    const outLen = Math.hypot(outVx, outVy);
    if (outLen < 1e-5) return;
    const dOutX = outVx / outLen;
    const dOutY = outVy / outLen;

    // 4. Law of reflection bisector: normal n is parallel to (dOut - dIn)
    const bx = dOutX - dInX;
    const by = dOutY - dInY;
    if (Math.hypot(bx, by) < 1e-6) return;

    // Since mirror normal is (-sin(α), cos(α)), we have α = atan2(-bx, by)
    let alphaDeg = EscapeGeometry.normAngleDeg((Math.atan2(-bx, by) * 180) / Math.PI);
    // Keep canonical orientation in [-90, 90] if equivalent
    if (alphaDeg > 90) alphaDeg -= 180;
    else if (alphaDeg < -90) alphaDeg += 180;

    mirrorItem.angle = +alphaDeg.toFixed(1);
    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  private canvas2DTransform(canvas: HTMLCanvasElement) {
    const r = this.curRoom;
    const W = canvas.width;
    const H = canvas.height;
    const pad = W < 350 ? 18 : 44;
    const scale = Math.min((W - pad * 2) / r.w, (H - pad * 2) / r.d);
    const ox = (W - r.w * scale) / 2;
    const oy = (H - r.d * scale) / 2;
    return { scale, ox, oy };
  }

  private worldToCanvas2D(canvas: HTMLCanvasElement, wx: number, wy: number) {
    const { scale, ox, oy } = this.canvas2DTransform(canvas);
    return { x: ox + wx * scale, y: oy + wy * scale };
  }

  private canvas2DToWorld(canvas: HTMLCanvasElement, cx: number, cy: number) {
    const r = this.curRoom;
    const { scale, ox, oy } = this.canvas2DTransform(canvas);
    const wx = Math.max(0.2, Math.min(r.w - 0.2, (cx - ox) / scale));
    const wy = Math.max(0.2, Math.min(r.d - 0.2, (cy - oy) / scale));
    return { x: +this.snap(wx).toFixed(2), y: +this.snap(wy).toFixed(2) };
  }

  private bindCanvasPointerEvents(
    canvas: HTMLCanvasElement,
    getMode: () => '2d' | '3d'
  ) {
    canvas.addEventListener('mousedown', (e) => {
      const mode = getMode();
      const rect = canvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const r = this.curRoom;

      if (mode === '2d') {
        const wpt = this.canvas2DToWorld(canvas, cx, cy);

        // 0. Check Corner Resize Handles of currently selected object first
        const sel = this.getSelectedStudioItem();
        if (sel && this.selectedItem) {
          const sb = EscapeGeometry.itemBounds(sel, 0);
          const corners = [
            { x: sb.minX, y: sb.minY },
            { x: sb.maxX, y: sb.minY },
            { x: sb.maxX, y: sb.maxY },
            { x: sb.minX, y: sb.maxY },
          ];
          for (const c of corners) {
            const cp = this.worldToCanvas2D(canvas, c.x, c.y);
            if (Math.hypot(cx - cp.x, cy - cp.y) <= 11) {
              this.dragState = {
                surface: '2d',
                targetType: 'resize',
                kind: this.selectedItem.kind,
                index: this.selectedItem.index,
                lastClientX: e.clientX,
                lastClientY: e.clientY,
              };
              return;
            }
          }
        }

        // 1. Check Detector Zones A / B / C
        const zCandidates: Array<{ id: 'A' | 'B' | 'C'; x: number; y: number }> = [
          { id: 'A', x: r.zones.ax, y: r.zones.ay },
          { id: 'B', x: r.zones.bx, y: r.zones.by },
        ];
        if (r.zones.count === '3') {
          zCandidates.push({ id: 'C', x: r.zones.cx, y: r.zones.cy });
        }
        for (const z of zCandidates) {
          if (Math.hypot(wpt.x - z.x, wpt.y - z.y) <= r.zones.r + 0.18) {
            this.dragState = {
              surface: '2d',
              targetType: 'zone',
              zoneId: z.id,
              lastClientX: e.clientX,
              lastClientY: e.clientY,
            };
            return;
          }
        }

        // 2. Check Modules
        for (let i = r.modules.length - 1; i >= 0; i--) {
          const m = r.modules[i];
          const b = EscapeGeometry.itemBounds(m, 0.14);
          if (wpt.x >= b.minX && wpt.x <= b.maxX && wpt.y >= b.minY && wpt.y <= b.maxY) {
            this.selectedItem = { kind: 'module', index: i };
            this.dragState = {
              surface: '2d',
              targetType: 'item',
              kind: 'module',
              index: i,
              lastClientX: e.clientX,
              lastClientY: e.clientY,
            };
            this.renderAllPanels();
            return;
          }
        }

        // 3. Check Obstacles
        for (let i = r.obstacles.length - 1; i >= 0; i--) {
          const o = r.obstacles[i];
          const b = EscapeGeometry.itemBounds(o, 0.14);
          if (wpt.x >= b.minX && wpt.x <= b.maxX && wpt.y >= b.minY && wpt.y <= b.maxY) {
            this.selectedItem = { kind: 'obstacle', index: i };
            this.dragState = {
              surface: '2d',
              targetType: 'item',
              kind: 'obstacle',
              index: i,
              lastClientX: e.clientX,
              lastClientY: e.clientY,
            };
            this.renderAllPanels();
            return;
          }
        }
      } else {
        // 3D Mode: 0. Check if user clicked on a 3D Corner Resize Handle first
        for (const rh of this.resizeHandles3D) {
          if (Math.hypot(cx - rh.cx, cy - rh.cy) <= 11) {
            this.selectedItem = { kind: rh.kind, index: rh.index };
            this.dragState = {
              surface: '3d',
              targetType: 'resize',
              kind: rh.kind,
              index: rh.index,
              lastClientX: e.clientX,
              lastClientY: e.clientY,
            };
            return;
          }
        }

        // 1. Check if user clicked on a 3D object hit target
        for (let i = this.screenTargets3D.length - 1; i >= 0; i--) {
          const t3 = this.screenTargets3D[i];
          if (Math.hypot(cx - t3.cx, cy - t3.cy) <= t3.radiusPx) {
            this.selectedItem = { kind: t3.kind, index: t3.index };
            this.dragState = {
              surface: '3d',
              targetType: 'item',
              kind: t3.kind,
              index: t3.index,
              lastClientX: e.clientX,
              lastClientY: e.clientY,
            };
            this.renderAllPanels();
            return;
          }
        }

        // Otherwise orbit 3D camera
        this.dragState = {
          surface: '3d',
          targetType: 'orbit',
          lastClientX: e.clientX,
          lastClientY: e.clientY,
        };
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      const mode = getMode();
      const rect = canvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;

      // Update hover state in 3D view when not dragging
      if (!this.dragState && mode === '3d') {
        let foundHover: { kind: 'module' | 'obstacle'; index: number } | null = null;
        for (let i = this.screenTargets3D.length - 1; i >= 0; i--) {
          const t3 = this.screenTargets3D[i];
          if (Math.hypot(cx - t3.cx, cy - t3.cy) <= t3.radiusPx) {
            foundHover = { kind: t3.kind, index: t3.index };
            break;
          }
        }
        this.hoveredItem = foundHover;
      }

      if (!this.dragState) return;
      const r = this.curRoom;

      if (this.dragState.surface === '2d' && mode === '2d') {
        const wpt = this.canvas2DToWorld(canvas, cx, cy);
        if (
          this.dragState.targetType === 'resize' &&
          this.dragState.kind &&
          this.dragState.index !== undefined
        ) {
          const list = this.dragState.kind === 'module' ? r.modules : r.obstacles;
          const target = list[this.dragState.index];
          if (target) {
            const newW = Math.max(
              0.2,
              Math.min(r.w - 0.3, this.snap(Math.abs(wpt.x - target.x) * 2))
            );
            const newD =
              target.type === 'mirror'
                ? target.d
                : Math.max(
                    0.15,
                    Math.min(r.d - 0.3, this.snap(Math.abs(wpt.y - target.y) * 2))
                  );
            target.w = +newW.toFixed(2);
            target.d = +newD.toFixed(2);
            target.x = +Math.max(
              target.w / 2 + 0.08,
              Math.min(r.w - target.w / 2 - 0.08, target.x)
            ).toFixed(2);
            target.y = +Math.max(
              target.d / 2 + 0.08,
              Math.min(r.d - target.d / 2 - 0.08, target.y)
            ).toFixed(2);
            this.recomputeCurrentRoom();
            this.updateFloatingHud();
            this.renderRightSidebar();
          }
        } else if (this.dragState.targetType === 'zone' && this.dragState.zoneId) {
          if (this.dragState.zoneId === 'A') {
            r.zones.ax = wpt.x;
            r.zones.ay = wpt.y;
          } else if (this.dragState.zoneId === 'B') {
            r.zones.bx = wpt.x;
            r.zones.by = wpt.y;
          } else {
            r.zones.cx = wpt.x;
            r.zones.cy = wpt.y;
          }
          this.recomputeCurrentRoom();
          this.updateFloatingHud();
          this.renderRightSidebar();
        } else if (
          this.dragState.targetType === 'item' &&
          this.dragState.kind &&
          this.dragState.index !== undefined
        ) {
          const list = this.dragState.kind === 'module' ? r.modules : r.obstacles;
          const target = list[this.dragState.index];
          if (target) {
            target.x = +Math.max(
              target.w / 2 + 0.05,
              Math.min(r.w - target.w / 2 - 0.05, wpt.x)
            ).toFixed(2);
            target.y = +Math.max(
              target.d / 2 + 0.05,
              Math.min(r.d - target.d / 2 - 0.05, wpt.y)
            ).toFixed(2);
            this.recomputeCurrentRoom();
            this.updateFloatingHud();
            this.renderRightSidebar();
          }
        }
      } else if (this.dragState.surface === '3d' && mode === '3d') {
        const dxPx = e.clientX - this.dragState.lastClientX;
        const dyPx = e.clientY - this.dragState.lastClientY;
        this.dragState.lastClientX = e.clientX;
        this.dragState.lastClientY = e.clientY;

        if (this.dragState.targetType === 'orbit') {
          this.camYawDeg = (this.camYawDeg + dxPx * 0.42 + 360) % 360;
          this.camPitchFactor = Math.max(
            0.22,
            Math.min(0.88, this.camPitchFactor + dyPx * 0.0022)
          );
        } else if (
          this.dragState.targetType === 'resize' &&
          this.dragState.kind &&
          this.dragState.index !== undefined
        ) {
          const list = this.dragState.kind === 'module' ? r.modules : r.obstacles;
          const target = list[this.dragState.index];
          if (target) {
            const deltaScale = (dxPx - dyPx) * 0.008;
            target.w = +Math.max(0.2, Math.min(r.w - 0.4, target.w + deltaScale)).toFixed(2);
            if (target.type !== 'mirror') {
              target.d = +Math.max(0.15, Math.min(r.d - 0.4, target.d + deltaScale)).toFixed(2);
            }
            target.x = +Math.max(
              target.w / 2 + 0.08,
              Math.min(r.w - target.w / 2 - 0.08, target.x)
            ).toFixed(2);
            target.y = +Math.max(
              target.d / 2 + 0.08,
              Math.min(r.d - target.d / 2 - 0.08, target.y)
            ).toFixed(2);
            this.recomputeCurrentRoom();
            this.updateFloatingHud();
            this.renderRightSidebar();
          }
        } else if (
          this.dragState.targetType === 'item' &&
          this.dragState.kind &&
          this.dragState.index !== undefined
        ) {
          const list = this.dragState.kind === 'module' ? r.modules : r.obstacles;
          const target = list[this.dragState.index];
          if (target) {
            const rect = canvas.getBoundingClientRect();
            const delta = this.projection3D(canvas, canvas === this.miniCanvas).unprojectDelta(
              dxPx * canvas.width / rect.width,
              dyPx * canvas.height / rect.height
            );
            const clampX = (x: number) => Math.max(target.w / 2 + 0.05, Math.min(r.w - target.w / 2 - 0.05, x));
            const clampY = (y: number) => Math.max(target.d / 2 + 0.05, Math.min(r.d - target.d / 2 - 0.05, y));
            const current = this.dragState.unsnapped ?? { x: target.x, y: target.y };
            this.dragState.unsnapped = { x: clampX(current.x + delta.x), y: clampY(current.y + delta.y) };
            target.x = +clampX(this.snap(this.dragState.unsnapped.x)).toFixed(3);
            target.y = +clampY(this.snap(this.dragState.unsnapped.y)).toFixed(3);
            this.recomputeCurrentRoom();
            this.updateFloatingHud();
            this.renderRightSidebar();
          }
        }
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.dragState) {
        this.dragState = null;
        this.recordWorkspace();
        this.renderAllPanels();
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        const sel = this.getSelectedStudioItem();
        if (sel) {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 5 : -5;
          sel.angle = EscapeGeometry.normAngleDeg((sel.angle || 0) + delta);
          this.recomputeCurrentRoom();
          this.renderAllPanels();
        }
      },
      { passive: false }
    );
  }

  private getSelectedStudioItem(): StudioItem | null {
    if (!this.selectedItem) return null;
    const list =
      this.selectedItem.kind === 'module' ? this.curRoom.modules : this.curRoom.obstacles;
    return list[this.selectedItem.index] || null;
  }

  private deleteSelectedItem() {
    if (!this.selectedItem) return;
    const list =
      this.selectedItem.kind === 'module' ? this.curRoom.modules : this.curRoom.obstacles;
    if (this.selectedItem.index >= 0 && this.selectedItem.index < list.length) {
      list.splice(this.selectedItem.index, 1);
      this.selectedItem = list.length > 0 ? { kind: this.selectedItem.kind, index: 0 } : null;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    }
  }

  public placeCatalogEntryInRoom(entry: CatalogEntry, customX?: number, customY?: number) {
    const r = this.curRoom;
    const collection = entry.kind === 'module' ? r.modules : r.obstacles;
    if (collection.length >= 100) {
      window.alert(this.lang === 'de' ? 'Maximal 100 Bauteile je Kategorie und Raum.' : 'Up to 100 parts per category and room.');
      return;
    }
    const x =
      customX !== undefined
        ? Math.max(entry.w / 2 + 0.15, Math.min(r.w - entry.w / 2 - 0.15, customX))
        : +(r.w / 2).toFixed(2);
    const y =
      customY !== undefined
        ? Math.max(entry.d / 2 + 0.15, Math.min(r.d - entry.d / 2 - 0.15, customY))
        : +(r.d / 2).toFixed(2);

    const newItem: StudioItem = {
      kind: entry.kind,
      id: `${entry.kind}-${crypto.randomUUID()}`,
      type: entry.type,
      catalogId: entry.catalogId,
      name: this.lang === 'de' ? entry.nameDe.split(' (')[0] : entry.nameEn.split(' (')[0],
      x,
      y,
      z: entry.z,
      w: entry.w,
      d: entry.d,
      h: entry.h,
      angle: entry.angle,
      evidenceGrade: entry.evidenceGrade,
      specs: {
        powerW: entry.specs.powerW,
        mtbfHours: entry.specs.mtbfHours,
        fireLoadClass: entry.specs.fireLoadClass,
        resetTimeSec: entry.specs.resetTimeSec,
        ipRating: entry.specs.ipRating,
      },
    };

    if (entry.kind === 'module') {
      r.modules.push(newItem);
      this.selectedItem = { kind: 'module', index: r.modules.length - 1 };
    } else {
      r.obstacles.push(newItem);
      this.selectedItem = { kind: 'obstacle', index: r.obstacles.length - 1 };
    }

    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  private appendNextRoom() {
    if (this.worldRooms.length >= 20) {
      window.alert(t(this.lang, 'roomLimit'));
      return;
    }
    const nextNum = this.worldRooms.length + 1;
    const idea = PUZZLE_IDEAS_CATALOG[nextNum % PUZZLE_IDEAS_CATALOG.length];
    const base = JSON.parse(JSON.stringify(this.curRoom)) as WorldRoom;
    base.id = `room-${crypto.randomUUID()}`;
    base.title =
      this.lang === 'de' ? `Raum ${nextNum}: Tresorkammer` : `Room ${nextNum}: Vault Chamber`;
    base.theme = idea.theme;
    base.idea = { ...idea };
    base.puzzleState = { step: 0, consecutiveHits: 0, attempts: 0, active: false };
    this.worldRooms.push(base);
    this.activeRoomIdx = this.worldRooms.length - 1;
    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  private exportWorldJson() {
    const payload = {
      schemaVersion: '2.5.0',
      exportedAt: new Date().toISOString(),
      worldRooms: this.worldRooms,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `escape-world-studio-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private runAutoOptimizeFireSafety() {
    const r = this.curRoom;
    const opt = EscapeGeometry.autoOptimizeFireSafety(
      { w: r.w, d: r.d, h: r.h },
      r.modules,
      r.obstacles,
      r.door,
      r.emergencyExit
    );
    r.modules = opt.modules;
    r.obstacles = opt.obstacles;
    r.door = opt.door;
    r.emergencyExit = opt.emergencyExit;
    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  public generateRandomRoomAndPuzzle() {
    const r = this.curRoom;
    const idea = PUZZLE_IDEAS_CATALOG[Math.floor(Math.random() * PUZZLE_IDEAS_CATALOG.length)];
    r.idea = { ...idea };
    r.theme = idea.theme;

    const presets = [
      { w: 6.4, d: 5.2, h: 3.0 },
      { w: 6.8, d: 5.4, h: 3.2 },
      { w: 7.2, d: 5.6, h: 3.0 },
    ];
    const dim = presets[Math.floor(Math.random() * presets.length)];
    r.w = dim.w;
    r.d = dim.d;
    r.h = dim.h;

    const yTop = +(r.d * 0.67).toFixed(2);
    const xLeft = +(r.w * 0.31).toFixed(2);
    const xRight = +(r.w * 0.72).toFixed(2);

    r.ray = {
      x: xLeft,
      y: 0.85,
      z: 1.05,
      angle: 90,
      limit: 8,
      check3dZ: false,
      blockByObstacles: true,
    };

    r.modules = [
      {
        kind: 'module',
        id: `mod-m1-${Date.now()}`,
        type: 'mirror',
        catalogId: 'cat-mirror-precision',
        name: this.lang === 'de' ? 'Planspiegel Alpha' : 'Plane Mirror Alpha',
        x: xLeft,
        y: yTop,
        z: 0,
        w: 1.15,
        d: 0.15,
        h: 2.0,
        angle: 45,
        evidenceGrade: 'belegt',
      },
      {
        kind: 'module',
        id: `mod-m2-${Date.now() + 1}`,
        type: 'mirror',
        catalogId: 'cat-mirror-precision',
        name: this.lang === 'de' ? 'Planspiegel Beta' : 'Plane Mirror Beta',
        x: xRight,
        y: yTop,
        z: 0,
        w: 1.15,
        d: 0.15,
        h: 2.0,
        angle: -45,
        evidenceGrade: 'belegt',
      },
      {
        kind: 'module',
        id: `mod-console-${Date.now() + 2}`,
        type: 'puzzle',
        catalogId: 'cat-puzzle-console',
        name: this.lang === 'de' ? 'Rätsel-Steuerpult' : 'Puzzle Control Desk',
        x: +(r.w * 0.16).toFixed(2),
        y: +(r.d * 0.34).toFixed(2),
        z: 0,
        w: 0.9,
        d: 0.65,
        h: 1.15,
        evidenceGrade: 'abgeleitet',
      },
    ];

    r.obstacles = [
      {
        kind: 'obstacle',
        id: `obs-pillar-${Date.now()}`,
        catalogId: 'cat-obstacle-pillar',
        name: this.lang === 'de' ? 'Tragende Säule' : 'Structural Pillar',
        x: +((xLeft + xRight) / 2).toFixed(2),
        y: +(r.d * 0.4).toFixed(2),
        z: 0,
        w: 0.7,
        d: 0.7,
        h: r.h,
        evidenceGrade: 'belegt',
      },
    ];

    r.zones = {
      ax: +((xLeft + xRight) / 2).toFixed(2),
      ay: yTop,
      bx: xRight,
      by: +(r.d * 0.3).toFixed(2),
      cx: xRight,
      cy: +(r.d * 0.18).toFixed(2),
      r: 0.35,
      count: '2',
    };

    r.door = {
      wall: 'south',
      offset: +(r.w / 2).toFixed(2),
      width: 1.05,
      height: 2.1,
      depth: 0.95,
      panicHardware: true,
    };

    r.emergencyExit = {
      id: `exit-${r.id}`,
      name: this.lang === 'de' ? 'Notausgang Nord' : 'Emergency Exit North',
      wall: 'north',
      offset: +(r.w / 2).toFixed(2),
      width: 1.05,
      height: 2.1,
      clearanceDepth: 1.1,
      illuminatedSign: true,
      failSafeUnlocked: true,
    };

    r.rule = { mode: 'sequence', order: 'AB', req: 2 };
    r.puzzleState = { step: 0, consecutiveHits: 0, attempts: 0, active: false };
    this.selectedItem = { kind: 'module', index: 0 };

    this.recomputeCurrentRoom();
    this.triggerTestPulse();
  }

  public triggerTestPulse() {
    const r = this.curRoom;
    const hitIds = this.lastZoneInfo.hits.map((h) => h.id);
    const pulse = applyPulse(r, r.puzzleState, hitIds);
    r.puzzleState = pulse.state;

    this.eventLog.unshift({
      attempt: r.puzzleState.attempts,
      hits: hitIds,
      transition: pulse.transition,
      active: r.puzzleState.active,
    });
    if (this.eventLog.length > 12) this.eventLog.pop();

    if (r.puzzleState.active) {
      this.showFlashUntil = performance.now() + 2600;
    }
    this.pulseDistance = 0;
    this.pulsePlaying = true;
    this.pulseVisible = true;
    this.updatePulsePlaybackControl();

    this.recomputeCurrentRoom();
    if (this.visitorMode && (!this.simplePlay || !this.materialView) && r.puzzleState.active) {
      const released = this.doorReleased;
      this.showNotice(lang => released
        ? (lang === 'de'
          ? 'Die Tür ist entriegelt. Wähle „Zur Tür blicken“ und gehe vorwärts durch den Ausgang.'
          : 'The door is unlocked. Choose “Face door” and walk forward through the exit.')
        : (lang === 'de'
          ? 'Die Sensoren haben ausgelöst. Prüfe im Engineering Studio die Verbindung vom Relais zum Schloss.'
          : 'The sensors responded. In Engineering Studio, check the connection from the relay to the lock.'), r.id);
    }
    this.renderAllPanels();
  }

  private updatePulsePlaybackControl() {
    const button = document.getElementById('pulse-playback');
    if (!button) return;
    const label = this.pulsePlaying
      ? (this.lang === 'de' ? 'Impulsvorschau pausieren' : 'Pause pulse preview')
      : (this.lang === 'de' ? 'Impulsvorschau abspielen' : 'Play pulse preview');
    button.setAttribute('aria-label', label);
    button.title = label;
    button.textContent = this.pulsePlaying ? '⏸ Pause' : (this.lang === 'de' ? '▶ Abspielen' : '▶ Play');
  }

  private selectedMaterialItemId() {
    return this.getSelectedStudioItem()?.id ?? null;
  }

  private updateCameraButtonLabels() {
    const visitor = document.getElementById('btn-cam-eye');
    const architecture = document.getElementById('btn-cam-top3d');
    const canvas = document.getElementById('canvas-material');
    if (visitor) {
      const label = this.materialView
        ? (this.lang === 'de' ? '👁 Besuchersicht' : '👁 Visitor view')
        : (this.lang === 'de' ? 'Augenhöhe' : 'Eye level');
      visitor.textContent = label;
      visitor.title = this.materialView
        ? (this.lang === 'de' ? 'Aus der Tür in den Raum blicken' : 'Look into the room from its entry')
        : (this.lang === 'de' ? 'Ansicht auf Augenhöhe' : 'Eye-level view');
      visitor.setAttribute('aria-label', visitor.title);
    }
    if (architecture) {
      const label = this.materialView
        ? (this.lang === 'de' ? '📐 Architektur' : '📐 Architecture')
        : (this.lang === 'de' ? '📐 Top-Down 3D' : '📐 Top-Down 3D');
      architecture.textContent = label;
      architecture.title = this.materialView
        ? (this.lang === 'de' ? 'Architekturperspektive mit Schnittwänden' : 'Architectural perspective with cutaway walls')
        : (this.lang === 'de' ? 'Steile 3D-Vogelperspektive (Top-Down 3D)' : 'Steep 3D top-down view');
      architecture.setAttribute('aria-label', architecture.title);
    }
    if (canvas) canvas.setAttribute('aria-label', this.lang === 'de' ? 'Echtzeit-Materialansicht' : 'Live material view');
  }

  private visitorMode = false;
  private simplePlay = false;
  private simplePlaySolved = false;

  private switchStudioMode(mode: 'studio' | 'expert' | 'visitor') {
    if (mode !== 'visitor') this.simplePlay = false;
    this.visitorMode = mode === 'visitor';
    this.viewMode = mode === 'expert' ? 'expert' : 'studio';
    this.activeTab = 'studio';
    this.leftPanelOpen = this.rightPanelOpen = mode === 'expert';
    this.setMaterialView(mode !== 'expert');
    if (this.materialView) this.materialViewport?.setVisitorPerspective(this.visitorMode);
    else this.setCameraPreset(this.visitorMode ? 'eye' : 'iso');
    this.savePreferences();
    this.renderAllPanels();
    window.dispatchEvent(new Event('resize'));
  }

  private setMaterialView(enabled: boolean) {
    if (enabled && this.primaryViewport !== '3d') {
      this.primaryViewport = '3d';
      this.savePreferences();
    }
    const canvas = document.getElementById('canvas-material') as HTMLCanvasElement | null;
    const cad = document.getElementById('canvas-main') as HTMLCanvasElement | null;
    const viewport = document.getElementById('main-viewport-box');
    const meta = document.getElementById('material-preview-meta');
    if (!canvas || !cad || !viewport) return;

    if (enabled && !this.materialViewport) {
      try {
        this.materialViewport = new PremiumRoomViewport(canvas, {
          canEdit: () => !this.visitorMode,
          onEmitterPress: () => this.triggerTestPulse(),
          onEscape: () => {
            if (this.simplePlay) {
              this.simplePlaySolved = true;
              this.renderSimplePlay();
              document.getElementById('simple-play-edit')?.focus();
            } else this.showNotice(lang => lang === 'de'
              ? 'Raum gelöst! Du hast den Raum durch die geöffnete Tür verlassen.'
              : 'Room solved! You walked through the open door.', this.curRoom.id);
          },
          onSelect: id => this.selectMaterialItem(id),
          onMove: (id, x, y) => this.moveMaterialItem(id, x, y)
        });
      } catch {
        this.materialView = false;
        canvas.hidden = true;
        cad.hidden = false;
        viewport.classList.remove('material-view-active');
        if (meta) meta.hidden = true;
        this.showNotice(lang => lang === 'de'
          ? 'Die Echtzeit-Ansicht konnte auf diesem Gerät nicht starten. Die CAD-Ansicht bleibt geöffnet.'
          : 'The real-time view could not start on this device. The CAD view remains available.');
        return;
      }
    }

    this.materialView = enabled;
    canvas.hidden = !enabled;
    cad.hidden = enabled;
    viewport.classList.toggle('material-view-active', enabled);
    if (meta) meta.hidden = !enabled;
    this.materialViewport?.setAutoRotate(enabled && this.autoRotate);
    if (enabled) {
      this.updateMaterialProject();
    }
    this.renderAllPanels();
  }

  private selectMaterialItem(id: string) {
    const moduleIndex = this.curRoom.modules.findIndex(item => item.id === id);
    const obstacleIndex = this.curRoom.obstacles.findIndex(item => item.id === id);
    this.selectedItem = moduleIndex >= 0 ? { kind: 'module', index: moduleIndex }
      : obstacleIndex >= 0 ? { kind: 'obstacle', index: obstacleIndex } : null;
    this.materialViewport?.setSelectedItem(id);
    this.renderRightSidebar();
  }

  private moveMaterialItem(id: string, x: number, y: number) {
    const item = [...this.curRoom.modules, ...this.curRoom.obstacles].find(candidate => candidate.id === id);
    if (!item || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const minX = Math.min(item.w / 2, this.curRoom.w / 2);
    const maxX = Math.max(this.curRoom.w - item.w / 2, this.curRoom.w / 2);
    const minY = Math.min(item.d / 2, this.curRoom.d / 2);
    const maxY = Math.max(this.curRoom.d - item.d / 2, this.curRoom.d / 2);
    item.x = Math.max(minX, Math.min(maxX, this.snap(x)));
    item.y = Math.max(minY, Math.min(maxY, this.snap(y)));
    this.recomputeCurrentRoom();
    this.renderAllPanels();
  }

  private applyWorkspacePanels() {
    const workspace = document.getElementById('studio-workspace');
    if (!workspace) return;
    workspace.classList.toggle('left-collapsed', !this.leftPanelOpen);
    workspace.classList.toggle('right-collapsed', !this.rightPanelOpen);
    const panels = [
      { side: 'left', open: this.leftPanelOpen, buttonId: 'btn-toggle-left-panel', label: this.lang === 'de' ? 'Bauteil- und Projektleiste' : 'Components and projects panel' },
      { side: 'right', open: this.rightPanelOpen, buttonId: 'btn-toggle-right-panel', label: this.lang === 'de' ? 'Eigenschaften und Prüfungen' : 'Properties and checks panel' }
    ];
    for (const panel of panels) {
      const button = document.getElementById(panel.buttonId);
      if (!button) continue;
      button.setAttribute('aria-expanded', String(panel.open));
      const action = panel.open ? (this.lang === 'de' ? 'einklappen' : 'Hide') : (this.lang === 'de' ? 'einblenden' : 'Show');
      button.title = `${action}: ${panel.label}`;
      button.setAttribute('aria-label', button.title);
      button.textContent = panel.side === 'left' ? (panel.open ? '◂' : '▸') : (panel.open ? '▸' : '◂');
    }
  }

  private renderViewportHeaders() {
    for (const view of ['2d', '3d']) {
      document.getElementById('btn-view-' + view)?.setAttribute('aria-pressed', String(this.primaryViewport === view));
    }
    document.getElementById('cad-snap-label')!.textContent = this.lang === 'de' ? 'Raster' : 'Snap';
    const snap = document.getElementById('cad-snap') as HTMLSelectElement;
    snap.options[3].textContent = this.lang === 'de' ? 'Aus' : 'Off';
    document.getElementById('minimap-swap-label')!.textContent = this.lang === 'de' ? '⇄ Vollbild' : '⇄ Swap';
    const materialButton = document.getElementById('btn-material-view');
    if (materialButton) {
      materialButton.textContent = this.lang === 'de' ? '✨ Echtzeit 3D' : '✨ Live 3D';
      materialButton.setAttribute('aria-pressed', String(this.materialView));
      materialButton.classList.toggle('btn-material-active', this.materialView);
      materialButton.title = this.lang === 'de'
        ? 'Interaktive Material- und Lichtansicht öffnen'
        : 'Open the interactive material and lighting view';
      materialButton.setAttribute('aria-label', materialButton.title);
    }
    const modelNote = document.getElementById('material-preview-model-note');
    if (modelNote) modelNote.textContent = this.lang === 'de'
      ? 'Berechneter Strahlweg · Materialvorschau, keine Messwerte'
      : 'Calculated ray path · material preview, not measurements';
    this.applyWorkspacePanels();
    const miniTitle = document.getElementById('minimap-title');
    if (miniTitle) {
      if (this.primaryViewport === '3d') {
        miniTitle.textContent =
          this.lang === 'de' ? '🗺️ 2D-Draufsicht (Minimap)' : '🗺️ 2D Floorplan (Minimap)';
      } else {
        miniTitle.textContent =
          this.lang === 'de' ? '🏛️ 3D-Raumansicht (Minimap)' : '🏛️ 3D Room View (Minimap)';
      }
    }
  }

  private updateFloatingHud() {
    const r = this.curRoom;
    const fa = this.lastFireAnalysis;
    const solved = r.puzzleState.active;

    document.getElementById('lbl-hud-room')!.textContent = this.lang === 'de' ? 'Raum:' : 'Room:';
    // Room Selector Dropdown
    const roomSel = document.getElementById('sel-hud-room') as HTMLSelectElement;
    if (roomSel) {
      roomSel.innerHTML = this.worldRooms
        .map((rm, idx) => {
          const icon = rm.puzzleState?.active ? '🔓' : idx === 0 ? '🟢' : '🔒';
          return `<option value="${idx}" ${idx === this.activeRoomIdx ? 'selected' : ''}>${icon} ${
            rm.title
          } (${rm.w}×${rm.d}m)</option>`;
        })
        .join('');
    }

    // Signal Pill
    const sigPill = document.getElementById('hud-signal-pill');
    if (sigPill) {
      const hitStr = this.lastZoneInfo.hits.map((h) => h.id).join('→') || '–';
      const released = this.doorReleased;
      sigPill.className = `hud-pill ${released ? 'signal-active' : ''}`;
      sigPill.innerHTML = solved && !released
        ? (this.lang === 'de' ? 'Sensorfolge erfüllt · Schaltung des Schlosses prüfen' : 'Sensor sequence complete · Check the lock circuit')
        : released
        ? `<span>🟢 ${
            this.lang === 'de'
              ? 'SIMULATION · Aktorsignal aktiv'
              : 'SIMULATION · Actuator signal active'
          } (${hitStr})${this.visitorMode ? (this.lang === 'de' ? ' · Tür freigegeben' : ' · Door unlocked') : ''}</span>`
        : `<span>⚪ ${
            this.lang === 'de' ? 'Signal bereit' : 'Signal Ready'
          } (${hitStr})</span>`;
    }

    // Compact Safety Pill + Direct Auto-Optimize Button
    const safetyPill = document.getElementById('hud-safety-pill');
    const safetyText = document.getElementById('hud-safety-text');
    const autoOptBtn = document.getElementById('btn-hud-auto-opt');
    if (safetyPill && safetyText && autoOptBtn) {
      safetyPill.className = `hud-pill status-${fa.overallStatus}`;
      if (fa.overallStatus === 'safe' && this.lastIssues.length === 0) {
        safetyText.textContent =
          this.lang === 'de'
            ? `🟢 Wege im Modell erreichbar (≥ ${fa.minMeasuredCorridorM}m)`
            : `🟢 Routes reachable in model (≥ ${fa.minMeasuredCorridorM}m)`;
        autoOptBtn.style.display = 'none';
      } else if (fa.overallStatus === 'warn') {
        safetyText.textContent =
          this.lang === 'de'
            ? `🟡 Engpass: ${fa.minMeasuredCorridorM}m (< 0.90m)`
            : `🟡 Bottleneck: ${fa.minMeasuredCorridorM}m (< 0.90m)`;
        autoOptBtn.style.display = 'inline-flex';
        autoOptBtn.textContent = this.lang === 'de' ? 'Auto-Optimieren' : 'Auto-Optimize';
      } else {
        safetyText.textContent =
          this.lang === 'de'
            ? `🔴 Ausgang/Kollision prüfen (${fa.minMeasuredCorridorM}m)`
            : `🔴 Exit/Collision Alert (${fa.minMeasuredCorridorM}m)`;
        autoOptBtn.style.display = 'inline-flex';
        autoOptBtn.textContent = this.lang === 'de' ? 'Auto-Optimieren' : 'Auto-Optimize';
      }
    }
  }

  private renderAllPanels() {
    this.renderSimplePlay();
    const toolLabels = {
      'btn-world-import': 'importProject',
      'btn-world-export': 'exportProject',
      'btn-hdr-xr': 'xrView',
      'btn-hud-add-room': 'addRoom',
      'btn-cam-rot': 'rotateCamera',
      'btn-cam-auto': 'orbitCamera',
      'btn-cam-top3d': 'topCamera',
      'btn-fire-toggle': 'toggleRoutes',
      'btn-toggle-left-panel': 'workspaceTools',
      'btn-toggle-right-panel': 'workspaceTools',
      'minimap-swap-header': 'swapViews'
    };
    for (const [id, key] of Object.entries(toolLabels)) {
      const tool = document.getElementById(id);
      if (!tool) continue;
      tool.title = t(this.lang, key);
      if (tool instanceof HTMLButtonElement) tool.setAttribute('aria-label', tool.title);
    }
    for (const [selector, key] of [
      ['.mode-pill-switch', 'viewMode'], ['#main-nav-tabs', 'navigation'],
      ['.lang-switch', 'langSwitchLabel'], ['.workspace-tools', 'workspaceTools']
    ]) {
      document.querySelector(selector)?.setAttribute('aria-label', t(this.lang, key));
    }
    this.updateWorkspaceToolbar();
    this.applyWorkspacePanels();
    this.updateCameraButtonLabels();
    document.getElementById('studio-workspace')!.classList.toggle('expert-layout', this.viewMode === 'expert');
    (document.getElementById('cad-snap') as HTMLSelectElement).value = String(this.gridSnap);
    for (const page of ['start', 'help', 'settings'] as const) {
      document.getElementById('ux-' + page)!.textContent = welcomeLabel(this.lang, page);
    }
    this.renderNotice();
    // Topbar Titles & Mode Switcher
    const hdrTitle = document.getElementById('hdr-title');
    const hdrSub = document.getElementById('hdr-sub');
    if (hdrTitle) {
      hdrTitle.textContent =
        this.lang === 'de'
          ? 'EscapeWorld · Geprüfte Planung'
          : 'EscapeWorld · Verified Planning';
    }
    if (hdrSub) {
      hdrSub.textContent =
        this.lang === 'de'
          ? '3D-Raum · Strahlenoptik · Fluchtwege'
          : '3D Space · Ray Optics · Fire Egress';
    }

    const btnModeStudio = document.getElementById('btn-mode-studio');
    const btnModeExpert = document.getElementById('btn-mode-expert');
    if (btnModeStudio) {
      btnModeStudio.textContent =
        this.lang === 'de' ? 'Kreativstudio' : 'Creative Studio';
      btnModeStudio.classList.toggle('active', this.viewMode === 'studio' && !this.visitorMode);
    }
    if (btnModeExpert) {
      btnModeExpert.textContent =
        'Engineering Studio';
      btnModeExpert.classList.toggle('active', this.viewMode === 'expert');
    }

    const movement = document.getElementById('visitor-walk')!;
    movement.hidden = !this.visitorMode || !this.materialView;
    const directions = this.lang === 'de' ? ['Vorwärts', 'Links', 'Zurück', 'Rechts'] : ['Forward', 'Left', 'Back', 'Right'];
    document.getElementById('visitor-face-door')!.textContent = this.lang === 'de' ? 'Zur Tür blicken' : 'Face door';
    movement.querySelectorAll<HTMLButtonElement>('[data-walk]').forEach((button, index) => {
      button.title = directions[index];
      button.setAttribute('aria-label', directions[index]);
    });
    const visitor = document.getElementById('btn-mode-visitor')!;
    const starterRoom = this.curRoom.id.startsWith(STARTER_ROOM_PREFIX);
    visitor.textContent = starterRoom ? (this.lang === 'de' ? 'Raum spielen' : 'Play room')
      : (this.lang === 'de' ? 'Erlebniswelt' : 'Visitor Experience');
    visitor.classList.toggle('active', this.visitorMode);
    document.getElementById('studio-workspace')?.classList.toggle('expert-layout', this.viewMode === 'expert');
    for (const button of document.querySelectorAll('.mode-pill-btn')) {
      button.setAttribute('aria-pressed', String(button.classList.contains('active')));
    }

    // Navigation Tabs
    const tabMap: Record<StudioTab, string> = {
      experience: this.lang === 'de' ? 'Raumplanung' : 'Experience Designer',
      studio: this.lang === 'de' ? '🏗️ Studio' : '🏗️ Studio',
      library: this.lang === 'de' ? '📦 Bibliothek' : '📦 Library',
      safety: this.lang === 'de' ? '🚒 Fluchtwege' : '🚒 Fire Egress',
      world: this.lang === 'de' ? '🔗 Räume & Tresor' : '🔗 Rooms & Vault',
      report: this.lang === 'de' ? '📊 Prüfbericht & KI' : '📊 Report & AI',
    };
    (Object.keys(tabMap) as StudioTab[]).forEach((k) => {
      const el = document.getElementById(`tab-btn-${k}`);
      if (el) {
        el.textContent = tabMap[k];
        el.classList.toggle('active', this.activeTab === k);
        el.setAttribute('aria-pressed', String(this.activeTab === k));
      }
    });

    document.getElementById('lang-btn-de')?.classList.toggle('active', this.lang === 'de');
    document.getElementById('lang-btn-en')?.classList.toggle('active', this.lang === 'en');

    const btnRandom = document.getElementById('btn-hdr-random');
    if (btnRandom) {
      btnRandom.textContent =
        this.lang === 'de' ? '🎲 Zufalls-Raum' : '🎲 Random Room';
    }
    const btnPulse = document.getElementById('btn-hdr-pulse');
    if (btnPulse) {
      btnPulse.textContent =
        this.lang === 'de' ? '⚡ Testimpuls' : '⚡ Test Pulse';
    }

    const btnFireToggle = document.getElementById('btn-fire-toggle');
    if (btnFireToggle) {
      btnFireToggle.textContent = this.fireSimulationMode
        ? this.lang === 'de'
          ? '🚒 Wege: EIN'
          : '🚒 Egress: ON'
        : this.lang === 'de'
          ? '🚒 Wege: AUS'
          : '🚒 Egress: OFF';
      btnFireToggle.classList.toggle('btn-success', this.fireSimulationMode);
    }

    const footerHelp = document.getElementById('footer-help-text');
    if (footerHelp) {
      footerHelp.textContent =
        this.lang === 'de'
          ? 'Maus ziehen: Kamera / Objekt / Eck-Punkte (Skalieren) · Mausrad oder R: Objekt drehen · Klick Minimap (⇄): 2D/3D tauschen'
          : 'Drag mouse: Camera / object / corner handles (resize) · Wheel or R: Rotate object · Click Minimap (⇄): Swap 2D/3D';
    }

    const timelineTitle = document.querySelector('#pulse-timeline > summary');
    if (timelineTitle) timelineTitle.textContent = this.lang === 'de' ? 'Impulsverlauf' : 'Pulse timeline';
    document.getElementById('pulse-restart')!.textContent = this.lang === 'de' ? 'Neu starten' : 'Restart';
    document.getElementById('pulse-rate-label')!.textContent = this.lang === 'de' ? 'Tempo' : 'Speed';
    document.getElementById('pulse-seek')?.setAttribute('aria-label', this.lang === 'de' ? 'Vorschauzeit' : 'Preview time');
    const pulseDistance = document.getElementById('lbl-pulse-dist');
    if (pulseDistance) pulseDistance.textContent = `${this.lang === 'de' ? 'Laser-Impuls' : 'Laser pulse'}: ${this.pulseDistance.toFixed(2)} m`;
    this.updatePulsePlaybackControl();

    this.renderViewportHeaders();
    this.updateFloatingHud();
    this.renderLeftSidebar();
    this.renderRightSidebar();
    if (this.materialView) {
      this.updateMaterialProject();
    }
  }

  private updateMaterialProject() {
    this.materialViewport?.updateProject(this.curRoom, this.lastTrace, this.selectedMaterialItemId(), this.doorReleased,
      !this.simplePlay || this.curRoom.puzzleState.attempts > 0);
  }

  private renderSimplePlay() {
    const active = this.simplePlay && this.visitorMode && this.materialView;
    document.getElementById('studio-overlay')?.classList.toggle('simple-play-mode', active);
    const panel = document.getElementById('simple-play')!;
    panel.hidden = !active;
    if (!active) return;

    const de = this.lang === 'de';
    const step = document.getElementById('simple-play-step')!;
    const action = document.getElementById('simple-play-action')!;
    const released = this.doorReleased;
    document.getElementById('simple-play-room')!.textContent = this.curRoom.title;
    const message = this.simplePlaySolved
      ? (de ? 'Geschafft! Du hast den Raum verlassen.' : 'You did it! You escaped the room.')
      : released
        ? (de ? 'Der Spiegel hat das Licht zu den Sensoren gelenkt. Die Tür ist jetzt offen.' : 'The mirror guided the light to the sensors. The door is now open.')
        : this.curRoom.puzzleState.attempts
          ? (de ? 'Die Tür bleibt zu. Prüfe beim Bearbeiten, ob das Licht die Sensoren erreicht.' : 'The door stayed locked. In the editor, check whether the light reaches the sensors.')
          : (de ? 'Die Tür ist zu. Was passiert, wenn du das Licht einschaltest?' : 'The door is locked. What happens if you turn on the light?');
    if (step.textContent !== message) step.textContent = message;
    action.textContent = released ? (de ? 'Zur Tür gehen' : 'Walk to the door') : (de ? 'Licht einschalten' : 'Turn on the light');
    action.hidden = this.simplePlaySolved;
    document.getElementById('simple-play-edit')!.textContent = de ? 'Raum bearbeiten' : 'Edit room';
    document.getElementById('simple-play-home')!.textContent = welcomeLabel(this.lang, 'start');
  }

  private renderLeftSidebar() {
    const container = document.getElementById('sidebar-left');
    if (!container) return;
    const r = this.curRoom;

    const experienceStage = document.getElementById('experience-stage')!;
    experienceStage.hidden = this.activeTab !== 'experience';
    if (this.activeTab === 'experience') {
      this.experiencePanel.render(container, experienceStage, room => this.addExperienceRoom(room), this.lang);
      return;
    }

    if (this.activeTab === 'library') {
      this.renderLibraryLeftPanel(container);
      return;
    }

    if (this.activeTab === 'safety') {
      this.renderSafetyLeftPanel(container);
      return;
    }

    if (this.activeTab === 'world') {
      this.renderWorldAndVaultLeftPanel(container);
      return;
    }

    if (this.activeTab === 'report') {
      this.renderReportAndAiLeftPanel(container);
      return;
    }

    // Default Tab: 'studio'
    const ideaTitle = this.lang === 'de' ? r.idea.titleDe : r.idea.titleEn;
    const ideaText = this.lang === 'de' ? r.idea.textDe : r.idea.textEn;
    const ideaHint = this.lang === 'de' ? r.idea.hintDe : r.idea.hintEn;
    const ideaAha = this.lang === 'de' ? r.idea.ahaEffectDe : r.idea.ahaEffectEn;

    const themeButtonsHtml = (Object.keys(THEMES) as ThemeId[])
      .map((tId) => {
        const th = THEMES[tId];
        const label = (this.lang === 'de' ? th.nameDe : th.nameEn).split(' (')[0];
        return `<button type="button" class="theme-swatch ${
          r.theme === tId ? 'active' : ''
        }" data-theme="${tId}">
          <span class="theme-swatch-icon">${getThemeSvgThumbnail(tId)}</span>
          <span>${label}</span>
        </button>`;
      })
      .join('');

    container.innerHTML = `
      <!-- 1. Atmosphere, Show Effect & Procedural Generator -->
      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Atmosphäre & Show-Modus' : 'Atmosphere & Show Mode'}</span>
          <span class="ev-tag">Live</span>
        </div>

        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <button type="button" class="btn btn-primary" style="flex:1;" id="btn-panel-random">
            ${t(this.lang, 'btnRandomAll')}
          </button>
          <button type="button" class="btn" id="btn-panel-idea" title="${t(this.lang, 'newPuzzleStory')}" aria-label="${t(this.lang, 'newPuzzleStory')}">💡</button>
        </div>

        <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:5px;">
          ${t(this.lang, 'lblTheme')}
        </label>
        <div class="theme-swatches">${themeButtonsHtml}</div>

        <div class="form-grid" style="margin-bottom:10px;">
          <div class="form-group">
            <label><span>${t(this.lang, 'lblHaze')}</span><span class="mono" id="lbl-haze-val">${
      this.hazeIntensity
    }%</span></label>
            <input type="range" id="rng-haze" min="0" max="100" value="${this.hazeIntensity}" />
          </div>
          <div class="form-group">
            <label><span>${t(this.lang, 'lblDarkness')}</span><span class="mono" id="lbl-dark-val">${
      this.ambientDarkness
    }%</span></label>
            <input type="range" id="rng-darkness" min="10" max="95" value="${
              this.ambientDarkness
            }" />
          </div>
        </div>

        <!-- Story & Show Card -->
        <div style="background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:9px;margin-bottom:8px;">
          <div style="font-weight:600;color:var(--text);font-size:11.5px;margin-bottom:4px;">${ideaTitle}</div>
          <p style="font-size:11px;color:var(--text-secondary);margin-bottom:6px;">${ideaText}</p>
          <div style="font-size:10.5px;color:#FCD34D;margin-bottom:3px;">💡 ${ideaHint}</div>
          <div style="font-size:10.5px;color:#6EE7B7;">✨ ${ideaAha}</div>
        </div>

        <button type="button" class="btn btn-sm" style="width:100%;" id="btn-save-to-vault">
          ${t(this.lang, 'btnSaveVault')}
        </button>
      </div>

      <!-- 2. Quick Object Insert (with SVG Thumbnails) & Live Room Dimension Sliders -->
      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Raum & Schnell-Einfügen' : 'Room & Quick Insert'}</span>
          <span class="mono" id="lbl-room-dims-badge" style="font-size:10.5px;color:var(--muted);">${r.w.toFixed(1)}×${r.d.toFixed(1)}×${r.h.toFixed(1)}m</span>
        </div>

        <div class="quick-insert-grid" style="margin-bottom:10px;">
          <button type="button" class="quick-insert-tile" id="btn-quick-mirror">
            <span class="quick-insert-thumb">${getCatalogSvgThumbnail('cat-mirror-precision')}</span>
            <span class="quick-insert-label"><strong>＋ ${t(this.lang, 'quickMirror')}</strong><span>0.9×0.2m</span></span>
          </button>
          <button type="button" class="quick-insert-tile" id="btn-quick-obstacle">
            <span class="quick-insert-thumb">${getCatalogSvgThumbnail('cat-obstacle-pillar')}</span>
            <span class="quick-insert-label"><strong>＋ ${t(this.lang, 'quickObstacle')}</strong><span>0.6×0.6m</span></span>
          </button>
          <button type="button" class="quick-insert-tile" id="btn-quick-peppers">
            <span class="quick-insert-thumb">${getCatalogSvgThumbnail('cat-peppers-ghost')}</span>
            <span class="quick-insert-label"><strong>＋ Pepper’s-Ghost</strong><span>1.1×0.9m</span></span>
          </button>
          <button type="button" class="quick-insert-tile" id="btn-quick-console">
            <span class="quick-insert-thumb">${getCatalogSvgThumbnail('cat-puzzle-console')}</span>
            <span class="quick-insert-label"><strong>＋ ${t(this.lang, 'quickConsole')}</strong><span>0.8×0.7m</span></span>
          </button>
          <button type="button" class="quick-insert-tile" id="btn-quick-plate">
            <span class="quick-insert-thumb">${getCatalogSvgThumbnail('cat-pressure-plate')}</span>
            <span class="quick-insert-label"><strong>＋ ${t(this.lang, 'quickPressurePlate')}</strong><span>0.9×0.9m</span></span>
          </button>
          <button type="button" class="quick-insert-tile" id="btn-open-library">
            <span class="quick-insert-thumb">${getCatalogSvgThumbnail('cat-uv-monolith')}</span>
            <span class="quick-insert-label"><strong>${this.lang === 'de' ? 'Bibliothek' : 'Library'}</strong><span>${CATALOG_ITEMS.length} ${this.lang === 'de' ? 'Bauteile' : 'components'}</span></span>
          </button>
        </div>

        <!-- Live Room Width (X) & Room Length (Y) Sliders -->
        <div class="form-grid" style="padding-top:8px;border-top:1px solid var(--border);">
          <div class="form-group">
            <label>
              <span>${this.lang === 'de' ? 'Raumbreite (X)' : 'Room Width (X)'}</span>
              <span class="mono" id="lbl-room-w-val">${r.w.toFixed(1)} m</span>
            </label>
            <input type="range" id="rng-room-w" min="${Math.min(3.6, r.w)}" max="${Math.max(12, r.w)}" step="0.2" value="${r.w}" />
          </div>
          <div class="form-group">
            <label>
              <span>${this.lang === 'de' ? 'Raumlänge (Y)' : 'Room Length (Y)'}</span>
              <span class="mono" id="lbl-room-d-val">${r.d.toFixed(1)} m</span>
            </label>
            <input type="range" id="rng-room-d" min="${Math.min(3.6, r.d)}" max="${Math.max(12, r.d)}" step="0.2" value="${r.d}" />
          </div>
        </div>

        ${
          this.viewMode === 'expert'
            ? `
          <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr;margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
            <div class="form-group">
              <label>${t(this.lang, 'lblWidth')}</label>
              <input type="number" id="inp-room-w" step="0.2" min="${MIN_ROOM_SIDE}" max="${MAX_ROOM_SIDE}" value="${r.w}" />
            </div>
            <div class="form-group">
              <label>${t(this.lang, 'lblLength')}</label>
              <input type="number" id="inp-room-d" step="0.2" min="${MIN_ROOM_SIDE}" max="${MAX_ROOM_SIDE}" value="${r.d}" />
            </div>
            <div class="form-group">
              <label>${t(this.lang, 'lblHeight')}</label>
              <input type="number" id="inp-room-h" step="0.1" min="${MIN_ROOM_HEIGHT}" max="${MAX_ROOM_HEIGHT}" value="${r.h}" />
            </div>
          </div>
        `
            : ''
        }
      </div>

      <!-- 3. Laser Beam & Detector Logic -->
      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Laser-Quelle & Rätsel-Regel' : 'Laser Source & Puzzle Rule'}</span>
        </div>

        <div class="form-group" style="margin-bottom:8px;">
          <label>
            <span>${t(this.lang, 'lblRayAngle')}</span>
            <span class="mono" id="lbl-ray-angle-val">${r.ray.angle}°</span>
          </label>
          <input type="range" id="rng-ray-angle" min="-180" max="180" step="5" value="${r.ray.angle}" />
        </div>

        <div class="form-grid" style="margin-bottom:8px;">
          <div class="form-group">
            <label>${t(this.lang, 'lblRuleMode')}</label>
            <select id="sel-rule-mode">
              <option value="sequence" ${
                r.rule.mode === 'sequence' ? 'selected' : ''
              }>${t(this.lang, 'ruleSequence')} (${r.rule.order})</option>
              <option value="all_in_one" ${
                r.rule.mode === 'all_in_one' ? 'selected' : ''
              }>${t(this.lang, 'ruleTogether')}</option>
              <option value="single" ${
                r.rule.mode === 'single' ? 'selected' : ''
              }>${t(this.lang, 'ruleConsecutive')}</option>
            </select>
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblZoneOrder')}</label>
            <select id="sel-rule-order">
              <option value="AB" ${r.rule.order === 'AB' ? 'selected' : ''}>A → B</option>
              <option value="BA" ${r.rule.order === 'BA' ? 'selected' : ''}>B → A</option>
              <option value="ABC" ${r.rule.order === 'ABC' ? 'selected' : ''}>A → B → C</option>
              <option value="CBA" ${r.rule.order === 'CBA' ? 'selected' : ''}>C → B → A</option>
            </select>
          </div>
        </div>

        ${
          this.viewMode === 'expert'
            ? `
          <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr;margin-bottom:8px;">
            <div class="form-group">
              <label>${t(this.lang, 'lblRayX')}</label>
              <input type="number" id="inp-ray-x" step="0.1" value="${r.ray.x}" />
            </div>
            <div class="form-group">
              <label>${t(this.lang, 'lblRayY')}</label>
              <input type="number" id="inp-ray-y" step="0.1" value="${r.ray.y}" />
            </div>
            <div class="form-group">
              <label>${t(this.lang, 'lblRayZ')}</label>
              <input type="number" id="inp-ray-z" step="0.1" value="${r.ray.z}" />
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-bottom:8px;font-size:11px;color:var(--muted);">
            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="checkbox" id="chk-ray-3dz" ${r.ray.check3dZ ? 'checked' : ''} />
              ${t(this.lang, 'lblCheck3dZ')} (z)
            </label>
            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="checkbox" id="chk-ray-obs" ${r.ray.blockByObstacles ? 'checked' : ''} />
              Hindernis-Block
            </label>
          </div>
        `
            : ''
        }

        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-success btn-sm" style="flex:1;" id="btn-panel-pulse">
            ${t(this.lang, 'btnFirePulse')}
          </button>
          <button type="button" class="btn btn-sm" id="btn-panel-reset-sig">
            ${t(this.lang, 'btnResetPuzzle')}
          </button>
        </div>
      </div>
    `;

    // Bind Left Sidebar Listeners
    document.getElementById('btn-panel-random')?.addEventListener('click', () => {
      this.generateRandomRoomAndPuzzle();
    });
    document.getElementById('btn-panel-idea')?.addEventListener('click', () => {
      const nextIdea =
        PUZZLE_IDEAS_CATALOG[Math.floor(Math.random() * PUZZLE_IDEAS_CATALOG.length)];
      r.idea = { ...nextIdea };
      r.theme = nextIdea.theme;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    container.querySelectorAll('.theme-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        const th = (sw as HTMLElement).dataset.theme as ThemeId;
        if (th && THEMES[th]) {
          r.theme = th;
          this.recomputeCurrentRoom();
          this.renderAllPanels();
        }
      });
    });

    document.getElementById('rng-haze')?.addEventListener('input', (e) => {
      this.hazeIntensity = Number((e.target as HTMLInputElement).value);
      const lbl = document.getElementById('lbl-haze-val');
      if (lbl) lbl.textContent = `${this.hazeIntensity}%`;
    });
    document.getElementById('rng-darkness')?.addEventListener('input', (e) => {
      this.ambientDarkness = Number((e.target as HTMLInputElement).value);
      const lbl = document.getElementById('lbl-dark-val');
      if (lbl) lbl.textContent = `${this.ambientDarkness}%`;
    });

    document.getElementById('btn-save-to-vault')?.addEventListener('click', () => {
      this.saveCurrentRoomToVault();
      this.activeTab = 'world';
      this.renderAllPanels();
    });

    document.getElementById('btn-quick-mirror')?.addEventListener('click', () => {
      this.placeCatalogEntryInRoom(CATALOG_ITEMS[0]);
    });
    document.getElementById('btn-quick-obstacle')?.addEventListener('click', () => {
      const obsEntry = CATALOG_ITEMS.find((c) => c.catalogId === 'cat-obstacle-pillar') || CATALOG_ITEMS[9];
      this.placeCatalogEntryInRoom(obsEntry);
    });
    document.getElementById('btn-quick-peppers')?.addEventListener('click', () => {
      const pepEntry = CATALOG_ITEMS.find((c) => c.catalogId === 'cat-peppers-ghost') || CATALOG_ITEMS[2];
      this.placeCatalogEntryInRoom(pepEntry);
    });
    document.getElementById('btn-quick-console')?.addEventListener('click', () => {
      const consoleEntry = CATALOG_ITEMS.find((c) => c.catalogId === 'cat-puzzle-console') || CATALOG_ITEMS[3];
      this.placeCatalogEntryInRoom(consoleEntry);
    });
    document.getElementById('btn-quick-plate')?.addEventListener('click', () => {
      const plateEntry = CATALOG_ITEMS.find((c) => c.catalogId === 'cat-pressure-plate') || CATALOG_ITEMS[4];
      this.placeCatalogEntryInRoom(plateEntry);
    });
    document.getElementById('btn-open-library')?.addEventListener('click', () => {
      this.activeTab = 'library';
      this.renderAllPanels();
    });

    document.getElementById('rng-room-w')?.addEventListener('input', (e) => {
      r.w = +Math.max(MIN_ROOM_SIDE, Math.min(MAX_ROOM_SIDE, Number((e.target as HTMLInputElement).value) || 6)).toFixed(1);
      this.clampRoomEntitiesToRoomBounds();
      const lbl = document.getElementById('lbl-room-w-val');
      if (lbl) lbl.textContent = `${r.w.toFixed(1)} m`;
      const badge = document.getElementById('lbl-room-dims-badge');
      if (badge) badge.textContent = `${r.w.toFixed(1)}×${r.d.toFixed(1)}×${r.h.toFixed(1)}m`;
      this.recomputeCurrentRoom();
      this.updateFloatingHud();
    });
    document.getElementById('rng-room-d')?.addEventListener('input', (e) => {
      r.d = +Math.max(MIN_ROOM_SIDE, Math.min(MAX_ROOM_SIDE, Number((e.target as HTMLInputElement).value) || 5)).toFixed(1);
      this.clampRoomEntitiesToRoomBounds();
      const lbl = document.getElementById('lbl-room-d-val');
      if (lbl) lbl.textContent = `${r.d.toFixed(1)} m`;
      const badge = document.getElementById('lbl-room-dims-badge');
      if (badge) badge.textContent = `${r.w.toFixed(1)}×${r.d.toFixed(1)}×${r.h.toFixed(1)}m`;
      this.recomputeCurrentRoom();
      this.updateFloatingHud();
    });

    document.getElementById('inp-room-w')?.addEventListener('change', (e) => {
      r.w = Math.max(MIN_ROOM_SIDE, Math.min(MAX_ROOM_SIDE, Number((e.target as HTMLInputElement).value) || 6));
      this.clampRoomEntitiesToRoomBounds();
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('inp-room-d')?.addEventListener('change', (e) => {
      r.d = Math.max(MIN_ROOM_SIDE, Math.min(MAX_ROOM_SIDE, Number((e.target as HTMLInputElement).value) || 5));
      this.clampRoomEntitiesToRoomBounds();
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('inp-room-h')?.addEventListener('change', (e) => {
      r.h = Math.max(MIN_ROOM_HEIGHT, Math.min(MAX_ROOM_HEIGHT, Number((e.target as HTMLInputElement).value) || 3));
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    document.getElementById('rng-ray-angle')?.addEventListener('input', (e) => {
      r.ray.angle = Number((e.target as HTMLInputElement).value) || 0;
      const lbl = document.getElementById('lbl-ray-angle-val');
      if (lbl) lbl.textContent = `${r.ray.angle}°`;
      this.recomputeCurrentRoom();
      this.updateFloatingHud();
    });
    document.getElementById('inp-ray-x')?.addEventListener('input', (e) => {
      r.ray.x = Number((e.target as HTMLInputElement).value) || 1;
      this.recomputeCurrentRoom();
    });
    document.getElementById('inp-ray-y')?.addEventListener('input', (e) => {
      r.ray.y = Number((e.target as HTMLInputElement).value) || 1;
      this.recomputeCurrentRoom();
    });
    document.getElementById('inp-ray-z')?.addEventListener('input', (e) => {
      r.ray.z = Number((e.target as HTMLInputElement).value) || 1.0;
      this.recomputeCurrentRoom();
    });
    document.getElementById('chk-ray-3dz')?.addEventListener('change', (e) => {
      r.ray.check3dZ = (e.target as HTMLInputElement).checked;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('chk-ray-obs')?.addEventListener('change', (e) => {
      r.ray.blockByObstacles = (e.target as HTMLInputElement).checked;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('sel-rule-mode')?.addEventListener('change', (e) => {
      r.rule.mode = (e.target as HTMLSelectElement).value as WorldRoom['rule']['mode'];
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('sel-rule-order')?.addEventListener('change', (e) => {
      r.rule.order = (e.target as HTMLSelectElement).value;
      r.zones.count = r.rule.order.length === 3 ? '3' : '2';
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('btn-panel-pulse')?.addEventListener('click', () => {
      this.triggerTestPulse();
    });
    document.getElementById('btn-panel-reset-sig')?.addEventListener('click', () => {
      r.puzzleState = { step: 0, consecutiveHits: 0, attempts: 0, active: false };
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
  }

  private renderLibraryLeftPanel(container: HTMLElement) {
    const de = this.lang === 'de';
    const categories: Array<{ id: 'all' | CatalogEntry['category']; labelDe: string; labelEn: string }> = [
      { id: 'all', labelDe: `Alle (${CATALOG_ITEMS.length})`, labelEn: `All (${CATALOG_ITEMS.length})` },
      { id: 'electrical', labelDe: 'Technik', labelEn: 'Electrical' },
      { id: 'optics', labelDe: 'Optik', labelEn: 'Optics' },
      { id: 'puzzle', labelDe: 'Rätsel', labelEn: 'Puzzles' },
      { id: 'safety', labelDe: 'Sicherheit', labelEn: 'Safety' },
      { id: 'atmosphere', labelDe: 'Effekte', labelEn: 'Effects' },
      { id: 'obstacle', labelDe: 'Baukörper', labelEn: 'Obstacles' },
      { id: 'furniture', labelDe: 'Einrichtung', labelEn: 'Furniture' },
      { id: 'decor', labelDe: 'Dekoration', labelEn: 'Decoration' },
    ];

    const filterBtns = categories
      .map(
        (cat) => `
      <button type="button" class="btn btn-xs ${
        this.catalogFilter === cat.id ? 'btn-primary' : ''
      }" data-cat-filter="${cat.id}" aria-pressed="${this.catalogFilter === cat.id}">
        ${this.lang === 'de' ? cat.labelDe : cat.labelEn}
      </button>
    `
      )
      .join('');

    const filtered = CATALOG_ITEMS.filter(
      (c) => this.catalogFilter === 'all' || c.category === this.catalogFilter
    ).sort((left, right) => (de ? left.nameDe : left.nameEn)
      .localeCompare(de ? right.nameDe : right.nameEn, this.lang, { sensitivity: 'base' }));

    const cardsHtml = filtered
      .map((item) => {
        const name = this.lang === 'de' ? item.nameDe : item.nameEn;
        const desc = this.lang === 'de' ? item.descDe : item.descEn;
        const scen = this.lang === 'de' ? item.scenarioDe : item.scenarioEn;
        const category = categories.find(value => value.id === item.category)!;
        const measures = [item.w, item.d, item.h].map(value => value.toLocaleString(this.lang)).join(' × ');
        const specs: [string, string | number | undefined, string][] = [
          [de ? 'Leistungsaufnahme' : 'Power', item.specs.powerW, ' W'],
          [de ? 'Mittlere Betriebszeit zwischen Ausfällen (MTBF)' : 'Mean time between failures (MTBF)', item.specs.mtbfHours, ' h'],
          [de ? 'Brandlastklasse' : 'Fire load class', item.specs.fireLoadClass, ''],
          [de ? 'Rückstellzeit' : 'Reset time', item.specs.resetTimeSec, ' s'],
          [de ? 'IP-Schutzart' : 'IP rating', item.specs.ipRating, '']
        ];

        return `
        <div class="catalog-card" draggable="true" data-cat-id="${item.catalogId}">
          <div class="catalog-tile-row">
            <div class="catalog-thumb-box">
              ${getCatalogSvgThumbnail(item.catalogId)}
            </div>
            <div class="catalog-tile-body">
              <div class="catalog-card-header">
                <span class="catalog-card-title">${name}</span>
                <span class="catalog-kind">${de ? category.labelDe : category.labelEn}</span>
              </div>
              <p class="catalog-short-desc">${measures} m <span aria-label="${de ? 'Breite, Tiefe, Höhe' : 'Width, depth, height'}">${de ? '(B × T × H)' : '(W × D × H)'}</span></p>
            </div>
          </div>
          <div class="catalog-tile-actions">
            <details class="catalog-details">
              <summary>${de ? 'Einsatz und technische Daten' : 'Usage and specifications'}</summary>
              <p>${desc}</p><p>${scen}</p>
              <dl>${specs.map(([label, value, unit]) => `<dt>${label}</dt><dd>${value == null ? (de ? 'Keine Angabe' : 'Unspecified') : `${value}${unit}`}</dd>`).join('')}</dl>
            </details>
          </div>
          <div class="catalog-tile-actions">
            <button type="button" class="btn btn-primary btn-xs btn-place-cat" data-cat-id="${
              item.catalogId
            }" >
              ${t(this.lang, 'btnPlaceInRoom')}
            </button>
          </div>
        </div>
      `;
      })
      .join('');

    container.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>${t(this.lang, 'libraryTitle')}</span>
        </div>
        <p style="font-size:11px;color:var(--muted);margin-bottom:8px;">${t(
          this.lang,
          'librarySubtitle'
        )}</p>
        <label for="catalog-search">${this.lang === 'de' ? 'Bauteile suchen' : 'Search components'}</label>
        <input id="catalog-search" type="search" autocomplete="off" />
        <p id="catalog-results" class="vp-note" aria-live="polite"></p>
        <div class="catalog-filter-row">${filterBtns}</div>
        <div class="catalog-list">${cardsHtml}</div>
      </div>
    `;

    const search = container.querySelector<HTMLInputElement>('#catalog-search')!;
    const results = container.querySelector<HTMLElement>('#catalog-results')!;
    const normalizeSearch = (value: string) => value.toLocaleLowerCase(this.lang)
      .normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ß/g, 'ss');
    const searchCards = () => {
      this.catalogQuery = search.value;
      const query = normalizeSearch(search.value.trim()).split(/\s+/).filter(Boolean);
      let count = 0;
      for (const card of container.querySelectorAll<HTMLElement>('.catalog-card[data-cat-id]')) {
        const item = filtered.find(entry => entry.catalogId === card.dataset.catId)!;
        const searchable = normalizeSearch([
          item.catalogId, item.nameDe, item.nameEn, item.descDe, item.descEn, item.scenarioDe, item.scenarioEn
        ].join(' '));
        card.hidden = !query.every(word => searchable.includes(word));
        if (!card.hidden) count++;
      }
      results.textContent = count === 0
        ? de ? 'Keine Treffer. Ändere den Suchbegriff oder wähle „Alle“.'
          : 'No matching components. Change your search or select “All”.'
        : `${count} ${this.lang === 'de' ? count === 1 ? 'Bauteil' : 'Bauteile' : count === 1 ? 'component' : 'components'}`;
    };
    search.value = this.catalogQuery;
    search.addEventListener('input', searchCards);
    searchCards();

    container.querySelectorAll('[data-cat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const category = categories.find(cat => cat.id === (btn as HTMLElement).dataset.catFilter);
        if (!category) return;
        this.catalogFilter = category.id;
        this.renderLeftSidebar();
        container.querySelector<HTMLElement>('[data-cat-filter][aria-pressed="true"]')?.focus();
      });
    });

    container.querySelectorAll('.catalog-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        const dragEv = e as DragEvent;
        const catId = (card as HTMLElement).dataset.catId || '';
        dragEv.dataTransfer?.setData('text/plain', catId);
      });
    });

    container.querySelectorAll('.btn-place-cat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const catId = (btn as HTMLElement).dataset.catId;
        const entry = CATALOG_ITEMS.find((c) => c.catalogId === catId);
        if (entry) {
          this.placeCatalogEntryInRoom(entry);
          container.querySelector<HTMLElement>('.btn-place-cat[data-cat-id="' + entry.catalogId + '"]')?.focus();
        }
      });
    });
  }

  private renderSafetyLeftPanel(container: HTMLElement) {
    const r = this.curRoom;
    const fa = this.lastFireAnalysis;
    const recs = this.lang === 'de' ? fa.recommendationsDe : fa.recommendationsEn;
    const de = this.lang === 'de';

    const statusBadge =
      fa.overallStatus === 'safe'
        ? `<span class="badge badge-PASS">${t(this.lang, 'modelPass')}</span>`
        : fa.overallStatus === 'warn'
          ? `<span class="badge badge-WARN">${t(this.lang, 'warning')}</span>`
          : `<span class="badge badge-FAIL">${t(this.lang, 'critical')}</span>`;

    container.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Notausgang & Fluchtwege' : 'Emergency Exit & Egress'}</span>
          ${statusBadge}
        </div>
        <p style="font-size:11px;color:var(--muted);margin-bottom:10px;">${t(
          this.lang,
          'safetyDisclaimer'
        )}</p>

        <button type="button" class="btn btn-success" style="width:100%;margin-bottom:12px;" id="btn-auto-opt-safety">
          ${t(this.lang, 'btnAutoOptimizeSafety')}
        </button>

        <div class="form-grid" style="margin-bottom:8px;">
          <div class="form-group">
            <label>${t(this.lang, 'lblExitWall')}</label>
            <select id="sel-exit-wall">
              <option value="north" ${r.emergencyExit.wall === 'north' ? 'selected' : ''}>${t(this.lang, 'north')} (y=0)</option>
              <option value="south" ${r.emergencyExit.wall === 'south' ? 'selected' : ''}>${t(this.lang, 'south')} (y=d)</option>
              <option value="west" ${r.emergencyExit.wall === 'west' ? 'selected' : ''}>${t(this.lang, 'west')} (x=0)</option>
              <option value="east" ${r.emergencyExit.wall === 'east' ? 'selected' : ''}>${t(this.lang, 'east')} (x=w)</option>
            </select>
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblExitWidth')}</label>
            <input type="number" id="inp-exit-width" step="0.001" min="0.01" max="30" value="${
              r.emergencyExit.width
            }" />
          </div>
          <div class="form-group">
            <label for="inp-exit-offset">${de ? 'Notausgang · Abstand' : 'Emergency exit · offset'} (m)</label>
            <input type="number" id="inp-exit-offset" step="0.001" value="${r.emergencyExit.offset}" />
          </div>
          <div class="form-group">
            <label for="inp-exit-height">${de ? 'Notausgang · Höhe' : 'Emergency exit · height'} (m)</label>
            <input type="number" id="inp-exit-height" step="0.001" min="0.01" value="${r.emergencyExit.height}" />
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblDoorWall')}</label>
            <select id="sel-door-wall">
              <option value="south" ${r.door.wall === 'south' ? 'selected' : ''}>${t(this.lang, 'south')}</option>
              <option value="north" ${r.door.wall === 'north' ? 'selected' : ''}>${t(this.lang, 'north')}</option>
              <option value="west" ${r.door.wall === 'west' ? 'selected' : ''}>${t(this.lang, 'west')}</option>
              <option value="east" ${r.door.wall === 'east' ? 'selected' : ''}>${t(this.lang, 'east')}</option>
            </select>
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblDoorWidth')}</label>
            <input type="number" id="inp-door-width" step="0.001" min="0.01" max="30" value="${r.door.width}" />
          </div>
          <div class="form-group">
            <label for="inp-door-offset">${de ? 'Haupttür · Abstand' : 'Main door · offset'} (m)</label>
            <input type="number" id="inp-door-offset" step="0.001" value="${r.door.offset}" />
          </div>
          <div class="form-group">
            <label for="inp-door-height">${de ? 'Haupttür · Höhe' : 'Main door · height'} (m)</label>
            <input type="number" id="inp-door-height" step="0.001" min="0.01" value="${r.door.height}" />
          </div>
        </div>

        <p id="opening-input-status" class="vp-note" role="status"></p>

        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;font-size:11px;color:var(--text-secondary);">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="chk-exit-sign" ${
              r.emergencyExit.illuminatedSign ? 'checked' : ''
            } />
            ${t(this.lang, 'lblExitSign')}
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="chk-exit-failsafe" ${
              r.emergencyExit.failSafeUnlocked ? 'checked' : ''
            } />
            ${t(this.lang, 'lblExitFailSafe')}
          </label>
        </div>

        ${recs
          .map(
            (rec) => `
          <div class="diag-item ${
            fa.overallStatus === 'safe' ? 'pass' : fa.overallStatus === 'warn' ? 'warn' : 'fail'
          }">${rec}</div>
        `
          )
          .join('')}
      </div>
    `;

    document.getElementById('btn-auto-opt-safety')?.addEventListener('click', () => {
      this.runAutoOptimizeFireSafety();
    });
    document.getElementById('sel-exit-wall')?.addEventListener('change', (e) => {
      r.emergencyExit.wall = (e.target as HTMLSelectElement).value as WallSide;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    document.getElementById('sel-door-wall')?.addEventListener('change', (e) => {
      r.door.wall = (e.target as HTMLSelectElement).value as WallSide;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    for (const [id, opening, field] of [
      ['inp-exit-width', r.emergencyExit, 'width'],
      ['inp-door-width', r.door, 'width'],
      ['inp-exit-offset', r.emergencyExit, 'offset'],
      ['inp-exit-height', r.emergencyExit, 'height'],
      ['inp-door-offset', r.door, 'offset'],
      ['inp-door-height', r.door, 'height']
    ] as const) {
      document.getElementById(id)?.addEventListener('change', event => {
        const input = event.target as HTMLInputElement;
        const value = input.valueAsNumber;
        const min = field === 'offset' ? -30 : 0.01;
        if (!Number.isFinite(value) || value < min || value > 30) {
          input.value = String(opening[field]);
          container.querySelector<HTMLElement>('#opening-input-status')!.textContent = de
            ? `Wert zwischen ${min} und 30 m eingeben. Das bisherige Maß bleibt erhalten.`
            : `Enter a value between ${min} and 30 m. The previous dimension was retained.`;
          return;
        }
        opening[field] = value;
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      });
    }
    document.getElementById('chk-exit-sign')?.addEventListener('change', (e) => {
      r.emergencyExit.illuminatedSign = (e.target as HTMLInputElement).checked;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
    document.getElementById('chk-exit-failsafe')?.addEventListener('change', (e) => {
      r.emergencyExit.failSafeUnlocked = (e.target as HTMLInputElement).checked;
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });
  }

  private saveCurrentRoomToVault() {
    const r = this.curRoom;
    const entry: VaultEntry = {
      commissioningCircuit: structuredClone(r.commissioningCircuit),
      experienceDesign: structuredClone(r.experienceDesign),
      clearanceMargin: r.clearanceMargin,
      id: `vault-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
      title: `${r.title} (${r.idea.titleDe.replace('Rätsel-Konzept: ', '')})`,
      rating: 5,
      notes: `${r.modules.length} Module, ${this.lastTrace.hits.length} Reflexionen, Brandschutz: ${this.lastFireAnalysis.overallStatus.toUpperCase()}`,
      idea: { ...r.idea },
      theme: r.theme,
      room: { w: r.w, d: r.d, h: r.h },
      modules: JSON.parse(JSON.stringify(r.modules)),
      obstacles: JSON.parse(JSON.stringify(r.obstacles)),
      door: { ...r.door },
      emergencyExit: { ...r.emergencyExit },
      ray: { ...r.ray },
      zones: { ...r.zones },
      rule: { ...r.rule },
      verificationPassed:
        this.lastIssues.length === 0 && this.lastFireAnalysis.overallStatus === 'safe',
    };
    this.vaultEntries.unshift(entry);
    this.saveVaultToStorage();
  }

  private renderWorldAndVaultLeftPanel(container: HTMLElement) {
    const roomsListHtml = this.worldRooms
      .map((rm, idx) => {
        const solved = rm.puzzleState?.active;
        return `
        <div class="catalog-card" style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;${
          idx === this.activeRoomIdx ? 'border-color:var(--border-focus);background:#182030;' : ''
        }" data-switch-room="${idx}">
          <div>
            <div style="font-weight:600;font-size:12px;">${solved ? '🔓' : '🟢'} ${rm.title}</div>
            <div style="font-size:10.5px;color:var(--muted);">${rm.w}×${rm.d}×${rm.h} m · ${
              rm.modules.length
            } ${t(this.lang, 'componentsCount')}</div>
          </div>
          <span class="badge ${solved ? 'badge-PASS' : 'badge-WARN'}">${
          t(this.lang, solved ? 'unlocked' : 'active')
        }</span>
        </div>
      `;
      })
      .join('');

    const vaultCards = this.vaultEntries
      .map(
        (v, idx) => `
      <div class="catalog-card" style="cursor:default;">
        <div class="catalog-card-header">
          <strong style="font-size:11.5px;" data-vault-title="${idx}"></strong>
          <span class="badge ${v.verificationPassed ? 'badge-PASS' : 'badge-WARN'}">${
            t(this.lang, v.verificationPassed ? 'verified' : 'draft')
          }</span>
        </div>
        <p style="font-size:10.5px;color:var(--muted);margin-bottom:6px;" data-vault-notes="${idx}"></p>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-primary btn-sm btn-vault-load" data-v-idx="${idx}" style="flex:1;">
            ${this.lang === 'de' ? 'In Raum laden' : 'Load into Room'}
          </button>
          <button type="button" class="btn btn-danger btn-sm btn-vault-del" title="${t(this.lang, 'removeVaultItem')}" aria-label="${t(this.lang, 'removeVaultItem')}" data-v-idx="${idx}">🗑</button>
        </div>
      </div>
    `
      )
      .join('');

    container.innerHTML = `
      <div id="local-project-panel"></div>
      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Multi-Raum-Architektur' : 'Multi-Room Graph'}</span>
          <button type="button" class="btn btn-xs" id="btn-panel-add-room">${t(
            this.lang,
            'btnAddRoom'
          )}</button>
        </div>
        <div class="catalog-list">${roomsListHtml}</div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>${t(this.lang, 'vaultTitle')}</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" style="width:100%;margin-bottom:8px;" id="btn-vault-save-now">
          ${t(this.lang, 'btnSaveVault')}
        </button>
        <div class="catalog-list">${vaultCards}</div>
      </div>
    `;

    this.vaultEntries.forEach((entry, idx) => {
      container.querySelector<HTMLElement>(`[data-vault-title="${idx}"]`)!.textContent = entry.title;
      container.querySelector<HTMLElement>(`[data-vault-notes="${idx}"]`)!.textContent = entry.notes;
    });
    renderProjectPanel(container.querySelector<HTMLElement>('#local-project-panel')!, this.lang, {
      rooms: () => this.worldRooms,
      open: rooms => this.openWorkspace(rooms),
      create: name => {
        const room = createInitialRooms()[0];
        room.id = 'room-' + crypto.randomUUID();
        room.title = name.trim();
        room.modules = [];
        room.obstacles = [];
        room.puzzleState = { attempts: 0, active: false };
        this.openWorkspace(restoreProject(captureProject([room])));
      }
    });

    container.querySelectorAll('[data-switch-room]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number((el as HTMLElement).dataset.switchRoom);
        if (Number.isInteger(idx)) {
          this.activeRoomIdx = idx;
          this.recomputeCurrentRoom();
          this.renderAllPanels();
        }
      });
    });

    document.getElementById('btn-panel-add-room')?.addEventListener('click', () => {
      this.appendNextRoom();
    });

    document.getElementById('btn-vault-save-now')?.addEventListener('click', () => {
      this.saveCurrentRoomToVault();
      this.renderLeftSidebar();
    });

    container.querySelectorAll('.btn-vault-load').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.vIdx);
        const v = this.vaultEntries[idx];
        if (!v) return;
        try {
          const template: WorldRoom = {
            id: this.curRoom.id, title: this.curRoom.title, ...v.room, theme: v.theme, idea: v.idea,
            modules: v.modules, obstacles: v.obstacles, door: v.door, emergencyExit: v.emergencyExit,
            ray: v.ray, zones: v.zones, rule: v.rule, commissioningCircuit: v.commissioningCircuit,
            experienceDesign: v.experienceDesign, clearanceMargin: v.clearanceMargin,
            puzzleState: { attempts: 0, active: false },
          };
          this.worldRooms[this.activeRoomIdx] = restoreProject(captureProject([template]))[0];
        } catch {
          this.showNotice(lang => lang === 'de' ? 'Diese Raumvorlage enthält ungültige Projektdaten.'
            : 'This room template contains invalid project data.');
          return;
        }
        this.selectedItem = null;
        this.eventLog = [];
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      });
    });

    container.querySelectorAll('.btn-vault-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.vIdx);
        this.vaultEntries.splice(idx, 1);
        this.saveVaultToStorage();
        this.renderLeftSidebar();
      });
    });
  }

  private createVariantSnapshot(label: 'A' | 'B'): VariantSnapshot {
    const r = this.curRoom;
    const sample = EscapeGeometry.samplePointAlongPath(this.lastTrace.path, 999);
    return {
      label,
      timestamp: new Date().toLocaleTimeString(),
      room: { w: r.w, d: r.d, h: r.h },
      moduleCount: r.modules.length,
      obstacleCount: r.obstacles.length,
      reflectionCount: this.lastTrace.hits.length,
      rayPathLengthM: +sample.totalLength.toFixed(2),
      zonesHit: this.lastZoneInfo.hits.map((h) => h.id),
      issuesCount: this.lastIssues.length,
      maxEscapePathM: this.lastFireAnalysis.maxPathLengthM,
      minEscapeClearanceM: this.lastFireAnalysis.minMeasuredCorridorM,
      allStationsReachable: this.lastFireAnalysis.allStationsReachable,
      modules: JSON.parse(JSON.stringify(r.modules)),
    };
  }

  private renderReportAndAiLeftPanel(container: HTMLElement) {
    const va = this.variantA;
    const vb = this.variantB;

    let diffHtml = `<div style="font-size:11px;color:var(--muted);margin-bottom:8px;">${
      this.lang === 'de'
        ? 'Speichere zwei Planungsstände als Variante A und B, um Strahllänge, Reflexionen und Fluchtweg-Kennzahlen direkt zu vergleichen.'
        : 'Save two layout states as Variant A and B to compare beam length, reflections, and egress metrics side by side.'
    }</div>`;

    if (va && vb) {
      diffHtml = `
        <table class="metric-table mono" style="margin-bottom:8px;">
          <thead>
            <tr><th>${t(this.lang, 'metric')}</th><th>Var A</th><th>Var B</th><th>Δ</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>${t(this.lang, 'reflections')}</td>
              <td>${va.reflectionCount}</td>
              <td>${vb.reflectionCount}</td>
              <td>${vb.reflectionCount - va.reflectionCount}</td>
            </tr>
            <tr>
              <td>${t(this.lang, 'beamLength')} (m)</td>
              <td>${va.rayPathLengthM}</td>
              <td>${vb.rayPathLengthM}</td>
              <td>${(vb.rayPathLengthM - va.rayPathLengthM).toFixed(2)}</td>
            </tr>
            <tr>
              <td>${t(this.lang, 'maxEgressPath')} (m)</td>
              <td>${va.maxEscapePathM}</td>
              <td>${vb.maxEscapePathM}</td>
              <td>${(vb.maxEscapePathM - va.maxEscapePathM).toFixed(2)}</td>
            </tr>
            <tr>
              <td>${t(this.lang, 'minCorridorWidth')} (m)</td>
              <td>${va.minEscapeClearanceM}</td>
              <td>${vb.minEscapeClearanceM}</td>
              <td>${(vb.minEscapeClearanceM - va.minEscapeClearanceM).toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    container.innerHTML = `
      <div id="verified-planning"></div>
      <div id="commissioning-editor"></div>
      <div id="bill-of-materials"></div>
      <div class="card">
        <div class="card-title">
          <span>${t(this.lang, 'variantComparison')}</span>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:8px;">
          <button type="button" class="btn btn-sm" style="flex:1;" id="btn-var-a">${t(
            this.lang,
            'btnSaveVarA'
          )} ${va ? '✓' : ''}</button>
          <button type="button" class="btn btn-sm" style="flex:1;" id="btn-var-b">${t(
            this.lang,
            'btnSaveVarB'
          )} ${vb ? '✓' : ''}</button>
        </div>
        ${diffHtml}
      </div>

      <div class="card">
        <div class="card-title">
          <span>Firebase AI Logic · Hybrid</span>
        </div>
        <p>${this.lang === 'de' ? 'Vorschläge zu berechneten Modellbefunden. Nur numerische Summen und boolesche Ergebnisse werden übergeben.' : 'Suggestions for computed model findings. Only numerical summaries and boolean results are shared.'}</p>
        <label for="ai-domain">${this.lang === 'de' ? 'Analyse' : 'Analysis'}</label>
        <select id="ai-domain">
          <option value="route">${this.lang === 'de' ? 'Wegmodell' : 'Route model'}</option>
          <option value="optics">${this.lang === 'de' ? 'Strahlenoptik' : 'Ray optics'}</option>
        </select>
        <label><input type="checkbox" id="ai-cloud-consent"> ${this.lang === 'de' ? 'Cloud-Fallback für diese Anfrage erlauben' : 'Allow cloud fallback for this request'}</label>
        <button type="button" class="btn btn-primary btn-sm" id="btn-ai-think" ${this.aiBusy ? 'disabled' : ''}>
          ${this.lang === 'de' ? 'Vorschlag erstellen' : 'Generate suggestion'}
        </button>
        <p id="ai-output" role="status" aria-live="polite"></p>
      </div>
    `;

    renderBillOfMaterials(container.querySelector<HTMLElement>('#bill-of-materials')!, this.worldRooms, this.lang);
    this.commissioningPanel.render(container.querySelector<HTMLElement>('#commissioning-editor')!, this.lang, {
      room: () => this.curRoom,
      analysis: () => this.lastPlanning,
      save: circuit => {
        this.curRoom.commissioningCircuit = circuit;
        this.recordWorkspace();
      }
    });
    this.verifiedPanel.render(container.querySelector<HTMLElement>('#verified-planning')!, this.lang, {
      room: () => this.curRoom,
      analysis: () => this.lastPlanning,
      margin: () => this.curRoom.clearanceMargin ?? this.clearanceMargin,
      addRoom: room => {
        if (this.worldRooms.length >= 20) throw new Error(t(this.lang, 'roomLimit'));
        this.worldRooms.push(room);
        this.activeRoomIdx = this.worldRooms.length - 1;
        this.selectedItem = room.modules.length ? { kind: 'module', index: 0 } : null;
        this.eventLog = [];
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      },
      replaceRoom: room => {
        this.worldRooms[this.activeRoomIdx] = room;
        this.eventLog = [];
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      },
      refresh: () => this.renderLeftSidebar()
    });

    document.getElementById('btn-var-a')?.addEventListener('click', () => {
      this.variantA = this.createVariantSnapshot('A');
      this.renderLeftSidebar();
    });
    document.getElementById('btn-var-b')?.addEventListener('click', () => {
      this.variantB = this.createVariantSnapshot('B');
      this.renderLeftSidebar();
    });

    const aiOutput = document.getElementById('ai-output');
    if (aiOutput) aiOutput.textContent = this.aiOutputText;
    document.getElementById('btn-ai-think')?.addEventListener('click', async () => {
      const domain = (document.getElementById('ai-domain') as HTMLSelectElement).value === 'optics' ? 'optics' : 'route';
      const allowCloud = (document.getElementById('ai-cloud-consent') as HTMLInputElement).checked;
      const facts: Record<string, boolean | number> = domain === 'optics'
        ? { valid: this.lastTrace.valid, reflections: this.lastTrace.hits.length }
        : {
            allStationsReachable: this.lastFireAnalysis.allStationsReachable,
            allExitsClear: this.lastFireAnalysis.allExitsClear,
            bottlenecks: this.lastFireAnalysis.bottlenecks.length
          };
      this.aiBusy = true;
      this.aiOutputText = this.lang === 'de' ? 'Anfrage läuft …' : 'Request in progress…';
      this.renderLeftSidebar();
      try {
        const advice = await requestPlanningAdvice(domain, facts, this.lang, allowCloud, fraction => {
          this.aiOutputText = `${t(this.lang, 'modelLoading')}: ${Math.round(fraction * 100)}%`;
          const output = document.getElementById('ai-output');
          if (output) output.textContent = this.aiOutputText;
        });
        this.aiOutputText = `[${advice.source}] ${advice.action} · ${advice.explanation}`;
      } catch (error) {
        this.aiOutputText = localizeAdviceError(this.lang, error);
      } finally {
        this.aiBusy = false;
        this.renderLeftSidebar();
      }
    });
  }

  private renderRightSidebar() {
    const container = document.getElementById('sidebar-right');
    if (!container) return;
    if (this.activeTab === 'experience') {
      container.innerHTML = `<section class="card">
        <div class="card-title">${t(this.lang, 'projectStatusHeading')}</div>
        <p class="vp-note">${t(this.lang, 'projectPreviewNote')}</p>
        <p class="vp-note">${t(this.lang, 'projectDemoNote')}</p>
      </section>`;
      return;
    }


    const r = this.curRoom;
    const sel = this.getSelectedStudioItem();
    const fa = this.lastFireAnalysis;
    const sample = EscapeGeometry.samplePointAlongPath(this.lastTrace.path, 999);

    // =========================================================================
    // STUDIO MODE (STANDARD): Universal Scaling, Rotation, Auto-Aim & Object List
    // =========================================================================
    if (this.viewMode === 'studio') {
      let directControlHtml = `
        <div style="font-size:11.5px;color:var(--muted);padding:8px 0;">
          ${
            this.lang === 'de'
              ? 'Klicke ein Objekt im 3D-Raum, in der 2D-Minimap oder unten in der Liste an, um Größe, Drehung oder Ziel-Ausrichtung anzupassen.'
              : 'Click any object in the 3D view, 2D minimap, or list below to adjust its size, rotation, or target alignment.'
          }
        </div>
      `;

      if (sel) {
        const isMirror = sel.type === 'mirror';
        const curAngle = Math.round(sel.angle || 0);
        const thumbSvg = getStudioItemThumbnail(sel);

        // Other mirrors for explicit auto-aim dropdown
        const otherMirrorOpts = r.modules
          .filter((m) => m.type === 'mirror' && m !== sel)
          .map((m) => `<option value="mirror:${m.id}">🪞 ${m.name}</option>`)
          .join('');

        directControlHtml = `
          <!-- Selected Object Header with SVG Thumbnail -->
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
            <div class="catalog-thumb-box" style="width:42px;height:42px;">
              ${thumbSvg}
            </div>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:3px;">
                <span style="font-size:10.5px;color:var(--muted);">${t(this.lang, 'lblName')}</span>
                <span class="ev-tag" id="lbl-sel-dims-tag">${sel.w.toFixed(2)}×${sel.d.toFixed(2)}×${sel.h.toFixed(2)}m</span>
              </div>
              <input type="text" id="inp-sel-name" value="${sel.name}" />
            </div>
          </div>

          ${
            isMirror
              ? `
            <!-- SMART COMFORT: Auto-Aim Mirror Beam at Target -->
            <div class="auto-aim-box">
              <div class="auto-aim-title">
                <span>🎯 ${
                  this.lang === 'de'
                    ? 'Strahl automatisch richten auf:'
                    : 'Auto-Aim Beam at Target:'
                }</span>
              </div>
              <div style="display:flex;gap:5px;">
                <select id="sel-auto-aim-target" style="flex:1;">
                  <option value="next-mirror">${
                    this.lang === 'de' ? '🪞 Nächster Spiegel' : '🪞 Next Mirror'
                  }</option>
                  <option value="zone-A">🟢 ${t(this.lang, 'detectorZone')} A (${r.zones.ax.toFixed(1)}, ${r.zones.ay.toFixed(1)})</option>
                  <option value="zone-B">🟢 ${t(this.lang, 'detectorZone')} B (${r.zones.bx.toFixed(1)}, ${r.zones.by.toFixed(1)})</option>
                  ${
                    r.zones.count === '3'
                      ? `<option value="zone-C">🟢 ${t(this.lang, 'detectorZone')} C (${r.zones.cx.toFixed(1)}, ${r.zones.cy.toFixed(1)})</option>`
                      : ''
                  }
                  ${otherMirrorOpts}
                </select>
                <button type="button" class="btn btn-primary btn-xs" id="btn-auto-aim-apply">
                  🎯 ${this.lang === 'de' ? 'Ausrichten' : 'Aim'}
                </button>
              </div>
            </div>
          `
              : ''
          }

          <!-- UNIVERSAL SCALING (Größer/Kleiner machen für ALLE Objekte) -->
          <div class="scale-box">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:600;color:var(--text);">
                📐 ${this.lang === 'de' ? 'Größe & Skalierung' : 'Size & Scaling'}
              </span>
              <span style="font-size:9.5px;color:var(--muted);">
                ${this.lang === 'de' ? 'Oder Eck-Punkte im Raum ziehen' : 'Or drag corner handles'}
              </span>
            </div>

            <div class="size-preset-grid">
              <button type="button" class="btn btn-xs btn-size-preset" data-size-preset="S">${t(this.lang, 'sizeSmall')}</button>
              <button type="button" class="btn btn-xs btn-size-preset" data-size-preset="M">${t(this.lang, 'sizeMedium')}</button>
              <button type="button" class="btn btn-xs btn-size-preset" data-size-preset="L">${t(this.lang, 'sizeLarge')}</button>
              <button type="button" class="btn btn-xs btn-size-preset" data-size-preset="XL">${t(this.lang, 'sizeWall')}</button>
            </div>

            <div class="scale-slider-row">
              <div class="scale-slider-hdr">
                <span>${this.lang === 'de' ? 'Breite (w)' : 'Width (w)'}</span>
                <span class="mono" id="lbl-scale-w">${sel.w.toFixed(2)} m</span>
              </div>
              <input type="range" id="rng-sel-w" min="0.20" max="3.60" step="0.05" value="${sel.w}" />
            </div>

            <div class="scale-slider-row">
              <div class="scale-slider-hdr">
                <span>${this.lang === 'de' ? 'Tiefe (d)' : 'Depth (d)'}</span>
                <span class="mono" id="lbl-scale-d">${sel.d.toFixed(2)} m</span>
              </div>
              <input type="range" id="rng-sel-d" min="0.15" max="3.60" step="0.05" value="${sel.d}" />
            </div>

            <div class="scale-slider-row" style="margin-bottom:0;">
              <div class="scale-slider-hdr">
                <span>${this.lang === 'de' ? 'Höhe (h)' : 'Height (h)'}</span>
                <span class="mono" id="lbl-scale-h">${sel.h.toFixed(2)} m</span>
              </div>
              <input type="range" id="rng-sel-h" min="0.12" max="${r.h}" step="0.05" value="${sel.h}" />
            </div>
          </div>

          <!-- UNIVERSAL ROTATION DIAL (Für ALLE Objekt-Typen aktiv) -->
          <div class="dial-box">
            <div class="dial-header">
              <span style="font-size:11px;color:var(--muted);">
                ${
                  isMirror
                    ? this.lang === 'de'
                      ? 'Spiegel-Drehwinkel (α)'
                      : 'Mirror Angle (α)'
                    : this.lang === 'de'
                      ? 'Objekt-Drehwinkel (α)'
                      : 'Object Rotation (α)'
                }
              </span>
              <span class="dial-value" id="lbl-dial-val">${curAngle}°</span>
            </div>
            <input type="range" id="rng-sel-angle" min="-180" max="180" step="1" value="${curAngle}" />
            <div class="preset-row">
              <button type="button" class="btn btn-xs btn-angle-preset" data-angle="-90">-90°</button>
              <button type="button" class="btn btn-xs btn-angle-preset" data-angle="-45">-45°</button>
              <button type="button" class="btn btn-xs btn-angle-preset" data-angle="0">0°</button>
              <button type="button" class="btn btn-xs btn-angle-preset" data-angle="45">+45°</button>
              <button type="button" class="btn btn-xs btn-angle-preset" data-angle="90">+90°</button>
            </div>
            <div style="display:flex;gap:6px;margin-top:6px;">
              <button type="button" class="btn btn-xs" id="btn-angle-minus5" style="flex:1;">↺ -5°</button>
              <button type="button" class="btn btn-xs" id="btn-angle-plus5" style="flex:1;">↻ +5°</button>
            </div>
          </div>

          <!-- Quick Position & Alignment Buttons -->
          <div style="font-size:11px;color:var(--muted);margin-top:6px;">
            ${this.lang === 'de' ? 'Position verschieben & ausrichten' : 'Move & Align Position'}
          </div>
          <div class="nudge-grid">
            <button type="button" class="btn btn-xs btn-nudge" data-dx="-0.25" data-dy="-0.25">↖</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="0" data-dy="-0.25">↑ ${t(this.lang, 'north')}</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="0.25" data-dy="-0.25">↗</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="-0.25" data-dy="0">← ${t(this.lang, 'west')}</button>
            <button type="button" class="btn btn-xs" id="btn-align-center">🎯 ${t(this.lang, 'center')}</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="0.25" data-dy="0">→ ${t(this.lang, 'east')}</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="-0.25" data-dy="0.25">↙</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="0" data-dy="0.25">↓ ${t(this.lang, 'south')}</button>
            <button type="button" class="btn btn-xs btn-nudge" data-dx="0.25" data-dy="0.25">↘</button>
          </div>

          <button type="button" class="btn btn-danger btn-sm" style="width:100%;margin-top:6px;" id="btn-sel-delete">
            ${t(this.lang, 'btnDeleteObj')}
          </button>
        `;
      }

      // Quick Scene Object List with SVG Thumbnails for 1-Click Selection
      const allSceneItems = [
        ...r.modules.map((m, idx) => ({ kind: 'module' as const, index: idx, item: m })),
        ...r.obstacles.map((o, idx) => ({ kind: 'obstacle' as const, index: idx, item: o })),
      ];

      const chipsHtml = allSceneItems
        .map(({ kind, index, item }) => {
          const isSel =
            this.selectedItem?.kind === kind && this.selectedItem.index === index;
          return `
            <button type="button" class="btn btn-sm ${
              isSel ? 'btn-primary' : ''
            }" style="justify-content:space-between;width:100%;padding:4px 8px;" data-pick-kind="${kind}" data-pick-idx="${index}">
              <span style="display:flex;align-items:center;gap:7px;min-width:0;overflow:hidden;">
                <span style="width:20px;height:20px;flex-shrink:0;display:inline-flex;">${getStudioItemThumbnail(
                  item
                )}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${
                  item.name
                }</span>
              </span>
              <span class="mono" style="font-size:10px;color:var(--muted);flex-shrink:0;">
                ${item.w.toFixed(1)}×${item.d.toFixed(1)}m · ${Math.round(item.angle || 0)}°
              </span>
            </button>
          `;
        })
        .join('');

      container.innerHTML = `
        <div class="card">
          <div class="card-title">
            <span>${t(this.lang, 'secSelectedObj')}</span>
          </div>
          ${directControlHtml}
        </div>

        <div class="card">
          <div class="card-title">
            <span>${this.lang === 'de' ? 'Objekte im Raum' : 'Objects in Room'} (${
        allSceneItems.length
      })</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${chipsHtml}
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>${this.lang === 'de' ? 'Optik-Zusammenfassung' : 'Optics Summary'}</span>
            <span class="badge ${r.puzzleState.active ? 'badge-PASS' : 'badge-WARN'}">${
        t(this.lang, r.puzzleState.active ? 'active' : 'ready')
      }</span>
          </div>
          <div style="font-size:11.5px;color:var(--text-secondary);display:flex;flex-direction:column;gap:4px;">
            <div>${t(this.lang, 'reflections')}: <strong class="mono">${this.lastTrace.hits.length}</strong> · ${t(this.lang, 'path')}: <strong class="mono">${sample.totalLength.toFixed(
        1
      )} m</strong></div>
            <div>${t(this.lang, 'detectorHits')}: <strong class="mono">${
              this.lastZoneInfo.hits.map((h) => h.id).join(' → ') || '–'
            }</strong></div>
          </div>
          <button type="button" class="btn btn-xs" style="width:100%;margin-top:10px;" id="btn-switch-to-expert">
            📐 ${
              this.lang === 'de'
                ? 'CAD-Tabellen & 44 Prüfungen im Experten-Modus öffnen'
                : 'Open CAD Tables & 44 Checks in Expert Mode'
            }
          </button>
        </div>
      `;

      this.bindDirectManipulationControls(container, sel);
      return;
    }

    // =========================================================================
    // EXPERT MODE (CAD & PRÜFUNG): Full precision fields, A* Table & 44 Tests
    // =========================================================================
    let selHtml = `<div style="font-size:11px;color:var(--muted);">${t(this.lang, 'noSelection')}</div>`;
    if (sel) {
      selHtml = `
        <div class="form-group" style="margin-bottom:6px;">
          <label><span>${t(this.lang, 'lblName')}</span><span class="ev-tag">[${
        sel.evidenceGrade ? t(this.lang, `evidence-${sel.evidenceGrade}`) : '–'
      }]</span></label>
          <input type="text" id="inp-sel-name" value="${sel.name}" />
        </div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr;margin-bottom:6px;">
          <div class="form-group">
            <label>${t(this.lang, 'lblPosX')}</label>
            <input type="number" id="inp-sel-x" step="0.001" value="${sel.x}" />
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblPosY')}</label>
            <input type="number" id="inp-sel-y" step="0.001" value="${sel.y}" />
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblModZ')}</label>
            <input type="number" id="inp-sel-z" step="0.001" value="${sel.z || 0}" />
          </div>
        </div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr;margin-bottom:6px;">
          <div class="form-group">
            <label>${t(this.lang, 'lblModW')}</label>
            <input type="number" id="inp-sel-w" step="0.001" min="0.1" value="${sel.w}" />
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblModD')}</label>
            <input type="number" id="inp-sel-d" step="0.001" min="0.1" value="${sel.d}" />
          </div>
          <div class="form-group">
            <label>${t(this.lang, 'lblModH')}</label>
            <input type="number" id="inp-sel-h" step="0.001" min="0.1" value="${sel.h}" />
          </div>
        </div>
        <div class="form-group" style="margin-bottom:8px;">
          <label for="inp-sel-angle">${this.lang === 'de' ? 'Drehwinkel' : 'Rotation'} (°)</label>
          <input type="number" id="inp-sel-angle" min="-180" max="180" step="0.01" value="${sel.angle ?? 0}" />
          <input type="range" id="rng-sel-angle" min="-180" max="180" step="1" value="${
            sel.angle || 0
          }" />
        </div>
        <button type="button" class="btn btn-danger btn-sm" style="width:100%;" id="btn-sel-delete">${t(
          this.lang,
          'btnDeleteObj'
        )}</button>
      `;
    }

    const routesRows = fa.routes
      .map(
        (rt) => `
      <tr>
        <td>${rt.stationId === 'room-center' ? t(this.lang, 'roomCenter') : rt.stationName}</td>
        <td class="mono">${rt.reachable ? `${rt.pathLengthM} m` : t(this.lang, 'blocked')}</td>
        <td class="mono">${rt.reachable ? `${rt.minCorridorWidthM} m` : '0.0 m'}</td>
        <td class="mono">${rt.reachable ? `${rt.estimatedEvacTimeSec} s` : '∞'}</td>
        <td><span class="badge badge-${
          rt.status === 'safe' ? 'PASS' : rt.status === 'warn' ? 'WARN' : 'FAIL'
        }">${t(this.lang, rt.status === 'safe' ? 'passed' : rt.status === 'warn' ? 'warning' : 'critical')}</span></td>
      </tr>
    `
      )
      .join('');

    const objectNames = new Map([...r.modules, ...r.obstacles].map(item => [item.id, item.name]));
    const issuesHtml =
      this.lastIssues.length === 0
        ? `<div class="diag-item pass">✅ ${t(this.lang, 'geometryClear')}</div>`
        : this.lastIssues
            .map(iss => {
              const names = iss.subjectIds?.map(id => objectNames.get(id)).filter(Boolean).join(', ');
              const detail = this.lang === 'de'
                ? iss.message
                : `${t(this.lang, `geometry-${iss.type}`)}${names ? ` (${names})` : ''}`;
              return `<div class="diag-item ${iss.severity === 'warning' ? 'warn' : 'fail'}">${detail}</div>`;
            })
            .join('');

    container.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'CAD-Objektinspektor' : 'CAD object inspector'}</span>
          <span class="ev-tag">[x/y/z/w/d/h]</span>
        </div>
        ${selHtml}
      </div>

      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Fluchtweg-Modell (A*)' : 'Egress model (A*)'}</span>
          <span class="badge badge-${
            fa.overallStatus === 'safe' ? 'PASS' : fa.overallStatus === 'warn' ? 'WARN' : 'FAIL'
          }">${t(this.lang, fa.overallStatus === 'safe' ? 'modelPass' : fa.overallStatus === 'warn' ? 'warning' : 'critical')}</span>
        </div>
        <p class="dim">${this.lang === 'de' ? 'Vereinfachtes Wegmodell. Keine Sicherheits- oder Normfreigabe.' : 'Simplified route model. No safety or regulatory approval.'}</p>
        <table class="metric-table" style="margin-bottom:8px;">
          <thead>
            <tr>
              <th>Station</th>
              <th>${this.lang === 'de' ? 'Weg' : 'Path'}</th>
              <th>${this.lang === 'de' ? 'Breite' : 'Clearance'}</th>
              <th>${this.lang === 'de' ? 'Modellzeit' : 'Model time'}</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${routesRows}</tbody>
        </table>
        <button type="button" class="btn btn-success btn-sm" style="width:100%;" id="btn-right-opt-safety">
          ${this.lang === 'de' ? 'Modellvariante berechnen und anwenden' : 'Calculate and apply model variant'}
        </button>
      </div>

      <div class="card">
        <div class="card-title">
          <span>${this.lang === 'de' ? 'Optik und Kollisionsprüfung' : 'Ray optics and collision checks'}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:11px;margin-bottom:6px;" class="mono">
          <div>${t(this.lang, 'beamLength')}: <strong>${sample.totalLength.toFixed(2)} m</strong></div>
          <div>${t(this.lang, 'reflections')}: <strong>${this.lastTrace.hits.length}</strong></div>
          <div>${t(this.lang, 'traceEnd')}: <strong>${t(this.lang, `trace-${this.lastTrace.termination}`)}</strong></div>
          <div>${t(this.lang, 'hitOrder')}: <strong>${
            this.lastZoneInfo.hits.map((h) => h.id).join(' → ') || '–'
          }</strong></div>
        </div>
        ${issuesHtml}
      </div>

      <div class="card">
        <div class="card-title">
          <span>${t(this.lang, 'secUnitTests')}</span>
          <span class="badge badge-PASS">${this.testSummary.passedCount}/${
      this.testSummary.totalCount
    } ${t(this.lang, 'passed')}</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" style="width:100%;margin-bottom:6px;" id="btn-run-all-tests">
          ${t(this.lang, 'btnRunTests')}
        </button>
        <div style="max-height:140px;overflow-y:auto;font-size:10.5px;" class="mono">
          ${this.testSummary.results
            .map(
              (tr) =>
                `<div style="padding:2px 0;border-bottom:1px solid var(--border);color:${
                  tr.passed ? '#6EE7B7' : '#FCA5A5'
                };">${tr.passed ? '✓' : '✗'} ${tr.id}: ${this.lang === 'en' ? t(this.lang, `test-${tr.id}`) : tr.name}</div>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.bindExpertInspectorControls(sel);
  }

  private bindDirectManipulationControls(container: HTMLElement, sel: StudioItem | null) {
    const r = this.curRoom;

    const refreshDimReadouts = () => {
      if (!sel) return;
      const lw = document.getElementById('lbl-scale-w');
      const ld = document.getElementById('lbl-scale-d');
      const lh = document.getElementById('lbl-scale-h');
      const tag = document.getElementById('lbl-sel-dims-tag');
      if (lw) lw.textContent = `${sel.w.toFixed(2)} m`;
      if (ld) ld.textContent = `${sel.d.toFixed(2)} m`;
      if (lh) lh.textContent = `${sel.h.toFixed(2)} m`;
      if (tag) tag.textContent = `${sel.w.toFixed(2)}×${sel.d.toFixed(2)}×${sel.h.toFixed(2)}m`;
    };

    document.getElementById('inp-sel-name')?.addEventListener('change', event => {
      if (!sel) return;
      const input = event.target as HTMLInputElement;
      const name = input.value.trim();
      if (!name || name.length > 300 || /[<>"'\x60]/.test(name)) {
        input.value = sel.name;
        return;
      }
      sel.name = name;
      this.recordWorkspace();
    });

    // Auto-Aim Mirror Target
    const applyAutoAim = () => {
      if (!sel || sel.type !== 'mirror') return;
      const targetSel = document.getElementById('sel-auto-aim-target') as HTMLSelectElement;
      if (!targetSel) return;
      this.autoAimMirrorAtTarget(sel, targetSel.value);
    };
    document.getElementById('btn-auto-aim-apply')?.addEventListener('click', applyAutoAim);
    document.getElementById('sel-auto-aim-target')?.addEventListener('change', applyAutoAim);

    // Quick Size Presets: [ Klein (S) ] [ Standard (M) ] [ Groß (L) ] [ Wandblock (XL) ]
    container.querySelectorAll('.btn-size-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!sel) return;
        const preset = (btn as HTMLElement).dataset.sizePreset;
        if (sel.type === 'mirror') {
          if (preset === 'S') {
            sel.w = 0.55;
            sel.d = 0.16;
            sel.h = 1.4;
          } else if (preset === 'M') {
            sel.w = 0.9;
            sel.d = 0.2;
            sel.h = 1.8;
          } else if (preset === 'L') {
            sel.w = 1.35;
            sel.d = 0.24;
            sel.h = 2.1;
          } else if (preset === 'XL') {
            sel.w = 1.85;
            sel.d = 0.28;
            sel.h = 2.4;
          }
        } else if (sel.kind === 'obstacle') {
          if (preset === 'S') {
            sel.w = 0.4;
            sel.d = 0.4;
            sel.h = 2.2;
          } else if (preset === 'M') {
            sel.w = 0.65;
            sel.d = 0.65;
            sel.h = 2.6;
          } else if (preset === 'L') {
            sel.w = 1.1;
            sel.d = 1.1;
            sel.h = 2.7;
          } else if (preset === 'XL') {
            sel.w = 2.2;
            sel.d = 0.45;
            sel.h = 2.7;
          }
        } else {
          const isFlatPlate = sel.h <= 0.25 || sel.name.toLowerCase().includes('druckplatte');
          if (preset === 'S') {
            sel.w = 0.55;
            sel.d = 0.55;
            sel.h = isFlatPlate ? 0.12 : 0.95;
          } else if (preset === 'M') {
            sel.w = 0.85;
            sel.d = 0.75;
            sel.h = isFlatPlate ? 0.15 : 1.25;
          } else if (preset === 'L') {
            sel.w = 1.25;
            sel.d = 1.05;
            sel.h = isFlatPlate ? 0.18 : 1.75;
          } else if (preset === 'XL') {
            sel.w = 1.8;
            sel.d = 1.2;
            sel.h = isFlatPlate ? 0.22 : 2.2;
          }
        }
        this.clampRoomEntitiesToRoomBounds();
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      });
    });

    // Live Width (w), Depth (d), Height (h) Sliders
    document.getElementById('rng-sel-w')?.addEventListener('input', (e) => {
      if (!sel) return;
      sel.w = +Math.max(0.2, Number((e.target as HTMLInputElement).value) || 0.5).toFixed(2);
      this.clampRoomEntitiesToRoomBounds();
      refreshDimReadouts();
      this.recomputeCurrentRoom();
      this.updateFloatingHud();
    });
    document.getElementById('rng-sel-d')?.addEventListener('input', (e) => {
      if (!sel) return;
      sel.d = +Math.max(0.15, Number((e.target as HTMLInputElement).value) || 0.5).toFixed(2);
      this.clampRoomEntitiesToRoomBounds();
      refreshDimReadouts();
      this.recomputeCurrentRoom();
      this.updateFloatingHud();
    });
    document.getElementById('rng-sel-h')?.addEventListener('input', (e) => {
      if (!sel) return;
      sel.h = +Math.max(0.12, Number((e.target as HTMLInputElement).value) || 1.0).toFixed(2);
      refreshDimReadouts();
      this.recomputeCurrentRoom();
      this.updateFloatingHud();
    });

    document.getElementById('rng-sel-angle')?.addEventListener('input', (e) => {
      if (sel) {
        sel.angle = Number((e.target as HTMLInputElement).value) || 0;
        const lbl = document.getElementById('lbl-dial-val');
        if (lbl) lbl.textContent = `${sel.angle}°`;
        this.recomputeCurrentRoom();
        this.updateFloatingHud();
      }
    });

    container.querySelectorAll('.btn-angle-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!sel) return;
        sel.angle = Number((btn as HTMLElement).dataset.angle) || 0;
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      });
    });

    document.getElementById('btn-angle-minus5')?.addEventListener('click', () => {
      if (!sel) return;
      sel.angle = EscapeGeometry.normAngleDeg((sel.angle || 0) - 5);
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    document.getElementById('btn-angle-plus5')?.addEventListener('click', () => {
      if (!sel) return;
      sel.angle = EscapeGeometry.normAngleDeg((sel.angle || 0) + 5);
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    container.querySelectorAll('.btn-nudge').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!sel) return;
        const dx = Number((btn as HTMLElement).dataset.dx) || 0;
        const dy = Number((btn as HTMLElement).dataset.dy) || 0;
        sel.x = +Math.max(sel.w / 2 + 0.1, Math.min(r.w - sel.w / 2 - 0.1, sel.x + dx)).toFixed(2);
        sel.y = +Math.max(sel.d / 2 + 0.1, Math.min(r.d - sel.d / 2 - 0.1, sel.y + dy)).toFixed(2);
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      });
    });

    document.getElementById('btn-align-center')?.addEventListener('click', () => {
      if (!sel) return;
      sel.x = +(r.w / 2).toFixed(2);
      sel.y = +(r.d / 2).toFixed(2);
      this.recomputeCurrentRoom();
      this.renderAllPanels();
    });

    document.getElementById('btn-sel-delete')?.addEventListener('click', () => {
      this.deleteSelectedItem();
    });

    container.querySelectorAll('[data-pick-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = (btn as HTMLElement).dataset.pickKind as 'module' | 'obstacle';
        const index = Number((btn as HTMLElement).dataset.pickIdx);
        this.selectedItem = { kind, index };
        this.renderRightSidebar();
      });
    });

    document.getElementById('btn-switch-to-expert')?.addEventListener('click', () => {
      this.switchStudioMode('expert');
    });
  }

  private bindExpertInspectorControls(sel: StudioItem | null) {
    document.getElementById('inp-sel-name')?.addEventListener('change', event => {
      if (!sel) return;
      const input = event.target as HTMLInputElement;
      const name = input.value.trim();
      if (!name || name.length > 300 || /[<>"'\x60]/.test(name)) {
        input.value = sel.name;
        return;
      }
      sel.name = name;
      this.recordWorkspace();
    });
    document.getElementById('inp-sel-x')?.addEventListener('change', (e) => {
      if (sel) {
        const value = (e.target as HTMLInputElement).valueAsNumber;
        if (Number.isFinite(value)) sel.x = Math.max(-30, Math.min(30, value));
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });
    document.getElementById('inp-sel-y')?.addEventListener('change', (e) => {
      if (sel) {
        const value = (e.target as HTMLInputElement).valueAsNumber;
        if (Number.isFinite(value)) sel.y = Math.max(-30, Math.min(30, value));
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });
    document.getElementById('inp-sel-z')?.addEventListener('change', (e) => {
      if (sel) {
        const value = (e.target as HTMLInputElement).valueAsNumber;
        if (Number.isFinite(value)) sel.z = Math.max(-30, Math.min(30, value));
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });
    document.getElementById('inp-sel-w')?.addEventListener('change', (e) => {
      if (sel) {
        const value = (e.target as HTMLInputElement).valueAsNumber;
        if (Number.isFinite(value)) sel.w = Math.max(0.01, Math.min(30, value));
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });
    document.getElementById('inp-sel-d')?.addEventListener('change', (e) => {
      if (sel) {
        const value = (e.target as HTMLInputElement).valueAsNumber;
        if (Number.isFinite(value)) sel.d = Math.max(0.01, Math.min(30, value));
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });
    document.getElementById('inp-sel-h')?.addEventListener('change', (e) => {
      if (sel) {
        const value = (e.target as HTMLInputElement).valueAsNumber;
        if (Number.isFinite(value)) sel.h = Math.max(0.01, Math.min(30, value));
        this.recomputeCurrentRoom();
        this.renderAllPanels();
      }
    });
    document.getElementById('inp-sel-angle')?.addEventListener('change', event => {
      const value = (event.target as HTMLInputElement).valueAsNumber;
      if (sel && Number.isFinite(value)) sel.angle = EscapeGeometry.normAngleDeg(value);
      this.recomputeCurrentRoom();
      this.renderRightSidebar();
    });
    document.getElementById('rng-sel-angle')?.addEventListener('input', event => {
      if (!sel) return;
      sel.angle = (event.target as HTMLInputElement).valueAsNumber;
      this.recomputeCurrentRoom();
      const input = document.getElementById('inp-sel-angle') as HTMLInputElement | null;
      if (input) input.value = String(sel.angle);
    });
    document.getElementById('btn-sel-delete')?.addEventListener('click', () => {
      this.deleteSelectedItem();
    });
    document.getElementById('btn-right-opt-safety')?.addEventListener('click', () => {
      this.runAutoOptimizeFireSafety();
    });
    document.getElementById('btn-run-all-tests')?.addEventListener('click', () => {
      this.testSummary = runAllVerificationTests();
      this.renderRightSidebar();
    });
  }

  private startAnimationLoop() {
    const timeline = document.querySelector<HTMLDetailsElement>('#pulse-timeline');
    const seek = document.querySelector<HTMLInputElement>('#pulse-seek');
    const list = document.querySelector<HTMLOListElement>('#pulse-events');
    const time = document.querySelector<HTMLOutputElement>('#pulse-preview-time');
    const rate = document.querySelector<HTMLSelectElement>('#pulse-rate');
    let renderedTrace: typeof this.lastTrace | undefined;
    let renderedLanguage: Language | undefined;
    let eventButtons: { button: HTMLButtonElement; distance: number }[] = [];
    let currentEvent: HTMLButtonElement | undefined;
    const jump = (seconds: number) => {
      this.pulsePlaying = false;
      this.pulseVisible = true;
      this.pulseDistance = seconds * this.previewMetersPerSecond;
      this.updatePulsePlaybackControl();
    };
    seek?.addEventListener('input', () => jump(Number(seek.value)));
    rate?.addEventListener('change', () => { this.pulsePlaybackRate = Number(rate.value); });
    document.getElementById('pulse-restart')?.addEventListener('click', () => {
      this.pulseDistance = 0;
      this.pulseVisible = true;
      this.pulsePlaying = true;
      this.updatePulsePlaybackControl();
    });
    document.getElementById('pulse-playback')?.addEventListener('click', () => {
      if (this.pulsePlaying) this.pulsePlaying = false;
      else {
        this.pulseVisible = true;
        this.pulsePlaying = true;
      }
      this.updatePulsePlaybackControl();
    });
    const tick = () => {
      const now = performance.now();
      const elapsed = Math.min(0.1, (now - (this.pulseFrameTime || now)) / 1000);
      this.pulseFrameTime = now;
      if (this.pulsePlaying && this.lastTrace.valid && this.lastTrace.path.length >= 2) {
        const sample = EscapeGeometry.samplePointAlongPath(
          this.lastTrace.path,
          this.pulseDistance + elapsed * this.previewMetersPerSecond * this.pulsePlaybackRate
        );
        this.pulseDistance =
          sample.reachedDistance >= sample.totalLength ? 0 : sample.reachedDistance;
        const lbl = document.getElementById('lbl-pulse-dist');
        if (lbl) lbl.textContent = `${this.lang === 'de' ? 'Laser-Impuls' : 'Laser pulse'}: ${this.pulseDistance.toFixed(2)} m`;
      }
      if (timeline?.open && seek && list && time) {
        const total = EscapeGeometry.samplePointAlongPath(this.lastTrace.path, Infinity).totalLength;
        seek.max = String(total / this.previewMetersPerSecond);
        seek.value = String(this.pulseDistance / this.previewMetersPerSecond);
        time.value = `${Number(seek.value).toFixed(2)} / ${Number(seek.max).toFixed(2)} s`;
        if (renderedTrace !== this.lastTrace || renderedLanguage !== this.lang) {
          renderedTrace = this.lastTrace;
          renderedLanguage = this.lang;
          const events = this.lastTrace.valid ? [
            { label: this.lang === 'de' ? 'Quelle' : 'Source', distance: 0 },
            ...this.lastZoneInfo.hits.map(hit => ({ label: 'Sensor ' + hit.id, distance: hit.alongDistance })),
            { label: t(this.lang, 'trace-' + this.lastTrace.termination), distance: total }
          ] : [];
          eventButtons = events.map(event => {
            const button = document.createElement('button');
            const seconds = event.distance / this.previewMetersPerSecond;
            button.type = 'button';
            button.textContent = seconds.toFixed(2) + ' s · ' + event.label;
            button.onclick = () => jump(seconds);
            return { button, distance: event.distance };
          });
          list.replaceChildren(...eventButtons.map(({ button }) => {
            const row = document.createElement('li');
            row.append(button);
            return row;
          }));
        }
        let active: HTMLButtonElement | undefined;
        for (const event of eventButtons) {
          if (event.distance > this.pulseDistance) break;
          active = event.button;
        }
        if (active !== currentEvent) {
          currentEvent?.removeAttribute('aria-current');
          active?.setAttribute('aria-current', 'step');
          currentEvent = active;
        }
      }
      if (this.autoRotate) {
        this.camYawDeg = (this.camYawDeg + 0.3) % 360;
      }

      if (this.materialView && this.materialViewport) {
        const pulse = this.pulseVisible && this.lastTrace.valid && this.lastTrace.path.length >= 2
          ? EscapeGeometry.samplePointAlongPath(this.lastTrace.path, this.pulseDistance)
          : null;
        this.materialViewport.setPulse(pulse, this.curRoom.ray.z);
        this.materialViewport.render(false);
      } else if (this.primaryViewport === '3d') {
        this.draw3DSceneOnCanvas(this.mainCanvas, this.mainCtx, false);
        this.draw2DSceneOnCanvas(this.miniCanvas, this.miniCtx, true);
      } else {
        this.draw2DSceneOnCanvas(this.mainCanvas, this.mainCtx, false);
        this.draw3DSceneOnCanvas(this.miniCanvas, this.miniCtx, true);
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /**
   * Solid Architectural 3D Renderer with Detailed Object Geometries & Corner Resize Handles:
   * - Tragende Säule: Wider base plinth, fluted shaft lines, and capital crown
   * - Pepper's-Ghost-Illusionsvitrine: Glass enclosure, 45° beam-splitter pane, and glowing floating hologram diamond
   * - Kryptex-Steuerpult: Sloped command desk wedge with glowing cyan/green control interface
   * - Taktile Bodendruckplatte: Flat beveled floor tile with glowing sensor border and footprint icon
   * - Interactive Corner Resize Handles on the floor frame of the selected object
   */
  private projection3D(canvas: HTMLCanvasElement, minimap: boolean) {
    return cadProjection(this.curRoom, {
      width: canvas.width, height: canvas.height, yawDeg: this.camYawDeg,
      pitch: this.camPitchFactor, heightScale: this.camHeightScale,
      minimap, top: this.camPreset === 'top3d'
    });
  }

  private draw3DSceneOnCanvas(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    isMinimap: boolean
  ) {
    const W = canvas.width;
    const H = canvas.height;
    const r = this.curRoom;
    const th = THEMES[r.theme] || THEMES.lab;
    const solved = r.puzzleState.active;
    const showCadOverlays = this.viewMode === 'expert' || this.dragState !== null;

    ctx.clearRect(0, 0, W, H);

    // 1. Studio Background with subtle radial atmospheric glow
    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, W, H);

    const bgGrad = ctx.createRadialGradient(
      W * 0.5,
      H * 0.52,
      20,
      W * 0.5,
      H * 0.52,
      Math.max(W, H) * 0.6
    );
    bgGrad.addColorStop(0, solved ? 'rgba(16, 185, 129, 0.08)' : 'rgba(30, 41, 59, 0.28)');
    bgGrad.addColorStop(1, 'rgba(11, 13, 18, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (performance.now() < this.showFlashUntil) {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.1)';
      ctx.fillRect(0, 0, W, H);
    }

    const { project, scale } = this.projection3D(canvas, isMinimap);

    const drawPoly = (
      pts: Array<{ x: number; y: number }>,
      fill: string | CanvasGradient,
      stroke?: string,
      lineWidth = 1
    ) => {
      if (pts.length < 3) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    };

    // 2. Solid Architectural Floor Slab (with 0.14m physical slab thickness)
    const slabH = -0.14;
    const f0 = project(0, 0, 0);
    const f1 = project(r.w, 0, 0);
    const f2 = project(r.w, r.d, 0);
    const f3 = project(0, r.d, 0);
    const fb0 = project(0, 0, slabH);
    const fb1 = project(r.w, 0, slabH);
    const fb2 = project(r.w, r.d, slabH);
    const fb3 = project(0, r.d, slabH);

    // Slab side skirts
    drawPoly([f0, f1, fb1, fb0], '#090C12', 'rgba(255,255,255,0.05)');
    drawPoly([f1, f2, fb2, fb1], '#080A0F', 'rgba(255,255,255,0.05)');
    drawPoly([f2, f3, fb3, fb2], '#07090E', 'rgba(255,255,255,0.05)');
    drawPoly([f3, f0, fb0, fb3], '#090C12', 'rgba(255,255,255,0.05)');

    // Matte Dark Floor Top Surface
    const floorGrad = ctx.createLinearGradient(f0.x, f0.y, f2.x, f2.y);
    floorGrad.addColorStop(0, '#131822');
    floorGrad.addColorStop(0.5, solved ? '#11221F' : '#161C28');
    floorGrad.addColorStop(1, '#10141D');
    drawPoly([f0, f1, f2, f3], floorGrad, 'rgba(255, 255, 255, 0.16)', 1.2);

    // Subtle Fading Floor Grid (0.5m sub-grid + 1.0m main grid)
    for (let gx = 0.5; gx < r.w; gx += 0.5) {
      const isMajor = Math.abs(gx - Math.round(gx)) < 0.01;
      const edgeFade = Math.sin((gx / r.w) * Math.PI);
      ctx.strokeStyle = `rgba(148, 163, 184, ${(isMajor ? 0.12 : 0.05) * edgeFade})`;
      ctx.lineWidth = isMajor ? 1 : 0.6;
      const a = project(gx, 0, 0);
      const b = project(gx, r.d, 0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let gy = 0.5; gy < r.d; gy += 0.5) {
      const isMajor = Math.abs(gy - Math.round(gy)) < 0.01;
      const edgeFade = Math.sin((gy / r.d) * Math.PI);
      ctx.strokeStyle = `rgba(148, 163, 184, ${(isMajor ? 0.12 : 0.05) * edgeFade})`;
      ctx.lineWidth = isMajor ? 1 : 0.6;
      const a = project(0, gy, 0);
      const b = project(r.w, gy, 0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // 3. Cutaway Back Architectural Walls (Render the 2 farthest walls as solid slate panels)
    const wallCandidates = [
      {
        side: 'north' as WallSide,
        midDepth: project(r.w / 2, 0, r.h / 2).depth,
        pts: [project(0, 0, 0), project(r.w, 0, 0), project(r.w, 0, r.h), project(0, 0, r.h)],
        fill: '#141924',
      },
      {
        side: 'south' as WallSide,
        midDepth: project(r.w / 2, r.d, r.h / 2).depth,
        pts: [project(0, r.d, 0), project(r.w, r.d, 0), project(r.w, r.d, r.h), project(0, r.d, r.h)],
        fill: '#121721',
      },
      {
        side: 'west' as WallSide,
        midDepth: project(0, r.d / 2, r.h / 2).depth,
        pts: [project(0, 0, 0), project(0, r.d, 0), project(0, r.d, r.h), project(0, 0, r.h)],
        fill: '#171D2A',
      },
      {
        side: 'east' as WallSide,
        midDepth: project(r.w, r.d / 2, r.h / 2).depth,
        pts: [project(r.w, 0, 0), project(r.w, r.d, 0), project(r.w, r.d, r.h), project(r.w, 0, r.h)],
        fill: '#11151E',
      },
    ].sort((a, b) => a.midDepth - b.midDepth);

    for (let i = 0; i < 2; i++) {
      const wWall = wallCandidates[i];
      drawPoly(wWall.pts, wWall.fill, 'rgba(255, 255, 255, 0.1)', 1);
    }

    // 4. Render Door & Emergency Exit Architectural Portals on Walls
    const drawWallPortal3D = (
      wall: WallSide,
      offset: number,
      width: number,
      height: number,
      isEmergency: boolean
    ) => {
      const hW = width / 2;
      let pA = project(0, 0, 0);
      let pB = project(0, 0, 0);
      let pC = project(0, 0, 0);
      let pD = project(0, 0, 0);
      let signPt = project(0, 0, 0);

      if (wall === 'north') {
        pA = project(offset - hW, 0, 0);
        pB = project(offset + hW, 0, 0);
        pC = project(offset + hW, 0, height);
        pD = project(offset - hW, 0, height);
        signPt = project(offset, 0, height + 0.22);
      } else if (wall === 'south') {
        pA = project(offset - hW, r.d, 0);
        pB = project(offset + hW, r.d, 0);
        pC = project(offset + hW, r.d, height);
        pD = project(offset - hW, r.d, height);
        signPt = project(offset, r.d, height + 0.22);
      } else if (wall === 'west') {
        pA = project(0, offset - hW, 0);
        pB = project(0, offset + hW, 0);
        pC = project(0, offset + hW, height);
        pD = project(0, offset - hW, height);
        signPt = project(0, offset, height + 0.22);
      } else {
        pA = project(r.w, offset - hW, 0);
        pB = project(r.w, offset + hW, 0);
        pC = project(r.w, offset + hW, height);
        pD = project(r.w, offset - hW, height);
        signPt = project(r.w, offset, height + 0.22);
      }

      const fillCol = isEmergency
        ? 'rgba(16, 185, 129, 0.22)'
        : solved
          ? 'rgba(16, 185, 129, 0.18)'
          : 'rgba(30, 41, 59, 0.65)';
      const strokeCol = isEmergency
        ? 'rgba(16, 185, 129, 0.65)'
        : solved
          ? 'rgba(16, 185, 129, 0.55)'
          : 'rgba(148, 163, 184, 0.38)';

      drawPoly([pA, pB, pC, pD], fillCol, strokeCol, 1.5);

      if (isEmergency && !isMinimap) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
        ctx.fillRect(signPt.x - 14, signPt.y - 5, 28, 10);
        ctx.fillStyle = '#052E16';
        ctx.font = '700 7.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('EXIT', signPt.x, signPt.y + 2.5);
      }

      if (showCadOverlays) {
        const cBox = EscapeGeometry.computeDoorBox(r, {
          wall,
          offset,
          width,
          height,
          depth: isEmergency ? r.emergencyExit.clearanceDepth : r.door.depth,
        });
        const fA = project(cBox.minX, cBox.minY, 0.01);
        const fB = project(cBox.maxX, cBox.minY, 0.01);
        const fC = project(cBox.maxX, cBox.maxY, 0.01);
        const fD = project(cBox.minX, cBox.maxY, 0.01);
        ctx.save();
        ctx.setLineDash([4, 4]);
        drawPoly([fA, fB, fC, fD], 'rgba(16, 185, 129, 0.06)', strokeCol, 1);
        ctx.restore();
      }
    };

    drawWallPortal3D(r.door.wall, r.door.offset, r.door.width, r.door.height, false);
    drawWallPortal3D(
      r.emergencyExit.wall,
      r.emergencyExit.offset,
      r.emergencyExit.width,
      r.emergencyExit.height,
      true
    );

    // 5. Floor Detector Zones (Clean recessed sensor rings)
    const zonesList: Array<{ id: 'A' | 'B' | 'C'; x: number; y: number }> = [
      { id: 'A', x: r.zones.ax, y: r.zones.ay },
      { id: 'B', x: r.zones.bx, y: r.zones.by },
    ];
    if (r.zones.count === '3') {
      zonesList.push({ id: 'C', x: r.zones.cx, y: r.zones.cy });
    }
    for (const z of zonesList) {
      const isHit = this.lastZoneInfo.results.find((res) => res.id === z.id)?.hit;
      const ringPts: Array<{ x: number; y: number }> = [];
      for (let s = 0; s < 24; s++) {
        const a = (s / 24) * Math.PI * 2;
        ringPts.push(project(z.x + Math.cos(a) * r.zones.r, z.y + Math.sin(a) * r.zones.r, 0.02));
      }
      drawPoly(
        ringPts,
        isHit ? 'rgba(16, 185, 129, 0.22)' : 'rgba(245, 158, 11, 0.12)',
        isHit ? '#10B981' : 'rgba(245, 158, 11, 0.55)',
        1.5
      );
      if (!isMinimap) {
        const zCenter = project(z.x, z.y, 0.04);
        ctx.fillStyle = isHit ? '#A7F3D0' : '#FDE68A';
        ctx.font = '600 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(z.id, zCenter.x, zCenter.y + 3);
      }
    }

    // 6. Subtle Floor Escape Route Guide Lines (if enabled)
    if (this.fireSimulationMode) {
      for (const rt of this.lastFireAnalysis.routes) {
        if (rt.path.length < 2) continue;
        if (this.viewMode === 'studio' && rt.stationId !== 'room-center') continue;
        ctx.save();
        ctx.strokeStyle =
          rt.status === 'safe' ? 'rgba(16, 185, 129, 0.55)' : 'rgba(245, 158, 11, 0.75)';
        ctx.lineWidth = isMinimap ? 1.5 : 2.2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        rt.path.forEach((pt, idx) => {
          const p = project(pt.x, pt.y, 0.02);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Depth-Sorted Detailed 3D Architectural Objects
    if (!isMinimap) {
      this.screenTargets3D = [];
      this.resizeHandles3D = [];
    }

    const renderQueue: Array<{
      depth: number;
      kind: 'module' | 'obstacle';
      index: number;
      item: StudioItem;
    }> = [];

    r.obstacles.forEach((o, idx) => {
      const p = project(o.x, o.y, (o.z || 0) + o.h / 2);
      renderQueue.push({ depth: p.depth, kind: 'obstacle', index: idx, item: o });
    });
    r.modules.forEach((m, idx) => {
      const p = project(m.x, m.y, (m.z || 0) + m.h / 2);
      renderQueue.push({ depth: p.depth, kind: 'module', index: idx, item: m });
    });

    renderQueue.sort((a, b) => a.depth - b.depth);

    // Helper: Rotated 3D Box around (cx, cy) by angleDeg
    const getRotatedCorners2D = (
      cxWorld: number,
      cyWorld: number,
      w: number,
      d: number,
      angleDeg: number
    ) => {
      const rad = ((angleDeg || 0) * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);
      const hw = w / 2;
      const hd = d / 2;
      const local = [
        { lx: -hw, ly: -hd },
        { lx: hw, ly: -hd },
        { lx: hw, ly: hd },
        { lx: -hw, ly: hd },
      ];
      return local.map(({ lx, ly }) => ({
        wx: cxWorld + lx * cosA - ly * sinA,
        wy: cyWorld + lx * sinA + ly * cosA,
      }));
    };

    const drawRotatedPrism = (
      cxWorld: number,
      cyWorld: number,
      w: number,
      d: number,
      minZ: number,
      maxZ: number,
      angleDeg: number,
      palette: { top: string; left: string; right: string; stroke: string }
    ) => {
      const c2d = getRotatedCorners2D(cxWorld, cyWorld, w, d, angleDeg);
      const vBot = c2d.map((c) => project(c.wx, c.wy, minZ));
      const vTop = c2d.map((c) => project(c.wx, c.wy, maxZ));

      const sideFaces = [
        { pts: [vBot[0], vBot[1], vTop[1], vTop[0]], shade: palette.left },
        { pts: [vBot[1], vBot[2], vTop[2], vTop[1]], shade: palette.right },
        { pts: [vBot[2], vBot[3], vTop[3], vTop[2]], shade: palette.left },
        { pts: [vBot[3], vBot[0], vTop[0], vTop[3]], shade: palette.right },
      ].map((f) => ({
        ...f,
        depth: (f.pts[0].depth + f.pts[1].depth + f.pts[2].depth + f.pts[3].depth) / 4,
      }));

      sideFaces.sort((a, b) => a.depth - b.depth);
      for (const sf of sideFaces) {
        drawPoly(sf.pts, sf.shade, palette.stroke, 1);
      }
      drawPoly(vTop, palette.top, palette.stroke, 1.1);
      return { c2d, vBot, vTop };
    };

    for (const entry of renderQueue) {
      const { kind, index, item } = entry;
      const isSelected =
        this.selectedItem?.kind === kind && this.selectedItem.index === index;
      const isHovered =
        this.hoveredItem?.kind === kind && this.hoveredItem.index === index;
      const z0 = item.z || 0;
      const z1 = z0 + item.h;
      const ang = item.angle || 0;
      const strokeHighlight = isSelected
        ? '#FFFFFF'
        : isHovered
          ? '#93C5FD'
          : 'rgba(255, 255, 255, 0.18)';

      const centerScreen = project(item.x, item.y, z0 + item.h * 0.5);
      if (!isMinimap) {
        this.screenTargets3D.push({
          kind,
          index,
          cx: centerScreen.x,
          cy: centerScreen.y,
          radiusPx: Math.max(18, Math.max(item.w, item.d) * scale * 0.45),
        });
      }

      const nameLow = item.name.toLowerCase();
      const catId = item.catalogId || '';

      if (item.type === 'mirror') {
        // =====================================================================
        // 1. ARCHITECTURAL MIRROR WITH PEDESTAL, GLASS PANE & NORMAL POINTER
        // =====================================================================
        const basePts: Array<{ x: number; y: number }> = [];
        const baseR = Math.min(0.28, item.w * 0.26);
        for (let s = 0; s < 12; s++) {
          const a = (s / 12) * Math.PI * 2;
          basePts.push(
            project(item.x + Math.cos(a) * baseR, item.y + Math.sin(a) * baseR, z0 + 0.03)
          );
        }
        drawPoly(basePts, '#1E2636', 'rgba(255,255,255,0.22)', 1);

        // Upright Pedestal Column
        drawRotatedPrism(item.x, item.y, 0.1, 0.1, z0, z0 + item.h * 0.45, ang, {
          top: '#334155',
          left: '#263042',
          right: '#1A2230',
          stroke: 'rgba(255,255,255,0.16)',
        });

        // Oriented Mirror Pane
        const rad = (ang * Math.PI) / 180;
        const hx = (Math.cos(rad) * item.w) / 2;
        const hy = (Math.sin(rad) * item.w) / 2;
        const nx = -Math.sin(rad);
        const ny = Math.cos(rad);
        const thick = 0.035;
        const mZ0 = z0 + item.h * 0.18;
        const mZ1 = z1;

        const b1 = project(item.x - hx - nx * thick, item.y - hy - ny * thick, mZ0);
        const b2 = project(item.x + hx - nx * thick, item.y + hy - ny * thick, mZ0);
        const b3 = project(item.x + hx - nx * thick, item.y + hy - ny * thick, mZ1);
        const b4 = project(item.x - hx - nx * thick, item.y - hy - ny * thick, mZ1);
        drawPoly([b1, b2, b3, b4], '#161D2A', 'rgba(255,255,255,0.18)', 1);

        const p1 = project(item.x - hx, item.y - hy, mZ0);
        const p2 = project(item.x + hx, item.y + hy, mZ0);
        const p3 = project(item.x + hx, item.y + hy, mZ1);
        const p4 = project(item.x - hx, item.y - hy, mZ1);

        const mirGrad = ctx.createLinearGradient(p1.x, p1.y, p3.x, p3.y);
        mirGrad.addColorStop(0, 'rgba(148, 197, 255, 0.58)');
        mirGrad.addColorStop(0.5, 'rgba(226, 240, 255, 0.85)');
        mirGrad.addColorStop(1, 'rgba(100, 160, 230, 0.52)');

        drawPoly([p1, p2, p3, p4], mirGrad, strokeHighlight, isSelected ? 2.2 : 1.3);

        // Normal Vector Pointer
        const midZ = (mZ0 + mZ1) * 0.5;
        const nStart = project(item.x, item.y, midZ);
        const nTip = project(item.x + nx * 0.34, item.y + ny * 0.34, midZ);
        ctx.save();
        ctx.strokeStyle = isSelected ? '#FFFFFF' : '#60A5FA';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(nStart.x, nStart.y);
        ctx.lineTo(nTip.x, nTip.y);
        ctx.stroke();
        ctx.fillStyle = isSelected ? '#FFFFFF' : '#60A5FA';
        ctx.beginPath();
        ctx.arc(nTip.x, nTip.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'obstacle') {
        // =====================================================================
        // 2. ARCHITECTURAL PILLAR / STRUCTURAL COLUMN (Base Plinth + Fluted Shaft + Capital)
        // =====================================================================
        const plinthH = Math.min(0.18, item.h * 0.08);
        const capH = Math.min(0.16, item.h * 0.07);

        // Wider Base Plinth (Fußsockel)
        drawRotatedPrism(item.x, item.y, item.w * 1.14, item.d * 1.14, z0, z0 + plinthH, ang, {
          top: '#2B3548',
          left: '#1F2736',
          right: '#161C27',
          stroke: 'rgba(255,255,255,0.18)',
        });

        // Main Column Shaft
        const shaft = drawRotatedPrism(
          item.x,
          item.y,
          item.w,
          item.d,
          z0 + plinthH,
          z1 - capH,
          ang,
          {
            top: '#252E3F',
            left: '#1E2534',
            right: '#151B26',
            stroke: strokeHighlight,
          }
        );

        // Vertical Fluting / Structural Ribs on Shaft
        if (!isMinimap) {
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 1;
          for (let f = 0; f < 4; f++) {
            const next = (f + 1) % 4;
            for (const tFrac of [0.33, 0.67]) {
              const bx = shaft.vBot[f].x + (shaft.vBot[next].x - shaft.vBot[f].x) * tFrac;
              const by = shaft.vBot[f].y + (shaft.vBot[next].y - shaft.vBot[f].y) * tFrac;
              const tx = shaft.vTop[f].x + (shaft.vTop[next].x - shaft.vTop[f].x) * tFrac;
              const ty = shaft.vTop[f].y + (shaft.vTop[next].y - shaft.vTop[f].y) * tFrac;
              ctx.beginPath();
              ctx.moveTo(bx, by);
              ctx.lineTo(tx, ty);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // Wider Capital Crown (Kapitell-Abschluss)
        drawRotatedPrism(item.x, item.y, item.w * 1.14, item.d * 1.14, z1 - capH, z1, ang, {
          top: '#334155',
          left: '#263042',
          right: '#1B2331',
          stroke: strokeHighlight,
        });
      } else if (
        catId === 'cat-peppers-ghost' ||
        nameLow.includes('pepper') ||
        nameLow.includes('vitrine')
      ) {
        // =====================================================================
        // 3. PEPPER'S-GHOST ILLUSION SHOWCASE (Base + Glass + 45° Splitter + Floating Hologram)
        // =====================================================================
        const baseH = z0 + item.h * 0.24;
        drawRotatedPrism(item.x, item.y, item.w, item.d, z0, baseH, ang, {
          top: '#243044',
          left: '#1A2333',
          right: '#131A26',
          stroke: 'rgba(255,255,255,0.2)',
        });

        // Transparent Glass Enclosure
        const glassC = getRotatedCorners2D(item.x, item.y, item.w * 0.94, item.d * 0.94, ang);
        const gBot = glassC.map((c) => project(c.wx, c.wy, baseH));
        const gTop = glassC.map((c) => project(c.wx, c.wy, z1));

        for (let f = 0; f < 4; f++) {
          const next = (f + 1) % 4;
          drawPoly(
            [gBot[f], gBot[next], gTop[next], gTop[f]],
            solved ? 'rgba(16, 185, 129, 0.12)' : 'rgba(56, 189, 248, 0.11)',
            isSelected ? '#FFFFFF' : 'rgba(56, 189, 248, 0.48)',
            1.1
          );
        }
        drawPoly(gTop, 'rgba(30, 41, 59, 0.55)', strokeHighlight, 1.2);

        // 45° Diagonal Beam-Splitter Glass Pane inside Showcase
        drawPoly(
          [gBot[0], gBot[1], gTop[2], gTop[3]],
          'rgba(125, 211, 252, 0.22)',
          'rgba(186, 230, 253, 0.65)',
          1.2
        );

        // Floating Glowing 3D Hologram Diamond inside the Showcase
        const holoZ = baseH + (z1 - baseH) * 0.52;
        const holoR = Math.min(item.w, item.d) * 0.2;
        const hTop = project(item.x, item.y, holoZ + holoR * 1.15);
        const hBot = project(item.x, item.y, holoZ - holoR * 1.15);
        const hE = project(item.x + holoR, item.y, holoZ);
        const hW = project(item.x - holoR, item.y, holoZ);
        const hN = project(item.x, item.y - holoR, holoZ);
        const hS = project(item.x, item.y + holoR, holoZ);

        ctx.save();
        ctx.shadowColor = solved ? '#10B981' : '#38BDF8';
        ctx.shadowBlur = solved ? 18 : 10;
        const holoFill = solved ? 'rgba(52, 211, 153, 0.85)' : 'rgba(56, 189, 248, 0.75)';
        const holoStroke = solved ? '#ECFDF5' : '#E0F2FE';
        drawPoly([hTop, hE, hS], holoFill, holoStroke, 1.1);
        drawPoly([hTop, hS, hW], holoFill, holoStroke, 1.1);
        drawPoly([hBot, hE, hS], 'rgba(14, 165, 233, 0.55)', holoStroke, 1);
        drawPoly([hBot, hS, hW], 'rgba(14, 165, 233, 0.55)', holoStroke, 1);
        ctx.restore();
      } else if (
        catId === 'cat-pressure-plate' ||
        item.type === 'pressure_plate' ||
        nameLow.includes('druckplatte') ||
        item.h <= 0.25
      ) {
        // =====================================================================
        // 4. TACTILE FLOOR PRESSURE PLATE (Flat Beveled Pad + Glowing Sensor Rim + Step Icon)
        // =====================================================================
        drawRotatedPrism(item.x, item.y, item.w, item.d, z0, z1, ang, {
          top: '#1E293B',
          left: '#151D2A',
          right: '#0F1520',
          stroke: strokeHighlight,
        });

        // Glowing Inner Sensor Rim
        const innerC = getRotatedCorners2D(item.x, item.y, item.w * 0.78, item.d * 0.78, ang);
        const innerPts = innerC.map((c) => project(c.wx, c.wy, z1 + 0.005));
        drawPoly(
          innerPts,
          solved ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.2)',
          solved ? '#10B981' : '#F59E0B',
          1.5
        );

        // Footprint / Step Symbol in Center
        if (!isMinimap) {
          const pL = project(item.x - 0.08, item.y, z1 + 0.01);
          const pR = project(item.x + 0.08, item.y, z1 + 0.01);
          ctx.fillStyle = solved ? '#6EE7B7' : '#FCD34D';
          ctx.beginPath();
          ctx.arc(pL.x, pL.y, 3, 0, Math.PI * 2);
          ctx.arc(pR.x, pR.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (
        catId === 'cat-uv-monolith' ||
        item.type === 'uv_lamp' ||
        nameLow.includes('monolith')
      ) {
        // =====================================================================
        // 5. SPECTRAL UV MONOLITH (Stepped Base + Tall Obelisk + Glowing Rune Strip)
        // =====================================================================
        drawRotatedPrism(item.x, item.y, item.w * 1.15, item.d * 1.15, z0, z0 + 0.16, ang, {
          top: '#2E1065',
          left: '#1E1B4B',
          right: '#17153B',
          stroke: 'rgba(167, 139, 250, 0.4)',
        });
        drawRotatedPrism(item.x, item.y, item.w * 0.85, item.d * 0.85, z0 + 0.16, z1, ang, {
          top: '#3B0764',
          left: '#271745',
          right: '#1D1135',
          stroke: isSelected ? '#FFFFFF' : '#A855F7',
        });
        const rBot = project(item.x, item.y, z0 + item.h * 0.28);
        const rTop = project(item.x, item.y, z0 + item.h * 0.82);
        ctx.save();
        ctx.strokeStyle = '#C084FC';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(rBot.x, rBot.y);
        ctx.lineTo(rTop.x, rTop.y);
        ctx.stroke();
        ctx.restore();
      } else {
        // =====================================================================
        // 6. KRYPTEX COMMAND DESK / SLOPED PUZZLE CONSOLE (Glowing Cyan/Green Screen)
        // =====================================================================
        const deskBaseH = z0 + item.h * 0.65;
        drawRotatedPrism(item.x, item.y, item.w, item.d, z0, deskBaseH, ang, {
          top: '#263145',
          left: '#1E2738',
          right: '#151C28',
          stroke: strokeHighlight,
        });

        // Sloped Wedge Upper Console Deck
        const c2d = getRotatedCorners2D(item.x, item.y, item.w * 0.94, item.d * 0.94, ang);
        const wBot = c2d.map((c) => project(c.wx, c.wy, deskBaseH));
        // Back edge (0,1) at full height z1, front edge (2,3) sloped lower
        const wTop = [
          project(c2d[0].wx, c2d[0].wy, z1),
          project(c2d[1].wx, c2d[1].wy, z1),
          project(c2d[2].wx, c2d[2].wy, deskBaseH + (z1 - deskBaseH) * 0.35),
          project(c2d[3].wx, c2d[3].wy, deskBaseH + (z1 - deskBaseH) * 0.35),
        ];

        for (let f = 0; f < 4; f++) {
          const next = (f + 1) % 4;
          drawPoly(
            [wBot[f], wBot[next], wTop[next], wTop[f]],
            f % 2 === 0 ? '#293548' : '#1E293B',
            strokeHighlight,
            1
          );
        }

        // Sloped Illuminated Cyan/Emerald Interface Screen on Top
        drawPoly(
          wTop,
          solved ? 'rgba(16, 185, 129, 0.38)' : 'rgba(56, 189, 248, 0.28)',
          solved ? '#34D399' : '#38BDF8',
          1.4
        );
      }

      // =======================================================================
      // SELECTED OBJECT FLOOR FRAME + 4 INTERACTIVE CORNER RESIZE HANDLES
      // =======================================================================
      if (isSelected) {
        const b = EscapeGeometry.itemBounds(item, 0);
        const cornersWorld = [
          { wx: b.minX, wy: b.minY },
          { wx: b.maxX, wy: b.minY },
          { wx: b.maxX, wy: b.maxY },
          { wx: b.minX, wy: b.maxY },
        ];
        const cornersProj = cornersWorld.map((c) => project(c.wx, c.wy, 0.015));

        ctx.save();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        drawPoly(cornersProj, 'rgba(56, 189, 248, 0.06)', '#38BDF8', 1.6);
        ctx.restore();

        if (!isMinimap) {
          for (const cp of cornersProj) {
            this.resizeHandles3D.push({ kind, index, cx: cp.x, cy: cp.y });
            ctx.save();
            ctx.fillStyle = '#0B0D12';
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (showCadOverlays && this.viewMode === 'expert') {
        const b = EscapeGeometry.itemBounds(item, 0);
        const c0 = project(b.minX, b.minY, 0.01);
        const c1 = project(b.maxX, b.minY, 0.01);
        const c2 = project(b.maxX, b.maxY, 0.01);
        const c3 = project(b.minX, b.maxY, 0.01);
        ctx.save();
        ctx.setLineDash([4, 4]);
        drawPoly([c0, c1, c2, c3], 'transparent', 'rgba(148, 163, 184, 0.45)', 1);
        ctx.restore();
      }
    }

    // 8. 3D Laser Emitter Pedestal & Volumetric Beam Polyline
    const emitterPt = project(r.ray.x, r.ray.y, r.ray.z || 1.0);
    const emitterFloor = project(r.ray.x, r.ray.y, 0);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(emitterFloor.x, emitterFloor.y);
    ctx.lineTo(emitterPt.x, emitterPt.y);
    ctx.stroke();

    if (this.lastTrace.valid && this.lastTrace.path.length >= 2) {
      const bz = r.ray.z || 1.0;
      ctx.save();
      ctx.strokeStyle = solved ? 'rgba(52, 211, 153, 0.35)' : th.beam;
      ctx.shadowColor = solved ? '#10B981' : th.glow;
      ctx.shadowBlur = 8 + (this.hazeIntensity / 100) * 18;
      ctx.lineWidth = isMinimap ? 2 : 3.2;
      ctx.beginPath();
      this.lastTrace.path.forEach((pt, idx) => {
        const p = project(pt.x, pt.y, bz);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      ctx.strokeStyle = solved ? '#A7F3D0' : '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const pulsePt = EscapeGeometry.samplePointAlongPath(
        this.lastTrace.path,
        this.pulseDistance
      );
      const pp = project(pulsePt.x, pulsePt.y, bz);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, isMinimap ? 3 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Non-overlapping 3D Floating Label ONLY for Selected or Hovered Object
    if (!isMinimap) {
      const activeLabelTarget = this.hoveredItem || this.selectedItem;
      if (activeLabelTarget) {
        const list =
          activeLabelTarget.kind === 'module' ? r.modules : r.obstacles;
        const obj = list[activeLabelTarget.index];
        if (obj) {
          const topPt = project(obj.x, obj.y, (obj.z || 0) + obj.h + 0.22);
          const text = `${obj.name} (${obj.w.toFixed(1)}×${obj.d.toFixed(1)}m · ${Math.round(
            obj.angle || 0
          )}°)`;
          ctx.font = '600 11px Inter, sans-serif';
          const tw = ctx.measureText(text).width + 14;
          ctx.fillStyle = 'rgba(18, 22, 31, 0.92)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(topPt.x - tw / 2, topPt.y - 11, tw, 20, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.fillText(text, topPt.x, topPt.y + 3);
        }
      }
    }
  }

  /**
   * Clean Architectural 2D Floorplan & Raytracing View (With Corner Resize Handles for Selected Object)
   */
  private draw2DSceneOnCanvas(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    isMinimap: boolean
  ) {
    const W = canvas.width;
    const H = canvas.height;
    const r = this.curRoom;
    const th = THEMES[r.theme] || THEMES.lab;
    const solved = r.puzzleState.active;
    const showCadOverlays = this.viewMode === 'expert' || this.dragState !== null;
    const { scale, ox, oy } = this.canvas2DTransform(canvas);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#090C12';
    ctx.fillRect(0, 0, W, H);

    // Room Floor Surface
    ctx.fillStyle = '#121722';
    ctx.fillRect(ox, oy, r.w * scale, r.d * scale);
    ctx.strokeStyle = solved ? 'rgba(16, 185, 129, 0.6)' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, r.w * scale, r.d * scale);

    if (!isMinimap && showCadOverlays) {
      ctx.save();
      ctx.fillStyle = '#c8d9e8';
      ctx.font = '12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${r.w.toFixed(3)} m`, ox + r.w * scale / 2, oy - 10);
      ctx.translate(ox - 13, oy + r.d * scale / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${r.d.toFixed(3)} m`, 0, 0);
      ctx.restore();
    }

    // 1.0m Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 1; x < r.w; x++) {
      const p = this.worldToCanvas2D(canvas, x, 0);
      ctx.beginPath();
      ctx.moveTo(p.x, oy);
      ctx.lineTo(p.x, oy + r.d * scale);
      ctx.stroke();
    }
    for (let y = 1; y < r.d; y++) {
      const p = this.worldToCanvas2D(canvas, 0, y);
      ctx.beginPath();
      ctx.moveTo(ox, p.y);
      ctx.lineTo(ox + r.w * scale, p.y);
      ctx.stroke();
    }

    // Door & Emergency Exit Threshold Bars
    const drawDoor2D = (
      b: { minX: number; maxX: number; minY: number; maxY: number },
      isEmergency: boolean
    ) => {
      const pMin = this.worldToCanvas2D(canvas, b.minX, b.minY);
      const pMax = this.worldToCanvas2D(canvas, b.maxX, b.maxY);
      if (showCadOverlays) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.fillStyle = isEmergency
          ? 'rgba(16, 185, 129, 0.1)'
          : 'rgba(148, 163, 184, 0.07)';
        ctx.strokeStyle = isEmergency
          ? 'rgba(16, 185, 129, 0.45)'
          : 'rgba(148, 163, 184, 0.3)';
        ctx.fillRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
        ctx.strokeRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
        ctx.restore();
      }
    };

    drawDoor2D(EscapeGeometry.computeDoorBox(r, r.door), false);
    drawDoor2D(
      EscapeGeometry.computeDoorBox(r, {
        wall: r.emergencyExit.wall,
        offset: r.emergencyExit.offset,
        width: r.emergencyExit.width,
        height: r.emergencyExit.height,
        depth: r.emergencyExit.clearanceDepth,
      }),
      true
    );

    // Fire Escape Routes
    if (this.fireSimulationMode) {
      for (const rt of this.lastFireAnalysis.routes) {
        if (!rt.reachable || rt.path.length < 2) continue;
        if (isMinimap && rt.stationId !== 'room-center') continue;
        ctx.save();
        ctx.strokeStyle =
          rt.status === 'safe'
            ? 'rgba(16, 185, 129, 0.65)'
            : 'rgba(245, 158, 11, 0.8)';
        ctx.lineWidth = isMinimap ? 1.5 : 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        rt.path.forEach((pt, idx) => {
          const p = this.worldToCanvas2D(canvas, pt.x, pt.y);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    const drawCornerHandles2D = (b: { minX: number; maxX: number; minY: number; maxY: number }) => {
      if (isMinimap) return;
      const corners = [
        this.worldToCanvas2D(canvas, b.minX, b.minY),
        this.worldToCanvas2D(canvas, b.maxX, b.minY),
        this.worldToCanvas2D(canvas, b.maxX, b.maxY),
        this.worldToCanvas2D(canvas, b.minX, b.maxY),
      ];
      for (const cp of corners) {
        ctx.save();
        ctx.fillStyle = '#0B0D12';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    };

    // Obstacles (Solid Dark Slate Blocks)
    r.obstacles.forEach((o, idx) => {
      const b = EscapeGeometry.itemBounds(o, 0);
      const isSel =
        this.selectedItem?.kind === 'obstacle' && this.selectedItem.index === idx;
      const pMin = this.worldToCanvas2D(canvas, b.minX, b.minY);
      const pMax = this.worldToCanvas2D(canvas, b.maxX, b.maxY);
      ctx.fillStyle = '#1E2533';
      ctx.strokeStyle = isSel ? '#38BDF8' : 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.fillRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
      ctx.strokeRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
      if (isSel) drawCornerHandles2D(b);
    });

    // Modules & Oriented Mirrors
    r.modules.forEach((m, idx) => {
      const b = EscapeGeometry.itemBounds(m, 0);
      const isSel =
        this.selectedItem?.kind === 'module' && this.selectedItem.index === idx;

      if (m.type === 'mirror') {
        const c = this.worldToCanvas2D(canvas, m.x, m.y);
        const rad = ((m.angle || 0) * Math.PI) / 180;
        const halfPx = (m.w * scale) / 2;
        const nx = -Math.sin(rad);
        const ny = Math.cos(rad);

        ctx.save();
        ctx.strokeStyle = isSel ? '#FFFFFF' : '#93C5FD';
        ctx.lineWidth = isMinimap ? 2.5 : 3.5;
        ctx.beginPath();
        ctx.moveTo(c.x - Math.cos(rad) * halfPx, c.y - Math.sin(rad) * halfPx);
        ctx.lineTo(c.x + Math.cos(rad) * halfPx, c.y + Math.sin(rad) * halfPx);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + nx * (isMinimap ? 8 : 14), c.y + ny * (isMinimap ? 8 : 14));
        ctx.stroke();
        ctx.restore();
        if (isSel) drawCornerHandles2D(b);
      } else {
        const pMin = this.worldToCanvas2D(canvas, b.minX, b.minY);
        const pMax = this.worldToCanvas2D(canvas, b.maxX, b.maxY);
        ctx.fillStyle = '#232D42';
        ctx.strokeStyle = isSel ? '#38BDF8' : 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = isSel ? 2 : 1;
        ctx.fillRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
        ctx.strokeRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
        if (isSel) drawCornerHandles2D(b);
      }
    });

    // Detector Zones A, B, (C)
    const zonesList: Array<{ id: 'A' | 'B' | 'C'; x: number; y: number }> = [
      { id: 'A', x: r.zones.ax, y: r.zones.ay },
      { id: 'B', x: r.zones.bx, y: r.zones.by },
    ];
    if (r.zones.count === '3') {
      zonesList.push({ id: 'C', x: r.zones.cx, y: r.zones.cy });
    }
    zonesList.forEach((z) => {
      const zp = this.worldToCanvas2D(canvas, z.x, z.y);
      const radPx = Math.max(5, r.zones.r * scale);
      const isHit = this.lastZoneInfo.results.find((res) => res.id === z.id)?.hit;
      ctx.save();
      ctx.fillStyle = isHit
        ? 'rgba(16, 185, 129, 0.25)'
        : 'rgba(245, 158, 11, 0.14)';
      ctx.strokeStyle = isHit ? '#10B981' : 'rgba(245, 158, 11, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(zp.x, zp.y, radPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${isMinimap ? '9px' : '10.5px'} JetBrains Mono, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(z.id, zp.x, zp.y + 3);
      ctx.restore();
    });

    // Laser Path & Animated Pulse
    if (this.lastTrace.valid && this.lastTrace.path.length >= 2) {
      ctx.save();
      ctx.strokeStyle = solved ? '#34D399' : th.beam;
      ctx.shadowColor = solved ? '#10B981' : th.glow;
      ctx.shadowBlur = isMinimap ? 6 : 12;
      ctx.lineWidth = isMinimap ? 1.8 : 2.5;
      ctx.beginPath();
      this.lastTrace.path.forEach((pt, idx) => {
        const p = this.worldToCanvas2D(canvas, pt.x, pt.y);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      const pulsePt = EscapeGeometry.samplePointAlongPath(
        this.lastTrace.path,
        this.pulseDistance
      );
      const pp = this.worldToCanvas2D(canvas, pulsePt.x, pulsePt.y);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, isMinimap ? 3 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const xrScene = new EscapeWorldXRScene();
  new EscapeWorldStudioApp(xrScene);
});
