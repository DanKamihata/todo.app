import type { Task, TaskStatus } from './types';

export const isVisible = (t: Task) => !t.archivedAt;
export const isToggleOn = (t: Task) => t.status === 'today' || t.status === 'done';

// Invariant-1: 親の today/backlog 状態を子から導出
export function syncParentToggle(parentId: string, tasks: Task[]): Task[] {
  const parent = tasks.find((t) => t.id === parentId);
  if (!parent) return tasks;
  const children = tasks.filter((t) => t.parentId === parentId && !t.archivedAt);
  if (children.length === 0) return tasks;
  const anyChildOn = children.some((c) => isToggleOn(c));
  if (anyChildOn && !isToggleOn(parent)) {
    return tasks.map((t) =>
      t.id === parentId ? { ...t, status: 'today' as TaskStatus } : t,
    );
  }
  if (!anyChildOn && isToggleOn(parent)) {
    return tasks.map((t) =>
      t.id === parentId ? { ...t, status: 'backlog' as TaskStatus } : t,
    );
  }
  return tasks;
}

// Invariant-2: 親の done 状態を子から導出
export function syncParentDone(parentId: string, tasks: Task[]): Task[] {
  const parent = tasks.find((t) => t.id === parentId);
  if (!parent || parent.status === 'backlog') return tasks;
  const activeChildren = tasks.filter(
    (t) =>
      t.parentId === parentId &&
      !t.archivedAt &&
      (t.status === 'today' || t.status === 'done'),
  );
  if (activeChildren.length === 0) return tasks;
  const allDone = activeChildren.every((c) => c.status === 'done');
  if (allDone && parent.status !== 'done') {
    return tasks.map((t) =>
      t.id === parentId ? { ...t, status: 'done' as TaskStatus } : t,
    );
  }
  if (!allDone && parent.status === 'done') {
    return tasks.map((t) =>
      t.id === parentId ? { ...t, status: 'today' as TaskStatus } : t,
    );
  }
  return tasks;
}

export function genId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function todayString(): string {
  // ローカルタイムゾーンの YYYY-MM-DD
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
