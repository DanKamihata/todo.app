import { createContext, useContext, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  MoreHorizontal,
  Plus,
  RotateCw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from './store';
import { isToggleOn, isVisible } from './logic';
import type { DailySnapshot, Task, TaskSnapshot } from './types';

// ===== BacklogRow を App の外に置くためのコンテキスト =====
// 注意: App 内に function component を定義すると、毎レンダリングで
// 新しい関数参照になり React が unmount/mount を繰り返す。input が
// 再マウントされるたびに IME (日本語入力)の composition が壊れて
// 「あ」が二重入力になっていた。BacklogRow を hoist して安定化させる。
interface BacklogCtx {
  visibleTasks: Task[];
  expanded: Set<string>;
  toggleExpand: (id: string) => void;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  editingValue: string;
  setEditingValue: (v: string) => void;
  addingChildTo: string | null;
  setAddingChildTo: (id: string | null) => void;
  childTitle: string;
  setChildTitle: (v: string) => void;
  openMenuId: string | null;
  setOpenMenuId: (id: string | null) => void;
  handleDelete: (id: string) => void;
}

const BacklogContext = createContext<BacklogCtx | null>(null);

function BacklogRow({ task }: { task: Task }) {
  const ctx = useContext(BacklogContext);
  if (!ctx) throw new Error('BacklogRow must be used inside BacklogContext');
  const {
    visibleTasks,
    expanded,
    toggleExpand,
    editingId,
    setEditingId,
    editingValue,
    setEditingValue,
    addingChildTo,
    setAddingChildTo,
    childTitle,
    setChildTitle,
    openMenuId,
    setOpenMenuId,
    handleDelete,
  } = ctx;

  const updateTask = useAppStore((s) => s.updateTask);
  const moveTask = useAppStore((s) => s.moveTask);
  const toggleToday = useAppStore((s) => s.toggleToday);
  const toggleRecurring = useAppStore((s) => s.toggleRecurring);
  const addTask = useAppStore((s) => s.addTask);

  // IME composition 中の Enter で誤確定しないようガード
  const composingRef = useRef(false);

  const isParent = task.parentId === null;
  const children = visibleTasks
    .filter((t) => t.parentId === task.id)
    .sort((a, b) => a.order - b.order);
  const hasChildren = children.length > 0;
  const isExpanded = expanded.has(task.id);
  const toggleOn = isToggleOn(task);
  const isEditing = editingId === task.id;

  const siblings = visibleTasks
    .filter((t) => t.parentId === task.parentId)
    .sort((a, b) => a.order - b.order);
  const idx = siblings.findIndex((s) => s.id === task.id);
  const canMoveUp = idx > 0;
  const canMoveDown = idx < siblings.length - 1;

  const startEdit = () => {
    setEditingId(task.id);
    setEditingValue(task.title);
  };

  return (
    <div className="bl-row-wrap">
      <div className={`bl-row ${isParent ? 'parent' : 'child'} ${toggleOn ? 'on' : ''}`}>
        <div className="bl-left">
          {hasChildren ? (
            <button className="expand-btn" onClick={() => toggleExpand(task.id)}>
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="expand-spacer" />
          )}

          <button
            className={`toggle-star ${toggleOn ? 'on' : 'off'}`}
            onClick={() => toggleToday(task.id)}
            title={toggleOn ? '今日のtodoから外す' : '今日のtodoに入れる'}
            aria-label={toggleOn ? '今日のtodoから外す' : '今日のtodoに入れる'}
          >
            <Star size={14} fill={toggleOn ? 'currentColor' : 'none'} strokeWidth={1.5} />
          </button>

          {isEditing ? (
            <input
              className="title-edit"
              value={editingValue}
              onChange={(e) => setEditingValue(e.target.value)}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
              onBlur={() => {
                if (editingValue.trim()) updateTask(task.id, { title: editingValue.trim() });
                setEditingId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !composingRef.current) {
                  if (editingValue.trim())
                    updateTask(task.id, { title: editingValue.trim() });
                  setEditingId(null);
                }
                if (e.key === 'Escape') setEditingId(null);
              }}
              autoFocus
            />
          ) : (
            <span
              className="bl-title"
              onDoubleClick={startEdit}
              onTouchEnd={(e) => {
                if (window.matchMedia('(hover: none)').matches) {
                  e.preventDefault();
                  startEdit();
                }
              }}
            >
              {task.title}
              {!task.isRecurring && <span className="single-badge">単発</span>}
            </span>
          )}
        </div>

        <div className="bl-actions">
          <button
            className="icon-btn"
            onClick={() => moveTask(task.id, -1)}
            disabled={!canMoveUp}
            title="上へ"
            aria-label="上へ"
          >
            <ArrowUp size={12} />
          </button>
          <button
            className="icon-btn"
            onClick={() => moveTask(task.id, 1)}
            disabled={!canMoveDown}
            title="下へ"
            aria-label="下へ"
          >
            <ArrowDown size={12} />
          </button>
          <div className="menu-wrap">
            <button
              className="icon-btn"
              onClick={() => setOpenMenuId(openMenuId === task.id ? null : task.id)}
              aria-label="メニュー"
            >
              <MoreHorizontal size={14} />
            </button>
            {openMenuId === task.id && (
              <div className="menu" onMouseLeave={() => setOpenMenuId(null)}>
                {isParent && (
                  <button
                    onClick={() => {
                      setAddingChildTo(task.id);
                      setOpenMenuId(null);
                      if (!expanded.has(task.id)) toggleExpand(task.id);
                    }}
                  >
                    <Plus size={12} /> 子タスクを追加
                  </button>
                )}
                <button
                  onClick={() => {
                    startEdit();
                    setOpenMenuId(null);
                  }}
                >
                  <Edit3 size={12} /> 編集
                </button>
                <button
                  onClick={() => {
                    toggleRecurring(task.id);
                    setOpenMenuId(null);
                  }}
                >
                  <RotateCw size={12} /> 繰り返し: {task.isRecurring ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => {
                    handleDelete(task.id);
                    setOpenMenuId(null);
                  }}
                  className="danger"
                >
                  <Trash2 size={12} /> 削除
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {isParent && isExpanded && (
        <div className="children">
          {children.map((c) => (
            <BacklogRow key={c.id} task={c} />
          ))}
          {addingChildTo === task.id ? (
            <AddChildInput
              value={childTitle}
              onChange={setChildTitle}
              onSubmit={(v) => {
                addTask(v, task.id);
                setChildTitle('');
              }}
              onCancel={() => {
                setAddingChildTo(null);
                setChildTitle('');
              }}
            />
          ) : (
            <button
              className="add-child-placeholder"
              onClick={() => setAddingChildTo(task.id)}
            >
              <Plus size={12} />
              <span>子タスクを追加</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// 子タスク追加用の入力。IME composition 中の Enter を無視する。
function AddChildInput({
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const composingRef = useRef(false);
  return (
    <div className="add-child-row active">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="子タスク名を入力"
        autoFocus
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !composingRef.current && value.trim()) {
            onSubmit(value);
          }
          if (e.key === 'Escape') onCancel();
        }}
        onBlur={() => {
          if (value.trim()) onSubmit(value);
          onCancel();
        }}
      />
    </div>
  );
}

function NewTaskInput({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (v: string) => void;
}) {
  const composingRef = useRef(false);
  return (
    <div className="add-task-row">
      <Plus size={14} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="新しいタスクを追加"
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !composingRef.current && value.trim()) {
            onSubmit(value);
          }
        }}
      />
    </div>
  );
}

export default function App() {
  const tasks = useAppStore((s) => s.tasks);
  const snapshots = useAppStore((s) => s.snapshots);
  const addTask = useAppStore((s) => s.addTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const moveTask = useAppStore((s) => s.moveTask);
  const toggleToday = useAppStore((s) => s.toggleToday);
  const toggleDone = useAppStore((s) => s.toggleDone);
  const toggleRecurring = useAppStore((s) => s.toggleRecurring);
  const endOfDay = useAppStore((s) => s.endOfDay);

  const [expandedToday, setExpandedToday] = useState<Set<string>>(new Set(['p-shop']));
  const [expandedBacklog, setExpandedBacklog] = useState<Set<string>>(
    new Set(['p-shop', 'p-work', 'p-home', 'p-health']),
  );
  const [expandedEod, setExpandedEod] = useState<Set<string>>(new Set(['p-shop']));
  const [expandedHistory, setExpandedHistory] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [addingChildTo, setAddingChildTo] = useState<string | null>(null);
  const [childTitle, setChildTitle] = useState('');
  const [showEndOfDay, setShowEndOfDay] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedSnapshotDate, setSelectedSnapshotDate] = useState<string | null>(null);
  const [showBacklog, setShowBacklog] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [eodActions, setEodActions] = useState<Record<string, 'carryOver' | 'backlog'>>({});

  const visibleTasks = useMemo(() => tasks.filter(isVisible), [tasks]);

  const todayRoots = useMemo(
    () =>
      visibleTasks
        .filter((t) => t.parentId === null && (t.status === 'today' || t.status === 'done'))
        .sort((a, b) => a.order - b.order),
    [visibleTasks],
  );

  const backlogRoots = useMemo(
    () => visibleTasks.filter((t) => t.parentId === null).sort((a, b) => a.order - b.order),
    [visibleTasks],
  );

  const getChildrenForToday = (parentId: string) =>
    visibleTasks
      .filter((t) => t.parentId === parentId && (t.status === 'today' || t.status === 'done'))
      .sort((a, b) => a.order - b.order);

  const getAllChildren = (parentId: string) =>
    visibleTasks.filter((t) => t.parentId === parentId).sort((a, b) => a.order - b.order);

  const todayTasks = visibleTasks.filter((t) => t.status === 'today');
  const doneTasks = visibleTasks.filter((t) => t.status === 'done');
  const totalToday = todayTasks.length + doneTasks.length;

  const toggleExpand = (id: string, side: 'today' | 'backlog' | 'eod' | 'history') => {
    const setter = {
      today: setExpandedToday,
      backlog: setExpandedBacklog,
      eod: setExpandedEod,
      history: setExpandedHistory,
    }[side];
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDelete = (id: string) => {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    const childCount = tasks.filter((t) => t.parentId === id && !t.archivedAt).length;
    const msg =
      childCount > 0
        ? `「${task.title}」と${childCount}個の子タスクを削除しますか?`
        : `「${task.title}」を削除しますか?`;
    if (!confirm(msg)) return;
    deleteTask(id);
  };

  const openEndOfDay = () => {
    const initial: Record<string, 'carryOver' | 'backlog'> = {};
    todayTasks.forEach((t) => {
      initial[t.id] = 'backlog';
    });
    setEodActions(initial);
    const parents = visibleTasks.filter(
      (t) => t.parentId === null && (t.status === 'today' || t.status === 'done'),
    );
    setExpandedEod(new Set(parents.map((p) => p.id)));
    setShowEndOfDay(true);
  };

  const performEndOfDay = () => {
    endOfDay(eodActions);
    setShowEndOfDay(false);
  };

  const setAllEodActions = (action: 'carryOver' | 'backlog') => {
    const next: Record<string, 'carryOver' | 'backlog'> = {};
    todayTasks.forEach((t) => {
      next[t.id] = action;
    });
    setEodActions(next);
  };

  const openHistory = () => {
    if (snapshots.length > 0) {
      const latest = snapshots[0];
      setSelectedSnapshotDate(latest.date);
      setExpandedHistory(
        new Set(
          latest.tasks
            .filter((t) => t.parentId === null)
            .map((t) => `${latest.date}:${t.id}`),
        ),
      );
    }
    setHistoryOpen(true);
  };

  // ====== Today Row ======
  const TodayRow = ({ task }: { task: Task }) => {
    const isParent = task.parentId === null;
    const childrenInToday = isParent ? getChildrenForToday(task.id) : [];
    const hasChildren = childrenInToday.length > 0;
    const isExpanded = expandedToday.has(task.id);
    const isDone = task.status === 'done';

    return (
      <div className="task-row-wrap">
        <div className={`task-row ${isDone ? 'done' : ''} ${isParent ? 'parent' : 'child'}`}>
          <div className="task-left">
            {hasChildren ? (
              <button className="expand-btn" onClick={() => toggleExpand(task.id, 'today')}>
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            ) : (
              <span className="expand-spacer" />
            )}

            <button
              className={`checkbox ${isDone ? 'checked' : ''} ${isParent ? 'parent-checkbox' : ''}`}
              onClick={() => toggleDone(task.id)}
              aria-label={isDone ? '完了を解除' : '完了にする'}
            >
              {isDone && <Check size={12} strokeWidth={3} />}
            </button>

            <span className="task-title">
              {task.title}
              {!task.isRecurring && <span className="single-badge">単発</span>}
            </span>
          </div>
        </div>
        {hasChildren && isExpanded && (
          <div className="children">
            {childrenInToday.map((c) => (
              <TodayRow key={c.id} task={c} />
            ))}
          </div>
        )}
      </div>
    );
  };

  // ====== EOD Row ======
  const EodRow = ({ task }: { task: Task }) => {
    const isParent = task.parentId === null;
    const childrenInToday = isParent ? getChildrenForToday(task.id) : [];
    const hasChildren = childrenInToday.length > 0;
    const isExpanded = expandedEod.has(task.id);
    const isDone = task.status === 'done';

    return (
      <div className="task-row-wrap">
        <div className={`task-row eod ${isDone ? 'done' : ''} ${isParent ? 'parent' : 'child'}`}>
          <div className="task-left">
            {hasChildren ? (
              <button className="expand-btn" onClick={() => toggleExpand(task.id, 'eod')}>
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            ) : (
              <span className="expand-spacer" />
            )}

            <button
              className={`checkbox ${isDone ? 'checked' : ''} ${isParent ? 'parent-checkbox' : ''}`}
              onClick={() => toggleDone(task.id)}
              aria-label={isDone ? '完了を解除' : '完了にする'}
            >
              {isDone && <Check size={12} strokeWidth={3} />}
            </button>

            <span className="task-title">
              {task.title}
              {!task.isRecurring && <span className="single-badge">単発</span>}
            </span>
          </div>

          <div className="eod-fate-area">
            {isDone ? (
              <span className="eod-fate done">
                → {task.isRecurring ? 'バックログへ' : 'アーカイブ'}
              </span>
            ) : (
              <div className="eod-radio-group">
                {(['carryOver', 'backlog'] as const).map((action) => (
                  <label
                    key={action}
                    className={`eod-radio-pill ${eodActions[task.id] === action ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name={`eod-${task.id}`}
                      checked={eodActions[task.id] === action}
                      onChange={() =>
                        setEodActions((prev) => ({ ...prev, [task.id]: action }))
                      }
                    />
                    {action === 'carryOver' ? '持ち越す' : 'バックログ'}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
        {hasChildren && isExpanded && (
          <div className="children">
            {childrenInToday.map((c) => (
              <EodRow key={c.id} task={c} />
            ))}
          </div>
        )}
      </div>
    );
  };

  // ====== History Row ======
  const HistoryRow = ({
    snap,
    taskSnap,
  }: {
    snap: DailySnapshot;
    taskSnap: TaskSnapshot;
  }) => {
    const isParent = taskSnap.parentId === null;
    const children = snap.tasks.filter((t) => t.parentId === taskSnap.id);
    const hasChildren = children.length > 0;
    const key = `${snap.date}:${taskSnap.id}`;
    const isExpanded = expandedHistory.has(key);
    const isDone = taskSnap.finalStatus === 'done';

    const fateLabel = (() => {
      switch (taskSnap.fate) {
        case 'done-to-backlog':
          return '→ バックログへ';
        case 'done-to-archive':
          return '→ アーカイブ';
        case 'carried-over':
          return '→ 持ち越し';
        case 'returned-to-backlog':
          return '→ バックログ';
      }
    })();

    return (
      <div className="task-row-wrap">
        <div
          className={`task-row eod readonly ${isDone ? 'done' : ''} ${
            isParent ? 'parent' : 'child'
          }`}
        >
          <div className="task-left">
            {hasChildren ? (
              <button className="expand-btn" onClick={() => toggleExpand(key, 'history')}>
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            ) : (
              <span className="expand-spacer" />
            )}

            <span
              className={`checkbox readonly ${isDone ? 'checked' : ''} ${
                isParent ? 'parent-checkbox' : ''
              }`}
            >
              {isDone && <Check size={12} strokeWidth={3} />}
            </span>

            <span className="task-title">
              {taskSnap.title}
              {!taskSnap.isRecurring && <span className="single-badge">単発</span>}
            </span>
          </div>

          <div className="eod-fate-area">
            <span className={`eod-fate ${isDone ? 'done' : 'pending'}`}>{fateLabel}</span>
          </div>
        </div>
        {hasChildren && isExpanded && (
          <div className="children">
            {children.map((c) => (
              <HistoryRow key={c.id} snap={snap} taskSnap={c} />
            ))}
          </div>
        )}
      </div>
    );
  };


  // ====== End-of-day modal ======
  const EndOfDayModal = () => (
    <div className="modal-backdrop" onClick={() => setShowEndOfDay(false)}>
      <div className="modal eod-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>1日を終える</h2>
            <div className="modal-subtitle">
              完了 {doneTasks.length} / 未完了 {todayTasks.length}
            </div>
          </div>
          <button className="icon-btn" onClick={() => setShowEndOfDay(false)} aria-label="閉じる">
            <X size={18} />
          </button>
        </div>

        {todayTasks.length > 0 && (
          <div className="eod-quick-bar">
            <span className="eod-quick-label">未完了をまとめて:</span>
            <button className="quick-btn" onClick={() => setAllEodActions('carryOver')}>
              全部持ち越す
            </button>
            <button className="quick-btn" onClick={() => setAllEodActions('backlog')}>
              全部バックログへ
            </button>
          </div>
        )}

        <div className="modal-body eod-body">
          {todayRoots.length === 0 ? (
            <div className="empty-mini">タスクがありません</div>
          ) : (
            todayRoots.map((t) => <EodRow key={t.id} task={t} />)
          )}
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={() => setShowEndOfDay(false)}>
            キャンセル
          </button>
          <button className="btn-primary" onClick={performEndOfDay}>
            確定して1日を終える
          </button>
        </div>
      </div>
    </div>
  );

  // ====== History modal ======
  const HistoryModal = () => {
    const activeSnap =
      snapshots.find((s) => s.date === selectedSnapshotDate) ?? snapshots[0] ?? null;

    const onChangeDate = (date: string) => {
      const snap = snapshots.find((s) => s.date === date);
      if (!snap) return;
      setSelectedSnapshotDate(snap.date);
      setExpandedHistory(
        new Set(snap.tasks.filter((t) => t.parentId === null).map((t) => `${snap.date}:${t.id}`)),
      );
    };

    if (snapshots.length === 0) {
      return (
        <div className="modal-backdrop" onClick={() => setHistoryOpen(false)}>
          <div className="modal eod-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>履歴</h2>
              <button className="icon-btn" onClick={() => setHistoryOpen(false)} aria-label="閉じる">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="history-detail-empty">履歴がありません</div>
            </div>
          </div>
        </div>
      );
    }

    if (!activeSnap) return null;

    const completed = activeSnap.tasks.filter((t) => t.finalStatus === 'done').length;
    const uncompleted = activeSnap.tasks.filter((t) => t.finalStatus === 'today').length;
    const roots = activeSnap.tasks.filter((t) => t.parentId === null);

    return (
      <div className="modal-backdrop" onClick={() => setHistoryOpen(false)}>
        <div className="modal eod-modal" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div className="history-header-content">
              <h2>履歴</h2>
              <div className="history-meta">
                完了 {completed} / 未完了 {uncompleted}
              </div>
            </div>
            <button className="icon-btn" onClick={() => setHistoryOpen(false)} aria-label="閉じる">
              <X size={18} />
            </button>
          </div>

          <div className="history-date-bar">
            <select
              className="history-date-select"
              value={activeSnap.date}
              onChange={(e) => onChangeDate(e.target.value)}
            >
              {snapshots.map((snap) => {
                const dateObj = new Date(snap.date);
                const label = dateObj.toLocaleDateString('ja-JP', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  weekday: 'long',
                });
                return (
                  <option key={snap.date} value={snap.date}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="modal-body eod-body">
            {roots.length === 0 ? (
              <div className="history-detail-empty">この日のタスクはありません</div>
            ) : (
              roots.map((t) => <HistoryRow key={t.id} snap={activeSnap} taskSnap={t} />)
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">日</div>
          <div className="brand-text">
            <div className="brand-title">今日のtodo</div>
            <div className="brand-date">
              {new Date().toLocaleDateString('ja-JP', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                weekday: 'long',
              })}
            </div>
          </div>
        </div>
        <div className="header-actions">
          <button className="header-btn" onClick={() => setShowBacklog(true)} aria-label="編集">
            <Edit3 size={14} /> <span className="header-btn-label">編集</span>
          </button>
          <button className="header-btn" onClick={openHistory} aria-label="履歴">
            <Calendar size={14} /> <span className="header-btn-label">履歴</span>
          </button>
          <button className="header-btn primary" onClick={openEndOfDay}>
            <span className="header-btn-label">1日を終える</span>
            <span className="header-btn-icon-fallback">✓</span>
          </button>
        </div>
      </header>

      <main className="main-area">
        <section className="today-section">
          <div className="today-meta">
            <span className="today-progress">
              {doneTasks.length} / {totalToday}
            </span>
            <span className="today-label">今日やること</span>
          </div>
          <div className="today-body">
            {todayRoots.length === 0 ? (
              <div className="empty-state">
                <div>まだ今日のtodoはありません</div>
                <button className="empty-cta" onClick={() => setShowBacklog(true)}>
                  <Edit3 size={14} /> バックログから選ぶ
                </button>
              </div>
            ) : (
              todayRoots.map((t) => <TodayRow key={t.id} task={t} />)
            )}
          </div>
        </section>
      </main>

      {showBacklog && (
        <BacklogContext.Provider
          value={{
            visibleTasks,
            expanded: expandedBacklog,
            toggleExpand: (id: string) => toggleExpand(id, 'backlog'),
            editingId,
            setEditingId,
            editingValue,
            setEditingValue,
            addingChildTo,
            setAddingChildTo,
            childTitle,
            setChildTitle,
            openMenuId,
            setOpenMenuId,
            handleDelete,
          }}
        >
          <div className="panel-backdrop" onClick={() => setShowBacklog(false)} />
          <aside className="backlog-panel right-panel">
            <div className="panel-header">
              <div className="panel-title-wrap">
                <h2>バックログ</h2>
                <span className="panel-subtitle">全タスク一覧</span>
              </div>
              <button className="icon-btn" onClick={() => setShowBacklog(false)} aria-label="閉じる">
                <X size={18} />
              </button>
            </div>
            <div className="panel-hint">
              <Star size={12} fill="currentColor" /> をタップで今日のtodoに入れる
            </div>
            <div className="panel-body">
              {backlogRoots.map((t) => (
                <BacklogRow key={t.id} task={t} />
              ))}
              <NewTaskInput
                value={newTaskTitle}
                onChange={setNewTaskTitle}
                onSubmit={(v) => {
                  addTask(v);
                  setNewTaskTitle('');
                }}
              />
            </div>
          </aside>
        </BacklogContext.Provider>
      )}

      {showEndOfDay && <EndOfDayModal />}
      {historyOpen && <HistoryModal />}
    </div>
  );
}
