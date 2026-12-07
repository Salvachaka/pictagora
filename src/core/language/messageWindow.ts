import type { MessageToken } from '../model/types';

export interface MessageWindowState {
  tokens: MessageToken[];
  undoStack: MessageToken[][];
  redoStack: MessageToken[][];
}

export function createMessageWindowState(): MessageWindowState {
  return {
    tokens: [],
    undoStack: [],
    redoStack: [],
  };
}

function pushHistory(state: MessageWindowState, nextTokens: MessageToken[]): MessageWindowState {
  const undoStack = [...state.undoStack.slice(-29), state.tokens];
  return {
    tokens: nextTokens,
    undoStack,
    redoStack: [],
  };
}

export function appendToken(state: MessageWindowState, token: MessageToken): MessageWindowState {
  return pushHistory(state, [...state.tokens, token]);
}

export function appendFreeText(state: MessageWindowState, text: string): MessageWindowState {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return state;
  const additions: MessageToken[] = words.map((w, idx) => ({
    id: `tok-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    text: w,
    baseText: w,
    vocalization: w,
    role: 'custom',
  }));
  return pushHistory(state, [...state.tokens, ...additions]);
}

export function backspaceToken(state: MessageWindowState): MessageWindowState {
  if (state.tokens.length === 0) return state;
  return pushHistory(state, state.tokens.slice(0, -1));
}

export function clearMessage(state: MessageWindowState): MessageWindowState {
  if (state.tokens.length === 0) return state;
  return pushHistory(state, []);
}

export function replaceLastTokenText(
  state: MessageWindowState,
  newText: string,
  newVocalization?: string,
): MessageWindowState {
  if (state.tokens.length === 0) return state;
  const last = state.tokens[state.tokens.length - 1];
  const updated: MessageToken = {
    ...last,
    text: newText,
    vocalization: newVocalization ?? newText,
  };
  return pushHistory(state, [...state.tokens.slice(0, -1), updated]);
}

export function undoMessage(state: MessageWindowState): MessageWindowState {
  if (state.undoStack.length === 0) return state;
  const previous = state.undoStack[state.undoStack.length - 1];
  return {
    tokens: previous,
    undoStack: state.undoStack.slice(0, -1),
    redoStack: [...state.redoStack, state.tokens],
  };
}

export function redoMessage(state: MessageWindowState): MessageWindowState {
  if (state.redoStack.length === 0) return state;
  const next = state.redoStack[state.redoStack.length - 1];
  return {
    tokens: next,
    undoStack: [...state.undoStack, state.tokens],
    redoStack: state.redoStack.slice(0, -1),
  };
}

export function toSpokenSentence(tokens: MessageToken[]): string {
  return tokens
    .map((t) => (t.vocalization || t.text).trim())
    .filter(Boolean)
    .join(' ');
}
