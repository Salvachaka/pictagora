import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { computeSyncHash, resolvePageLayout } from './commandEngine';
import type {
  AacElement,
  CommandAction,
  ElementPlacement,
  GrammarRole,
  Page,
  PageSet,
} from './types';

export interface ObfButton {
  id: string;
  label: string;
  vocalization?: string;
  image_id?: string;
  background_color?: string;
  border_color?: string;
  action?: string;
  actions?: string[];
  load_board?: {
    id?: string;
    name?: string;
    path?: string;
  };
  ext_pictagora_role?: GrammarRole;
  ext_pictagora_commands?: CommandAction[];
  ext_pictagora_hidden?: boolean;
  ext_pictagora_symbol?: AacElement['symbol'];
}

export interface ObfBoard {
  format: 'open-board-0.1';
  id: string;
  locale: string;
  name: string;
  description_html?: string;
  buttons: ObfButton[];
  grid: {
    rows: number;
    columns: number;
    order: Array<Array<string | null>>;
  };
  images: Array<{
    id: string;
    url?: string;
    data?: string;
    content_type?: string;
  }>;
  sounds: unknown[];
  ext_pictagora_layouts?: Page['layouts'];
}

export interface ObzManifest {
  format: 'open-board-0.1';
  root: string;
  paths: {
    boards: Record<string, string>;
    images: Record<string, string>;
    sounds: Record<string, string>;
  };
  ext_pictagora_pageset?: {
    id: string;
    name: string;
    description: string;
    kind: PageSet['kind'];
    locale: string;
    activeGridDimension: string;
    preferredGridDimensions: string[];
  };
}

const ROLE_TO_OBF_BG: Record<GrammarRole, string> = {
  pronoun: 'rgb(254, 243, 199)',
  verb: 'rgb(220, 252, 231)',
  noun: 'rgb(255, 237, 213)',
  adjective: 'rgb(219, 234, 254)',
  social: 'rgb(252, 231, 243)',
  question: 'rgb(237, 233, 254)',
  negation: 'rgb(254, 226, 226)',
  navigation: 'rgb(224, 242, 254)',
  custom: 'rgb(255, 255, 255)',
};

export function exportPageToObf(
  pageSet: PageSet,
  page: Page,
  customAssets: Record<string, string> = {},
): ObfBoard {
  const layout = resolvePageLayout(page, pageSet.activeGridDimension);
  const order: Array<Array<string | null>> = Array.from({ length: layout.rows }, () =>
    Array.from({ length: layout.cols }, () => null),
  );
  const buttons: ObfButton[] = [];
  const images: ObfBoard['images'] = [];
  const seenImages = new Set<string>();

  for (const placement of layout.placements) {
    const el = pageSet.elements[placement.elementId];
    if (!el || el.deletedAt) continue;

    if (
      placement.row >= 0 &&
      placement.row < layout.rows &&
      placement.col >= 0 &&
      placement.col < layout.cols
    ) {
      order[placement.row][placement.col] = el.id;
    }

    const linkCmd = el.commands.find((c) => c.type === 'link');
    const obfActions: string[] = [];
    for (const c of el.commands) {
      if (c.type === 'speak_message') obfActions.push(':speak');
      else if (c.type === 'clear_message') obfActions.push(':clear');
      else if (c.type === 'backspace') obfActions.push(':backspace');
      else if (c.type === 'go_home') obfActions.push(':home');
    }

    let imageId: string | undefined;
    if (el.symbol) {
      imageId = `${el.symbol.provider}_${el.symbol.id}`;
      if (!seenImages.has(imageId)) {
        seenImages.add(imageId);
        if (el.symbol.provider === 'custom' && customAssets[el.symbol.id]) {
          images.push({
            id: imageId,
            data: customAssets[el.symbol.id],
            content_type: 'image/webp',
          });
        } else if (el.symbol.url) {
          images.push({
            id: imageId,
            url: el.symbol.url,
          });
        }
      }
    }

    const btn: ObfButton = {
      id: el.id,
      label: el.label,
      vocalization: el.vocalization,
      image_id: imageId,
      background_color: el.backgroundColor ?? ROLE_TO_OBF_BG[el.role],
      border_color: el.borderColor,
      actions: obfActions.length > 0 ? obfActions : undefined,
      load_board:
        linkCmd && linkCmd.type === 'link'
          ? {
              id: linkCmd.pageId,
              name: pageSet.pages[linkCmd.pageId]?.title,
              path: `boards/${linkCmd.pageId}.obf`,
            }
          : undefined,
      ext_pictagora_role: el.role,
      ext_pictagora_commands: el.commands,
      ext_pictagora_hidden: !placement.visible,
      ext_pictagora_symbol: el.symbol,
    };
    buttons.push(btn);
  }

  return {
    format: 'open-board-0.1',
    id: page.id,
    locale: page.locale || pageSet.locale,
    name: page.title,
    buttons,
    grid: {
      rows: layout.rows,
      columns: layout.cols,
      order,
    },
    images,
    sounds: [],
    ext_pictagora_layouts: page.layouts,
  };
}

