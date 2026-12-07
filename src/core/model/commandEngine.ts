import type {
  AacElement,
  CommandAction,
  Page,
  PageLayout,
  PageSet,
} from './types';

export interface VisitState {
  active: boolean;
  returnPageId: string | null;
  extended: boolean;
}

export interface NavigationState {
  currentPageId: string;
  dynamicHomePageId: string;
  history: string[];
  visit: VisitState;
}

export function createNavigationState(pageSet: PageSet): NavigationState {
  return {
    currentPageId: pageSet.homePageId,
    dynamicHomePageId: pageSet.homePageId,
    history: [],
    visit: {
      active: false,
      returnPageId: null,
      extended: false,
    },
  };
}

export function resolvePageLayout(page: Page, preferredDimension: string): PageLayout {
  if (page.layouts[preferredDimension]) {
    return page.layouts[preferredDimension];
  }
  const availableKeys = Object.keys(page.layouts);
  if (availableKeys.length === 0) {
    return {
      dimensionKey: preferredDimension,
      cols: 4,
      rows: 4,
      placements: [],
      scanGroups: [],
    };
  }
  // Pick closest layout by cell count
  const [targetCols, targetRows] = parseDimension(preferredDimension);
  const targetArea = targetCols * targetRows;
  let bestKey = availableKeys[0];
  let bestDiff = Infinity;
  for (const key of availableKeys) {
    const layout = page.layouts[key];
    const diff = Math.abs(layout.cols * layout.rows - targetArea);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return page.layouts[bestKey];
}

export function parseDimension(dim: string): [number, number] {
  const parts = dim.split(/[x,]/).map((n) => Number.parseInt(n.trim(), 10));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && parts[0] > 0 && parts[1] > 0) {
    return [parts[0], parts[1]];
  }
  return [4, 4];
}

export interface CommandSideEffects {
  appendTokens: Array<{ text: string; vocalization: string; element: AacElement }>;
  speakImmediate: string[];
  speakMessage: boolean;
  clearMessage: boolean;
  backspace: boolean;
  undoMessage: boolean;
  redoMessage: boolean;
  copyMessageToButton: boolean;
  stopSound: boolean;
  openKeyboard: boolean;
  openWhiteboard: boolean;
  openWordFinder: boolean;
  toggleVocabPlanner: boolean;
  openSupport: 'first_then' | 'mini_schedule' | 'visual_timer' | null;
  inflectTags: string[];
}

export function executeElementCommands(
  pageSet: PageSet,
  nav: NavigationState,
  element: AacElement,
): { nav: NavigationState; effects: CommandSideEffects } {
  const nextNav: NavigationState = {
    currentPageId: nav.currentPageId,
    dynamicHomePageId: nav.dynamicHomePageId,
    history: [...nav.history],
    visit: { ...nav.visit },
  };

  const effects: CommandSideEffects = {
    appendTokens: [],
    speakImmediate: [],
    speakMessage: false,
    clearMessage: false,
    backspace: false,
    undoMessage: false,
    redoMessage: false,
    copyMessageToButton: false,
    stopSound: false,
    openKeyboard: false,
    openWhiteboard: false,
    openWordFinder: false,
    toggleVocabPlanner: false,
    openSupport: null,
    inflectTags: [],
  };

  let explicitlyNavigated = false;
  let participatedInVisitCompletion = false;

  const commands: CommandAction[] =
    element.commands.length > 0
      ? element.commands
      : [{ type: 'do_message', mode: 'append_and_speak' }];

  for (const cmd of commands) {
    switch (cmd.type) {
      case 'do_message': {
        const text = (cmd.text ?? element.label).trim();
        const vocalization = (cmd.vocalization ?? element.vocalization ?? text).trim();
        if (cmd.mode === 'speak_immediate') {
          if (vocalization) effects.speakImmediate.push(vocalization);
        } else {
          if (text) {
            effects.appendTokens.push({ text, vocalization, element });
          }
          if (cmd.mode === 'append_and_speak' && vocalization) {
            effects.speakImmediate.push(vocalization);
          }
        }
        participatedInVisitCompletion = true;
        break;
      }
      case 'speak_message':
        effects.speakMessage = true;
        break;
      case 'clear_message':
        effects.clearMessage = true;
        break;
      case 'backspace':
        effects.backspace = true;
        break;
      case 'undo_message':
        effects.undoMessage = true;
        break;
      case 'redo_message':
        effects.redoMessage = true;
        break;
      case 'copy_message_to_button':
        effects.copyMessageToButton = true;
        break;
      case 'stop_sound':
        effects.stopSound = true;
        break;
      case 'link': {
        if (pageSet.pages[cmd.pageId] && !pageSet.pages[cmd.pageId].deletedAt) {
          if (cmd.pageId !== nextNav.currentPageId) {
            nextNav.history.push(nextNav.currentPageId);
          }
          if (cmd.setDynamicHome) {
            nextNav.dynamicHomePageId = cmd.pageId;
          }
          if (cmd.isVisit) {
            const origin = nextNav.visit.active && nextNav.visit.returnPageId
              ? nextNav.visit.returnPageId
              : nextNav.currentPageId;
            nextNav.visit = {
              active: true,
              returnPageId: origin,
              extended: false,
            };
          } else {
            nextNav.visit = { active: false, returnPageId: null, extended: false };
          }
          nextNav.currentPageId = cmd.pageId;
          explicitlyNavigated = true;
        }
        break;
      }
      case 'go_back': {
        const prev = nextNav.history.pop();
        if (prev && pageSet.pages[prev]) {
          nextNav.currentPageId = prev;
        }
        nextNav.visit = { active: false, returnPageId: null, extended: false };
        explicitlyNavigated = true;
        break;
      }
      case 'go_home': {
        const targetHome = pageSet.pages[nextNav.dynamicHomePageId]
          ? nextNav.dynamicHomePageId
          : pageSet.homePageId;
        if (targetHome !== nextNav.currentPageId) {
          nextNav.history.push(nextNav.currentPageId);
        }
        nextNav.currentPageId = targetHome;
        nextNav.visit = { active: false, returnPageId: null, extended: false };
        explicitlyNavigated = true;
        break;
      }
      case 'extend_visit': {
        if (nextNav.visit.active) {
          nextNav.visit.extended = true;
        }
        break;
      }
      case 'cancel_visit': {
        nextNav.visit = { active: false, returnPageId: null, extended: false };
        break;
      }
      case 'return_from_visit': {
        if (nextNav.visit.active && nextNav.visit.returnPageId && pageSet.pages[nextNav.visit.returnPageId]) {
          nextNav.currentPageId = nextNav.visit.returnPageId;
        }
        nextNav.visit = { active: false, returnPageId: null, extended: false };
        explicitlyNavigated = true;
        break;
      }
      case 'open_keyboard':
        effects.openKeyboard = true;
        break;
      case 'open_whiteboard':
        effects.openWhiteboard = true;
        break;
      case 'open_word_finder':
        effects.openWordFinder = true;
        break;
      case 'toggle_vocab_planner':
        effects.toggleVocabPlanner = true;
        break;
      case 'open_support':
        effects.openSupport = cmd.support;
        break;
      case 'inflect':
        effects.inflectTags.push(cmd.tag);
        break;
    }
  }

  // Visit Mode auto-return after a communicative action (unless extended or explicitly navigated)
  if (
    !explicitlyNavigated &&
    participatedInVisitCompletion &&
    nextNav.visit.active &&
    !nextNav.visit.extended &&
    nextNav.visit.returnPageId &&
    pageSet.pages[nextNav.visit.returnPageId]
  ) {
    nextNav.currentPageId = nextNav.visit.returnPageId;
    nextNav.visit = { active: false, returnPageId: null, extended: false };
  }

  return { nav: nextNav, effects };
}

