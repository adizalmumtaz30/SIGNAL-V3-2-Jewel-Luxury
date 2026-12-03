import { useReducer } from 'react';
import { cloneElements } from '../domain/cards/templates';
import type { CardElementSchema } from '../domain/cards/types';

export interface CardLayoutSnapshot {
  frontElements: CardElementSchema[];
  backElements: CardElementSchema[];
}

export interface CardStudioHistoryState {
  activeSide: 'front' | 'back';
  selectedElementId: string | null;
  present: CardLayoutSnapshot;
  past: CardLayoutSnapshot[];
  future: CardLayoutSnapshot[];
}

export type CardStudioAction =
  | { type: 'SET_SIDE'; side: 'front' | 'back' }
  | { type: 'SELECT_ELEMENT'; elementId: string | null }
  | { type: 'RESET_LAYOUT'; snapshot: CardLayoutSnapshot; keepSelection?: boolean }
  | { type: 'COMMIT_SIDE_ELEMENTS'; side: 'front' | 'back'; elements: CardElementSchema[] }
  | {
      type: 'UPDATE_ELEMENT';
      side: 'front' | 'back';
      elementId: string;
      patch: Partial<CardElementSchema>;
      recordHistory?: boolean;
    }
  | { type: 'PUSH_SNAPSHOT'; snapshot: CardLayoutSnapshot }
  | { type: 'LIVE_UPDATE_ELEMENTS'; side: 'front' | 'back'; elements: CardElementSchema[] }
  | { type: 'UNDO' }
  | { type: 'REDO' };

const MAX_HISTORY_STEPS = 30;

function cloneSnapshot(snap: CardLayoutSnapshot): CardLayoutSnapshot {
  return {
    frontElements: cloneElements(snap.frontElements),
    backElements: cloneElements(snap.backElements),
  };
}

function withHistoryPush(
  state: CardStudioHistoryState,
  nextPresent: CardLayoutSnapshot
): CardStudioHistoryState {
  const nextPast = [...state.past, cloneSnapshot(state.present)].slice(-MAX_HISTORY_STEPS);
  return {
    ...state,
    present: cloneSnapshot(nextPresent),
    past: nextPast,
    future: [],
  };
}

function reducer(state: CardStudioHistoryState, action: CardStudioAction): CardStudioHistoryState {
  switch (action.type) {
    case 'SET_SIDE':
      return {
        ...state,
        activeSide: action.side,
        selectedElementId: null,
      };
    case 'SELECT_ELEMENT':
      return {
        ...state,
        selectedElementId: action.elementId,
      };
    case 'RESET_LAYOUT':
      return {
        ...state,
        selectedElementId: action.keepSelection ? state.selectedElementId : null,
        present: cloneSnapshot(action.snapshot),
        past: [],
        future: [],
      };
    case 'COMMIT_SIDE_ELEMENTS': {
      const nextPresent: CardLayoutSnapshot = {
        frontElements:
          action.side === 'front'
            ? cloneElements(action.elements)
            : state.present.frontElements,
        backElements:
          action.side === 'back'
            ? cloneElements(action.elements)
            : state.present.backElements,
      };
      return withHistoryPush(state, nextPresent);
    }
    case 'PUSH_SNAPSHOT': {
      const nextPast = [...state.past, cloneSnapshot(action.snapshot)].slice(-MAX_HISTORY_STEPS);
      return {
        ...state,
        past: nextPast,
        future: [],
      };
    }
    case 'LIVE_UPDATE_ELEMENTS': {
      return {
        ...state,
        present: {
          frontElements:
            action.side === 'front'
              ? cloneElements(action.elements)
              : state.present.frontElements,
          backElements:
            action.side === 'back'
              ? cloneElements(action.elements)
              : state.present.backElements,
        },
      };
    }
    case 'UPDATE_ELEMENT': {
      const targetList =
        action.side === 'front' ? state.present.frontElements : state.present.backElements;
      const updatedList = targetList.map((el) =>
        el.id === action.elementId
          ? {
              ...el,
              ...action.patch,
              style: action.patch.style ? { ...el.style, ...action.patch.style } : el.style,
            }
          : el
      );
      const nextPresent: CardLayoutSnapshot = {
        frontElements: action.side === 'front' ? updatedList : state.present.frontElements,
        backElements: action.side === 'back' ? updatedList : state.present.backElements,
      };
      if (action.recordHistory === false) {
        return { ...state, present: nextPresent };
      }
      return withHistoryPush(state, nextPresent);
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1]!;
      const nextPast = state.past.slice(0, -1);
      const nextFuture = [cloneSnapshot(state.present), ...state.future].slice(
        0,
        MAX_HISTORY_STEPS
      );
      return {
        ...state,
        present: cloneSnapshot(previous),
        past: nextPast,
        future: nextFuture,
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0]!;
      const nextFuture = state.future.slice(1);
      const nextPast = [...state.past, cloneSnapshot(state.present)].slice(-MAX_HISTORY_STEPS);
      return {
        ...state,
        present: cloneSnapshot(next),
        past: nextPast,
        future: nextFuture,
      };
    }
    default:
      return state;
  }
}

export function useCardStudioHistory(initialSnapshot: CardLayoutSnapshot) {
  const [state, dispatch] = useReducer(reducer, {
    activeSide: 'front',
    selectedElementId: null,
    present: cloneSnapshot(initialSnapshot),
    past: [],
    future: [],
  });

  return {
    state,
    dispatch,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
