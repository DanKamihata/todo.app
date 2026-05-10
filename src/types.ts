export type TaskStatus = 'backlog' | 'today' | 'done';

export interface Task {
  id: string;
  title: string;
  parentId: string | null;
  status: TaskStatus;
  isRecurring: boolean;
  order: number;
  createdAt: string;
  archivedAt: string | null;
}

export type TaskFate =
  | 'done-to-backlog'
  | 'done-to-archive'
  | 'carried-over'
  | 'returned-to-backlog';

export interface TaskSnapshot {
  id: string;
  title: string;
  parentId: string | null;
  isRecurring: boolean;
  finalStatus: 'done' | 'today';
  fate: TaskFate;
}

export interface DailySnapshot {
  date: string;
  tasks: TaskSnapshot[];
  createdAt: string;
}
