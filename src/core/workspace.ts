import { z } from 'zod';
import type { WorldRoom } from '../types';
import { parseWorldFile } from './worldFile';

export const ACTIVE_PROJECT_KEY = 'escapeworld-active-project-v1';
export const SAVED_PROJECTS_KEY = 'escapeworld-named-projects-v1';

export function captureProject(rooms: WorldRoom[]) {
  const snapshot = JSON.stringify({ schemaVersion: '2.5.0', worldRooms: rooms });
  parseWorldFile(snapshot);
  return snapshot;
}

export const restoreProject = parseWorldFile;

export class RoomHistory {
  private snapshots: string[];
  private cursor = 0;
  private gestures = 0;

  constructor(rooms: WorldRoom[]) {
    this.snapshots = [JSON.stringify(rooms)];
  }

  get canUndo() { return this.cursor > 0; }
  get canRedo() { return this.cursor < this.snapshots.length - 1; }

  capture(rooms: WorldRoom[]) {
    if (this.gestures) return false;
    const snapshot = JSON.stringify(rooms);
    if (snapshot === this.snapshots[this.cursor]) return false;
    this.snapshots.splice(this.cursor + 1, Infinity, snapshot);
    if (this.snapshots.length > 32) this.snapshots.shift();
    this.cursor = this.snapshots.length - 1;
    return true;
  }

  beginGesture() { this.gestures++; }
  endGesture(rooms: WorldRoom[]) {
    this.gestures = Math.max(0, this.gestures - 1);
    return this.capture(rooms);
  }

  undo() {
    return this.canUndo ? JSON.parse(this.snapshots[--this.cursor]) as WorldRoom[] : null;
  }

  redo() {
    return this.canRedo ? JSON.parse(this.snapshots[++this.cursor]) as WorldRoom[] : null;
  }
}

const savedProject = z.object({
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(80),
  snapshot: z.string()
});
const projectList = z.array(savedProject).max(10).refine(entries => new Set(entries.map(entry => entry.id)).size === entries.length);
export type SavedProject = z.infer<typeof savedProject>;

export function readSavedProjects(value: string | null): SavedProject[] {
  if (value === null) return [];
  const entries = projectList.parse(JSON.parse(value));
  for (const entry of entries) restoreProject(entry.snapshot);
  return entries;
}

export function saveProjectCopy(entries: SavedProject[], id: string, name: string, rooms: WorldRoom[]) {
  return projectList.parse([...entries, { id, name, snapshot: captureProject(rooms) }]);
}

export function removeProjectCopy(entries: SavedProject[], id: string) {
  return entries.filter(entry => entry.id !== id);
}