export interface WordSearchStep {
  pageId: string;
  pageTitle: string;
  elementId: string;
  label: string;
  hidden: boolean;
}

export interface WordSearchResult {
  targetElementId: string;
  label: string;
  pageId: string;
  steps: WordSearchStep[];
  includesHidden: boolean;
}

export function normalizeForSearch(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function findWordPaths(
  pageSet: PageSet,
  startPageId: string,
  query: string,
  options: { includeHidden?: boolean; maxResults?: number } = {},
): WordSearchResult[] {
  const normalizedQuery = normalizeForSearch(query);
  if (!normalizedQuery) return [];
  const includeHidden = options.includeHidden ?? true;
  const maxResults = options.maxResults ?? 20;

  const visitedPages = new Set<string>();
  const queue: Array<{ pageId: string; steps: WordSearchStep[]; includesHidden: boolean }> = [
    { pageId: startPageId, steps: [], includesHidden: false },
  ];

  // Also include homePageId if starting elsewhere so every reachable word can be found
  if (startPageId !== pageSet.homePageId && pageSet.pages[pageSet.homePageId]) {
    queue.push({ pageId: pageSet.homePageId, steps: [], includesHidden: false });
  }

  const results: WordSearchResult[] = [];
  const seenTargets = new Set<string>();

  while (queue.length > 0 && results.length < maxResults) {
    const current = queue.shift()!;
    if (visitedPages.has(current.pageId)) continue;
    visitedPages.add(current.pageId);

    const page = pageSet.pages[current.pageId];
    if (!page || page.deletedAt) continue;

    const layout = resolvePageLayout(page, pageSet.activeGridDimension);

    for (const placement of layout.placements) {
      if (!placement.visible && !includeHidden) continue;
      const el = pageSet.elements[placement.elementId];
      if (!el || el.deletedAt) continue;

      const stepHidden = !placement.visible;
      const labelNorm = normalizeForSearch(el.label);
      const vocNorm = normalizeForSearch(el.vocalization ?? '');

      const step: WordSearchStep = {
        pageId: page.id,
        pageTitle: page.title,
        elementId: el.id,
        label: el.label,
        hidden: stepHidden,
      };

      if (
        (labelNorm.includes(normalizedQuery) || vocNorm.includes(normalizedQuery)) &&
        !seenTargets.has(`${page.id}:${el.id}`)
      ) {
        seenTargets.add(`${page.id}:${el.id}`);
        results.push({
          targetElementId: el.id,
          label: el.label,
          pageId: page.id,
          steps: [...current.steps, step],
          includesHidden: current.includesHidden || stepHidden,
        });
      }

      for (const cmd of el.commands) {
        if (cmd.type === 'link' && !visitedPages.has(cmd.pageId) && pageSet.pages[cmd.pageId]) {
          queue.push({
            pageId: cmd.pageId,
            steps: [...current.steps, step],
            includesHidden: current.includesHidden || stepHidden,
          });
        }
      }
    }
  }

  return results.sort((a, b) => a.steps.length - b.steps.length);
}

export function computeSyncHash(input: unknown): string {
  const str = JSON.stringify(input);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