export function exportPageSetToObz(
  pageSet: PageSet,
  customAssets: Record<string, string> = {},
): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const boardPaths: Record<string, string> = {};

  for (const page of Object.values(pageSet.pages)) {
    if (page.deletedAt) continue;
    const obf = exportPageToObf(pageSet, page, customAssets);
    const boardPath = `boards/${page.id}.obf`;
    boardPaths[page.id] = boardPath;
    files[boardPath] = strToU8(JSON.stringify(obf, null, 2));
  }

  const rootPath = boardPaths[pageSet.homePageId] ?? Object.values(boardPaths)[0] ?? 'boards/home.obf';

  const manifest: ObzManifest = {
    format: 'open-board-0.1',
    root: rootPath,
    paths: {
      boards: boardPaths,
      images: {},
      sounds: {},
    },
    ext_pictagora_pageset: {
      id: pageSet.id,
      name: pageSet.name,
      description: pageSet.description,
      kind: pageSet.kind,
      locale: pageSet.locale,
      activeGridDimension: pageSet.activeGridDimension,
      preferredGridDimensions: pageSet.preferredGridDimensions,
    },
  };

  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  return zipSync(files, { level: 6 });
}

function obfButtonToElement(btn: ObfButton, imageLookup: Map<string, ObfBoard['images'][number]>): AacElement {
  let commands: CommandAction[];
  if (btn.ext_pictagora_commands && btn.ext_pictagora_commands.length > 0) {
    commands = btn.ext_pictagora_commands;
  } else {
    commands = [];
    if (btn.load_board?.id) {
      commands.push({ type: 'link', pageId: btn.load_board.id });
    }
    const actionList = [...(btn.action ? [btn.action] : []), ...(btn.actions ?? [])];
    for (const act of actionList) {
      if (act === ':speak') commands.push({ type: 'speak_message' });
      else if (act === ':clear') commands.push({ type: 'clear_message' });
      else if (act === ':backspace') commands.push({ type: 'backspace' });
      else if (act === ':home') commands.push({ type: 'go_home' });
    }
    if (commands.length === 0) {
      commands.push({ type: 'do_message', mode: 'append_and_speak' });
    }
  }

  let symbol = btn.ext_pictagora_symbol;
  if (!symbol && btn.image_id) {
    const img = imageLookup.get(btn.image_id);
    if (img?.url) {
      symbol = { provider: 'custom', id: img.id, url: img.url, alt: btn.label };
    } else if (img?.data) {
      symbol = { provider: 'custom', id: img.id, url: img.data, alt: btn.label };
    }
  }

  return {
    id: btn.id,
    elementType: 'button',
    label: btn.label,
    vocalization: btn.vocalization,
    role: btn.ext_pictagora_role ?? (btn.load_board?.id ? 'navigation' : 'custom'),
    symbol,
    backgroundColor: btn.background_color,
    borderColor: btn.border_color,
    linkIndicator: btn.load_board?.id ? 'folder' : 'none',
    commands,
  };
}

