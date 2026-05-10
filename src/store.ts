import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DailySnapshot, Task, TaskFate, TaskSnapshot, TaskStatus } from './types';
import { genId, isToggleOn, syncParentDone, syncParentToggle, todayString } from './logic';

interface AppState {
  tasks: Task[];
  snapshots: DailySnapshot[];

  addTask: (title: string, parentId?: string | null) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  moveTask: (id: string, direction: -1 | 1) => void;
  toggleToday: (id: string) => void;
  toggleDone: (id: string) => void;
  toggleRecurring: (id: string) => void;
  endOfDay: (decisions: Record<string, 'carryOver' | 'backlog'>) => void;
}

const seedTasks = (): Task[] => {
  const now = new Date().toISOString();
  let i = 0;
  const t = (
    title: string,
    parentId: string | null,
    status: TaskStatus,
    isRecurring = true,
    id?: string,
  ): Task => ({
    id: id || `s${++i}`,
    title,
    parentId,
    status,
    isRecurring,
    order: 0,
    createdAt: now,
    archivedAt: null,
  });

  const tasks: Task[] = [
    t('朝のストレッチ', null, 'today', true, 'p-stretch'),
    t('部屋の掃除', null, 'today', true, 'p-clean'),
    t('買い物', null, 'today', true, 'p-shop'),
    t('卵', 'p-shop', 'done', true),
    t('白菜', 'p-shop', 'backlog', true),
    t('ネギ', 'p-shop', 'backlog', true),
    t('シャンプー', 'p-shop', 'backlog', true),

    t('仕事', null, 'backlog', true, 'p-work'),
    t('週次レポート作成', 'p-work', 'backlog', true),
    t('クライアント返信', 'p-work', 'backlog', true),
    t('資料レビュー', 'p-work', 'backlog', true),

    t('家事', null, 'backlog', true, 'p-home'),
    t('洗濯', 'p-home', 'backlog', true),
    t('お風呂掃除', 'p-home', 'backlog', true),
    t('ゴミ出し', 'p-home', 'backlog', true),

    t('健康', null, 'backlog', true, 'p-health'),
    t('ランニング 30分', 'p-health', 'backlog', true),
    t('プロテイン', 'p-health', 'backlog', true),
    t('ビタミン', 'p-health', 'backlog', true),

    t('読書', null, 'backlog', true, 'p-read'),
    t('技術書を1章', 'p-read', 'backlog', true),
    t('小説を30分', 'p-read', 'backlog', true),

    t('確定申告を提出', null, 'backlog', false),
    t('歯医者の予約を取る', null, 'backlog', false),
    t('ふるさと納税の手続き', null, 'backlog', false),
  ];

  const groups = new Map<string, Task[]>();
  tasks.forEach((task) => {
    const key = task.parentId || 'root';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(task);
  });
  groups.forEach((group) => group.forEach((task, idx) => { task.order = idx; }));

  return tasks;
};

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      tasks: seedTasks(),
      snapshots: [],

      addTask: (title, parentId = null) => {
        if (!title.trim()) return;
        set((state) => {
          const siblings = state.tasks.filter(
            (t) => t.parentId === parentId && !t.archivedAt,
          );
          const newTask: Task = {
            id: genId(),
            title: title.trim(),
            parentId,
            status: 'backlog',
            isRecurring: true,
            order: siblings.length,
            createdAt: new Date().toISOString(),
            archivedAt: null,
          };
          let next = [...state.tasks, newTask];
          if (parentId) next = syncParentToggle(parentId, next);
          return { tasks: next };
        });
      },

      updateTask: (id, patch) => {
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        }));
      },

      deleteTask: (id) => {
        set((state) => {
          const task = state.tasks.find((t) => t.id === id);
          if (!task) return state;
          let next = state.tasks.filter((t) => t.id !== id && t.parentId !== id);
          if (task.parentId) {
            next = syncParentToggle(task.parentId, next);
            next = syncParentDone(task.parentId, next);
          }
          return { tasks: next };
        });
      },

      moveTask: (id, direction) => {
        set((state) => {
          const task = state.tasks.find((t) => t.id === id);
          if (!task) return state;
          const siblings = state.tasks
            .filter((t) => t.parentId === task.parentId && !t.archivedAt)
            .sort((a, b) => a.order - b.order);
          const idx = siblings.findIndex((s) => s.id === id);
          const newIdx = idx + direction;
          if (newIdx < 0 || newIdx >= siblings.length) return state;
          const a = siblings[idx];
          const b = siblings[newIdx];
          return {
            tasks: state.tasks.map((t) => {
              if (t.id === a.id) return { ...t, order: b.order };
              if (t.id === b.id) return { ...t, order: a.order };
              return t;
            }),
          };
        });
      },

      toggleToday: (id) => {
        set((state) => {
          const task = state.tasks.find((t) => t.id === id);
          if (!task) return state;
          const newStatus: TaskStatus = isToggleOn(task) ? 'backlog' : 'today';
          if (task.parentId === null) {
            // 親トグル: 親 + 全子(該当範囲) を一括変更
            if (newStatus === 'today') {
              // OFF→ON: 親 + 全 backlog の子 → today
              const childIds = new Set(
                state.tasks
                  .filter((t) => t.parentId === id && !t.archivedAt && t.status === 'backlog')
                  .map((c) => c.id),
              );
              return {
                tasks: state.tasks.map((t) => {
                  if (t.id === id) return { ...t, status: 'today' as TaskStatus };
                  if (childIds.has(t.id)) return { ...t, status: 'today' as TaskStatus };
                  return t;
                }),
              };
            } else {
              // ON→OFF: 親 + 全 today/done の子 → backlog
              const childIds = new Set(
                state.tasks
                  .filter(
                    (t) =>
                      t.parentId === id &&
                      !t.archivedAt &&
                      (t.status === 'today' || t.status === 'done'),
                  )
                  .map((c) => c.id),
              );
              return {
                tasks: state.tasks.map((t) => {
                  if (t.id === id) return { ...t, status: 'backlog' as TaskStatus };
                  if (childIds.has(t.id)) return { ...t, status: 'backlog' as TaskStatus };
                  return t;
                }),
              };
            }
          } else {
            let next = state.tasks.map((t) =>
              t.id === id ? { ...t, status: newStatus } : t,
            );
            next = syncParentToggle(task.parentId, next);
            return { tasks: next };
          }
        });
      },

      toggleDone: (id) => {
        set((state) => {
          const task = state.tasks.find((t) => t.id === id);
          if (!task) return state;
          const newStatus: TaskStatus = task.status === 'done' ? 'today' : 'done';
          if (task.parentId === null) {
            const childIds = new Set(
              state.tasks
                .filter(
                  (t) =>
                    t.parentId === id &&
                    !t.archivedAt &&
                    (t.status === 'today' || t.status === 'done'),
                )
                .map((c) => c.id),
            );
            const ids = new Set([id, ...childIds]);
            return {
              tasks: state.tasks.map((t) =>
                ids.has(t.id) ? { ...t, status: newStatus } : t,
              ),
            };
          } else {
            let next = state.tasks.map((t) =>
              t.id === id ? { ...t, status: newStatus } : t,
            );
            next = syncParentDone(task.parentId, next);
            return { tasks: next };
          }
        });
      },

      toggleRecurring: (id) => {
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === id ? { ...t, isRecurring: !t.isRecurring } : t,
          ),
        }));
      },

      endOfDay: (decisions) => {
        set((state) => {
          const today = todayString();
          const visible = state.tasks.filter((t) => !t.archivedAt);
          const todayAndDone = visible.filter(
            (t) => t.status === 'today' || t.status === 'done',
          );

          const taskSnapshots: TaskSnapshot[] = todayAndDone.map((t) => {
            let fate: TaskFate;
            if (t.status === 'done') {
              fate = t.isRecurring ? 'done-to-backlog' : 'done-to-archive';
            } else {
              const action = decisions[t.id] || 'backlog';
              fate = action === 'carryOver' ? 'carried-over' : 'returned-to-backlog';
            }
            return {
              id: t.id,
              title: t.title,
              parentId: t.parentId,
              isRecurring: t.isRecurring,
              finalStatus: t.status === 'done' ? 'done' : 'today',
              fate,
            };
          });

          const snap: DailySnapshot = {
            date: today,
            tasks: taskSnapshots,
            createdAt: new Date().toISOString(),
          };

          const now = new Date().toISOString();
          let nextTasks = state.tasks.map((t) => {
            if (t.archivedAt) return t;
            if (t.status === 'done') {
              if (t.isRecurring) return { ...t, status: 'backlog' as TaskStatus };
              return { ...t, archivedAt: now };
            }
            if (t.status === 'today') {
              const action = decisions[t.id] || 'backlog';
              if (action === 'carryOver') return t;
              return { ...t, status: 'backlog' as TaskStatus };
            }
            return t;
          });

          const parentIds = nextTasks
            .filter((t) => t.parentId === null && !t.archivedAt)
            .map((p) => p.id);
          parentIds.forEach((pid) => {
            nextTasks = syncParentToggle(pid, nextTasks);
            nextTasks = syncParentDone(pid, nextTasks);
          });

          return {
            tasks: nextTasks,
            snapshots: [snap, ...state.snapshots.filter((s) => s.date !== today)],
          };
        });
      },
    }),
    {
      name: 'today-todo-v1',
      version: 1,
    },
  ),
);
