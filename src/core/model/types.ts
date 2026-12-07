export type PageSetKind = 'core' | 'motor' | 'express' | 'text' | 'aphasia';

export type PageType = 'grid' | 'toolbar' | 'messagebar' | 'dashboard';

export type GrammarRole =
  | 'pronoun'
  | 'verb'
  | 'noun'
  | 'adjective'
  | 'social'
  | 'question'
  | 'negation'
  | 'navigation'
  | 'custom';

export type AccessMethodType =
  | 'touch_enter'
  | 'touch_exit'
  | 'auditory_touch'
  | 'mouse_dwell'
  | 'scanning';

export type ScanPattern = 'row_col' | 'linear' | 'scan_groups';

export type VoiceEngineType = 'browser' | 'kokoro' | 'piper';

export type ToolbarLocation = 'left' | 'right' | 'bottom';

export interface SymbolRef {
  provider: 'local' | 'arasaac' | 'custom' | 'emoji';
  id: string;
  url?: string;
  alt?: string;
}

export type CommandAction =
  | { type: 'do_message'; mode: 'append_and_speak' | 'append' | 'speak_immediate'; text?: string; vocalization?: string }
  | { type: 'speak_message' }
  | { type: 'clear_message' }
  | { type: 'backspace' }
  | { type: 'undo_message' }
  | { type: 'redo_message' }
  | { type: 'copy_message_to_button' }
  | { type: 'link'; pageId: string; isVisit?: boolean; setDynamicHome?: boolean }
  | { type: 'go_back' }
  | { type: 'go_home' }
  | { type: 'extend_visit' }
  | { type: 'cancel_visit' }
  | { type: 'return_from_visit' }
  | { type: 'open_keyboard' }
  | { type: 'open_whiteboard' }
  | { type: 'open_support'; support: 'first_then' | 'mini_schedule' | 'visual_timer' }
  | { type: 'open_word_finder' }
  | { type: 'toggle_vocab_planner' }
  | { type: 'stop_sound' }
  | { type: 'inflect'; tag: string };

export interface ElementAccessOverrides {
  dwellTimeMs?: number;
  holdDebounceMs?: number;
}

export interface AacElement {
  id: string;
  elementType: 'button' | 'message_window';
  label: string;
  vocalization?: string;
  role: GrammarRole;
  symbol?: SymbolRef;
  backgroundColor?: string;
  borderColor?: string;
  audioCue?: string;
  contentUpdater?: 'static' | 'inflector' | 'predictor' | 'keyboard';
  inflectionTag?: string;
  linkIndicator?: 'none' | 'folder' | 'arrow';
  accessOverrides?: ElementAccessOverrides;
  commands: CommandAction[];
  deletedAt?: number | null;
}

export interface ElementPlacement {
  elementId: string;
  col: number;
  row: number;
  colSpan?: number;
  rowSpan?: number;
  visible: boolean;
}

export interface ScanGroup {
  id: string;
  name: string;
  scanOrder: number;
  stayInside: boolean;
  color: string;
  audioCue?: string;
  positions: Array<{ col: number; row: number }>;
}

export interface PageLayout {
  dimensionKey: string; // e.g. "4x4", "6x6"
  cols: number;
  rows: number;
  placements: ElementPlacement[];
  scanGroups: ScanGroup[];
}

export interface Page {
  id: string;
  title: string;
  type: PageType;
  locale: string;
  backgroundColor?: string;
  messageBarVisible: boolean;
  layouts: Record<string, PageLayout>;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface VocabList {
  id: string;
  name: string;
  words: string[];
  updatedAt: number;
}

export interface PronunciationException {
  id: string;
  from: string;
  to: string;
  locale: string;
  isRegex?: boolean;
}

export interface PageSet {
  id: string;
  name: string;
  description: string;
  kind: PageSetKind;
  locale: string;
  homePageId: string;
  quickFiresPageId?: string;
  topicsPageId?: string;
  keyboardPageId?: string;
  preferredGridDimensions: string[];
  activeGridDimension: string;
  pages: Record<string, Page>;
  elements: Record<string, AacElement>;
  vocabLists: VocabList[];
  activeVocabListId: string | null;
  vocabPlannerEnabled: boolean;
  updatedAt: number;
  syncHash: string;
  deletedAt?: number | null;
}

export interface ProfileSettings {
  uiLocale: string;
  highContrast: boolean;
  showMessageBar: boolean;
  showSymbolsInMessageBar: boolean;
  toolbarLocation: ToolbarLocation;
  editorPin: string | null;
  arasaacEnabled: boolean;
  voiceEngine: VoiceEngineType;
  voiceId: string;
  speechRate: number;
  speechPitch: number;
  pronunciationExceptions: PronunciationException[];
  accessMethod: AccessMethodType;
  dwellTimeMs: number;
  holdDebounceMs: number;
  scanPattern: ScanPattern;
  scanIntervalMs: number;
  scanAuditoryCue: boolean;
  modelingMode: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  activePageSetId: string;
  pageSets: Record<string, PageSet>;
  settings: ProfileSettings;
  updatedAt: number;
  syncHash: string;
  deletedAt?: number | null;
}

export interface UsageRecord {
  id: string;
  profileId: string;
  elementId: string;
  label: string;
  timestamp: number;
  modeling: boolean;
  accessMethod: AccessMethodType;
}

export interface LocalBackup {
  id: string;
  reason: 'cloud_restore' | 'obz_import' | 'json_import' | 'manual';
  createdAt: number;
  payload: string;
}

export interface MessageToken {
  id: string;
  text: string;
  baseText: string;
  vocalization: string;
  symbol?: SymbolRef;
  role: GrammarRole;
  elementId?: string;
}

export interface SyncEnvelope {
  version: 1;
  exportedAt: number;
  syncHash: string;
  activeProfileId: string;
  profiles: UserProfile[];
  customAssets: Record<string, string>; // assetId -> dataURL
}

export function createDefaultSettings(): ProfileSettings {
  return {
    uiLocale: 'es',
    highContrast: false,
    showMessageBar: true,
    showSymbolsInMessageBar: true,
    toolbarLocation: 'left',
    editorPin: null,
    arasaacEnabled: false,
    voiceEngine: 'browser',
    voiceId: '',
    speechRate: 0.98,
    speechPitch: 1.0,
    pronunciationExceptions: [],
    accessMethod: 'touch_enter',
    dwellTimeMs: 900,
    holdDebounceMs: 120,
    scanPattern: 'row_col',
    scanIntervalMs: 1300,
    scanAuditoryCue: true,
    modelingMode: false,
  };
}
