import { useEffect, useRef, useState, type DragEvent, type WheelEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project_Detail, Project_State, Project_Task } from '../../../../Hooks/Projects/projectTypes';
import * as Icon from '../../../../Imports/icons';
import Task_Card from './Task_Card';
import Quick_Add from './Quick_Add';
import { columnTasks, dropPlacement, statePhases, type Drop_Placement } from './projectFormat';

const EDGE_PX = 70;
const EDGE_STEP_PX = 22;
const MIN_BOARD_PX = 360;
const BOTTOM_GAP_PX = 24;

const collapsedKey = (projectId: string) => `intristock-project-collapsed.${projectId}`;
const HIDE_EMPTY_KEY = 'intristock-project-hide-empty';

const loadCollapsed = (projectId: string): string[] => {
  try {
    const value = JSON.parse(localStorage.getItem(collapsedKey(projectId)) ?? '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
};

interface Project_Board_Props {
  project: Project_Detail;
  tasks: Project_Task[];
  canEdit: boolean;
  onOpen: (task: Project_Task) => void;
  onMove: (task: Project_Task, stateId: string, placement: Drop_Placement) => void;
  onQuickAdd: (stateId: string, title: string) => Promise<unknown>;
}

interface Drop_Target {
  stateId: string;
  beforeId: string | null;
}

/**
 * O quadro: uma coluna por estado (as seguidas com a mesma divisão juntas), arrastar
 * entre colunas e dentro delas (drag and drop nativo: uma linha mostra onde fica), criar
 * já numa coluna, recolher colunas e esconder as vazias (no browser).
 */
const Project_Board = ({ project, tasks, canEdit, onOpen, onMove, onQuickAdd }: Project_Board_Props) => {
  const { t } = useTranslation();
  const boardRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<Project_Task | null>(null);
  const [target, setTarget] = useState<Drop_Target | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>(() => loadCollapsed(project.id));
  const [hideEmpty, setHideEmpty] = useState(() => localStorage.getItem(HIDE_EMPTY_KEY) === '1');
  const phases = statePhases(project.states);
  const labelColor = (label: string) => project.settings.labels.find((item) => item.name === label)?.color ?? 0;

  // O quadro cabe na altura do ecrã: as colunas fazem scroll por dentro
  useEffect(() => {
    const fit = () => {
      const board = boardRef.current;
      if (!board) return;
      const top = board.getBoundingClientRect().top;
      board.style.height = `${Math.max(MIN_BOARD_PX, window.innerHeight - top - BOTTOM_GAP_PX)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const isHidden = (stateId: string) =>
    hideEmpty && !dragging && adding !== stateId && columnTasks(tasks, stateId).length === 0;

  const toggleCollapsed = (stateId: string) => {
    const next = collapsed.includes(stateId) ? collapsed.filter((id) => id !== stateId) : [...collapsed, stateId];
    setCollapsed(next);
    localStorage.setItem(collapsedKey(project.id), JSON.stringify(next));
  };

  const toggleHideEmpty = () => {
    localStorage.setItem(HIDE_EMPTY_KEY, hideEmpty ? '0' : '1');
    setHideEmpty(!hideEmpty);
  };

  const finishDrag = () => {
    setDragging(null);
    setTarget(null);
  };

  const dropIn = (stateId: string) => {
    if (!dragging) return;
    const beforeId = target?.stateId === stateId ? target.beforeId : null;
    const column = columnTasks(tasks, stateId);
    const placement = dropPlacement(column, dragging, beforeId);
    if (placement) onMove(dragging, stateId, placement);
    finishDrag();
  };

  const scrollNearEdges = (event: DragEvent) => {
    const board = boardRef.current;
    if (!board || !dragging) return;
    const box = board.getBoundingClientRect();
    if (event.clientX < box.left + EDGE_PX) board.scrollLeft -= EDGE_STEP_PX;
    else if (event.clientX > box.right - EDGE_PX) board.scrollLeft += EDGE_STEP_PX;
  };

  const scrollSideways = (event: WheelEvent) => {
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) boardRef.current?.scrollBy({ left: event.deltaY });
  };

  const dropHandlers = (stateId: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      if (!(event.target as HTMLElement).closest('.Task_Card')) setTarget({ stateId, beforeId: null });
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      dropIn(stateId);
    },
  });

  const dropLine = <div className="Task_Drop_Line" />;

  const column = (state: Project_State) => {
    if (isHidden(state.id)) return null;
    const items = columnTasks(tasks, state.id);
    const over = target?.stateId === state.id;

    if (collapsed.includes(state.id)) {
      return (
        <section key={state.id} className={`Board_Column Collapsed${over ? ' Over' : ''}`} {...dropHandlers(state.id)}>
          <button
            type="button"
            className="Board_Column_Strip"
            onClick={() => toggleCollapsed(state.id)}
            title={t('projects.board.expand', { name: state.name })}
          >
            <span className={`State_Dot State_${state.color}`} />
            <span className="Board_Column_Count">{items.length}</span>
            <span className="Board_Column_Name">{state.name}</span>
          </button>
        </section>
      );
    }

    return (
      <section key={state.id} className={`Board_Column${over ? ' Over' : ''}`} {...dropHandlers(state.id)}>
        <header onWheel={scrollSideways}>
          <button
            type="button"
            className="Board_Column_Toggle"
            onClick={() => toggleCollapsed(state.id)}
            title={t('projects.board.collapse')}
          >
            <span className={`State_Dot State_${state.color}`} />
            <span className="Board_Column_Name">{state.name}</span>
          </button>
          <span className="Board_Column_Count">{items.length}</span>
          {canEdit && (
            <button
              type="button"
              className="Icon_Button Tiny"
              onClick={() => setAdding(state.id)}
              aria-label={t('projects.board.addIn', { state: state.name })}
              title={t('projects.board.addIn', { state: state.name })}
            >
              <Icon.Plus />
            </button>
          )}
        </header>
        <div className="Board_Column_Body">
          {adding === state.id && (
            <Quick_Add onAdd={(title) => onQuickAdd(state.id, title)} onDone={() => setAdding(null)} />
          )}
          {items.map((task, index) => (
            <div key={task.id} className="Board_Card_Slot">
              {over && target?.beforeId === task.id && dropLine}
              <Task_Card
                task={task}
                labelColor={labelColor}
                dragging={dragging?.id === task.id}
                onOpen={() => onOpen(task)}
                onDragStart={canEdit ? () => setDragging(task) : undefined}
                onDragEnd={finishDrag}
                onDragOverCard={
                  canEdit
                    ? (after) =>
                        setTarget({ stateId: state.id, beforeId: after ? (items[index + 1]?.id ?? null) : task.id })
                    : undefined
                }
              />
            </div>
          ))}
          {over && target?.beforeId === null && dropLine}
          {items.length === 0 && !over && adding !== state.id && (
            <p className="Board_Column_Empty">{t('projects.board.empty')}</p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="Project_Board">
      <div className="Project_Board_Tools">
        <label className="Project_Toggle">
          <input type="checkbox" checked={hideEmpty} onChange={toggleHideEmpty} />
          {t('projects.board.hideEmpty')}
        </label>
      </div>
      {hideEmpty && !dragging && tasks.length === 0 && (
        <p className="Board_Column_Empty">{t('projects.board.noResults')}</p>
      )}

      <div ref={boardRef} className={`Board_Columns${phases ? ' Phased' : ''}`} onDragOver={scrollNearEdges}>
        {!phases && project.states.map(column)}
        {phases?.map((phase, index) => {
          if (!phase.states.some((state) => !isHidden(state.id))) return null;
          return (
            <div key={phase.key} className="Board_Phase">
              <span className="Board_Phase_Head">
                <span className="Board_Phase_Number">{index + 1}</span>
                <strong>{phase.name ?? t('projects.board.otherColumns')}</strong>
              </span>
              <div className="Board_Phase_Columns">{phase.states.map(column)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Project_Board;
