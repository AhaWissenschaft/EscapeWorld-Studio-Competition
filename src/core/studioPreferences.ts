import type { Language } from '../types';

export const PREFERENCES_KEY = 'escapeworld:studio-preferences:1';
export const GRID_STEPS = [0.01, 0.05, 0.1, 0] as const;

export interface StudioPreferences {
  lang: Language;
  mode: 'studio' | 'expert';
  view: '2d' | '3d';
  snap: number;
  startup: 'start' | 'workspace';
  showEgress: boolean;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
}

export const defaultPreferences: Readonly<StudioPreferences> = {
  lang: 'de', mode: 'studio', view: '3d', snap: 0.05, startup: 'start', showEgress: true,
  leftPanelOpen: true, rightPanelOpen: true
};

export function readPreferences(storage: Pick<Storage, 'getItem'>): StudioPreferences {
  try {
    const value = JSON.parse(storage.getItem(PREFERENCES_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return { ...defaultPreferences };
    return {
      lang: value.lang === 'en' ? 'en' : 'de',
      mode: value.mode === 'expert' ? 'expert' : 'studio',
      view: value.view === '2d' ? '2d' : '3d',
      snap: GRID_STEPS.find(step => step === value.snap) ?? defaultPreferences.snap,
      startup: value.startup === 'workspace' ? 'workspace' : 'start',
      showEgress: typeof value.showEgress === 'boolean' ? value.showEgress : defaultPreferences.showEgress,
      leftPanelOpen: typeof value.leftPanelOpen === 'boolean' ? value.leftPanelOpen : defaultPreferences.leftPanelOpen,
      rightPanelOpen: typeof value.rightPanelOpen === 'boolean' ? value.rightPanelOpen : defaultPreferences.rightPanelOpen
    };
  } catch {
    return { ...defaultPreferences };
  }
}

export function writePreferences(storage: Pick<Storage, 'setItem'>, value: StudioPreferences): boolean {
  try {
    storage.setItem(PREFERENCES_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