export function importObfBoard(obf: ObfBoard): { page: Page; elements: Record<string, AacElement> } {
  const imageLookup = new Map(obf.images.map((img) => [img.id, img]));
  const elements: Record<string, AacElement> = {};
  const buttonMap = new Map(obf.buttons.map((b) => [b.id, b]));
  const placements: ElementPlacement[] = [];

  for (let row = 0; row < obf.grid.rows; row++) {
    const rowArr = obf.grid.order[row] ?? [];
    for (let col = 0; col < obf.grid.columns; col++) {
      const btnId = rowArr[col];
      if (!btnId) continue;
      const btn = buttonMap.get(btnId);
      if (!btn) continue;
      elements[btn.id] = obfButtonToElement(btn, imageLookup);
      placements.push({
        elementId: btn.id,
        col,
        row,
        colSpan: 1,
        rowSpan: 1,
        visible: !btn.ext_pictagora_hidden,
      });
    }
  }

  const dimKey = `${obf.grid.columns}x${obf.grid.rows}`;
  const layouts: Record<string, Page['layouts'][string]> = obf.ext_pictagora_layouts
    ? { ...obf.ext_pictagora_layouts }
    : {
        [dimKey]: {
          dimensionKey: dimKey,
          cols: obf.grid.columns,
          rows: obf.grid.rows,
          placements,
          scanGroups: [],
        },
      };

  const page: Page = {
    id: obf.id,
    title: obf.name,
    type: 'grid',
    locale: obf.locale || 'es',
    messageBarVisible: true,
    layouts,
    updatedAt: Date.now(),
  };

  return { page, elements };
}

export function importObzToPageSet(bytes: Uint8Array): PageSet {
  const unzipped = unzipSync(bytes);
  const manifestBytes = unzipped['manifest.json'];
  if (!manifestBytes) {
    throw new Error('Invalid .obz archive: missing manifest.json');
  }
  const manifest = JSON.parse(strFromU8(manifestBytes)) as ObzManifest;
  const pages: Record<string, Page> = {};
  const elements: Record<string, AacElement> = {};

  let homePageId = '';
  const boardEntries = Object.entries(manifest.paths?.boards ?? {});

  for (const [, relPath] of boardEntries) {
    const boardBytes = unzipped[relPath];
    if (!boardBytes) continue;
    const obf = JSON.parse(strFromU8(boardBytes)) as ObfBoard;
    const imported = importObfBoard(obf);
    pages[imported.page.id] = imported.page;
    Object.assign(elements, imported.elements);
    if (relPath === manifest.root) {
      homePageId = imported.page.id;
    }
  }

  const pageIds = Object.keys(pages);
  if (!homePageId && pageIds.length > 0) {
    homePageId = pageIds[0];
  }

  const meta = manifest.ext_pictagora_pageset;
  const firstPage = pages[homePageId];
  const firstDim = firstPage ? Object.keys(firstPage.layouts)[0] ?? '4x4' : '4x4';

  const pageSet: PageSet = {
    id: meta?.id ?? `imported-${Date.now()}`,
    name: meta?.name ?? firstPage?.title ?? 'Tablero importado',
    description: meta?.description ?? 'Importado desde Open Board Format (.obz)',
    kind: meta?.kind ?? 'core',
    locale: meta?.locale ?? firstPage?.locale ?? 'es',
    homePageId,
    preferredGridDimensions: meta?.preferredGridDimensions ?? [firstDim],
    activeGridDimension: meta?.activeGridDimension ?? firstDim,
    pages,
    elements,
    vocabLists: [],
    activeVocabListId: null,
    vocabPlannerEnabled: false,
    updatedAt: Date.now(),
    syncHash: '',
  };
  pageSet.syncHash = computeSyncHash({
    pages: pageSet.pages,
    elements: pageSet.elements,
    activeGridDimension: pageSet.activeGridDimension,
  });
  return pageSet;
}
