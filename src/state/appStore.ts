import { computed, signal } from '@preact/signals';
import {
  AuditoryTouchTracker,
  DwellTracker,
  ScanController,
  type ScanState,
} from '../core/access/accessController';
import { setLocale, t } from '../core/i18n';
import {
  appendFreeText,
  appendToken,
  backspaceToken,
  clearMessage,
  createMessageWindowState,
  redoMessage,
  replaceLastTokenText,
  toSpokenSentence,
  undoMessage,
  type MessageWindowState,
} from '../core/language/messageWindow';
import { localPredictor } from '../core/language/predictor';
import { getInflector } from '../core/language/spanishInflector';
import {
  computeSyncHash,
  createNavigationState,
  executeElementCommands,
  normalizeForSearch,
  resolvePageLayout,
  type NavigationState,
  type WordSearchResult,
} from '../core/model/commandEngine';
import type {
  AacElement,
  Page,
  PageSet,
  ProfileSettings,
  SyncEnvelope,
  UserProfile,
} from '../core/model/types';
import { playAudioCue, unlockAudioOnFirstGesture } from '../core/speech/audioCues';
import { speechEngine } from '../core/speech/speechEngine';
import {
  createLocalBackup,
  getAllCustomAssets,
  getLatestLocalBackup,
  getMeta,
  listProfiles,
  logUsageRecord,
  requestPersistentStorage,
  saveCustomAsset,
  saveProfile,
  setMeta,
} from '../core/storage/db';
import { createStarterProfile } from '../data/presets/es';

export type ActiveModal =
  | null
  | 'editor'
  | 'account'
  | 'supports'
  | 'search'
  | 'vocab'
  | 'analytics';

export type SupportTab = 'first_then' | 'visual_timer' | 'mini_schedule' | 'whiteboard';

const starter = createStarterProfile();

export const profilesSignal = signal<UserProfile[]>([starter]);
export const activeProfileIdSignal = signal<string>(starter.id);
export const customAssetsSignal = signal<Record<string, string>>({});
export const navSignal = signal<NavigationState>(
  createNavigationState(starter.pageSets[starter.activePageSetId]),
);
export const messageSignal = signal<MessageWindowState>(createMessageWindowState());
export const editModeSignal = signal<boolean>(false);
export const selectedCellPosSignal = signal<{ col: number; row: number; elementId: string | null } | null>(null);
export const swapSourceSignal = signal<{ col: number; row: number } | null>(null);
export const activeModalSignal = signal<ActiveModal>(null);
export const supportTabSignal = signal<SupportTab>('first_then');
export const keyboardOpenSignal = signal<boolean>(false);
export const toastSignal = signal<string | null>(null);
export const guidedSearchSignal = signal<WordSearchResult | null>(null);
export const pwaPromptSignal = signal<{
  offlineReady: boolean;
  needRefresh: boolean;
  applyUpdate?: () => void;
}>({ offlineReady: false, needRefresh: false });

export const authSessionSignal = signal<{ token: string; email: string; lastSyncAt: number | null; lastSyncHash: string | null } | null>(null);

export const scanController = new ScanController();
export const dwellTracker = new DwellTracker();
export const auditoryTouchTracker = new AuditoryTouchTracker();

export const scanStateSignal = signal<ScanState>(scanController.getState());
export const dwellStateSignal = signal<{ targetId: string | null; progress: number }>({
  targetId: null,
  progress: 0,
});
export const auditoryPreviewIdSignal = signal<string | null>(null);

let toastTimeout: ReturnType<typeof setTimeout> | null = null;
let lastTapAt = 0;
let lastTappedElementId: string | null = null;

export const activeProfile = computed<UserProfile>(() => {
  const list = profilesSignal.value;
  return list.find((p) => p.id === activeProfileIdSignal.value) ?? list[0] ?? starter;
});

export const activePageSet = computed<PageSet>(() => {
  const profile = activeProfile.value;
  return (
    profile.pageSets[profile.activePageSetId] ??
    Object.values(profile.pageSets)[0]
  );
});

export const activePage = computed<Page | null>(() => {
  const ps = activePageSet.value;
  return ps.pages[navSignal.value.currentPageId] ?? ps.pages[ps.homePageId] ?? null;
});

export const activeLayout = computed(() => {
  const page = activePage.value;
  if (!page) return null;
  return resolvePageLayout(page, activePageSet.value.activeGridDimension);
});

export function showToast(msg: string, durationMs = 3000): void {
  toastSignal.value = msg;
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toastSignal.value = null;
  }, durationMs);
}

export function isElementAllowedByVocabPlanner(ps: PageSet, el: AacElement): boolean {
  if (!ps.vocabPlannerEnabled || !ps.activeVocabListId) return true;
  const list = ps.vocabLists.find((l) => l.id === ps.activeVocabListId);
  if (!list || list.words.length === 0) return true;
  // Always keep pure navigation buttons accessible if they link to another page or back
  if (el.commands.some((c) => c.type === 'go_back' || c.type === 'go_home')) return true;
  const normalizedSet = new Set(list.words.map((w) => normalizeForSearch(w)));
  return normalizedSet.has(normalizeForSearch(el.label));
}

export function startScanningNow(): void {
  const layout = activeLayout.value;
  const ps = activePageSet.value;
  const settings = activeProfile.value.settings;
  if (!layout) return;
  scanController.configure(layout, settings.scanPattern, (elId) => {
    const el = ps.elements[elId];
    return Boolean(el && !el.deletedAt && isElementAllowedByVocabPlanner(ps, el));
  });
  scanStateSignal.value = scanController.start();
}

export function syncScannerWithCurrentPage(): void {
  const layout = activeLayout.value;
  const ps = activePageSet.value;
  const settings = activeProfile.value.settings;
  if (!layout) return;
  const wasActive = scanStateSignal.value.active;
  scanController.configure(layout, settings.scanPattern, (elId) => {
    const el = ps.elements[elId];
    return Boolean(el && !el.deletedAt && isElementAllowedByVocabPlanner(ps, el));
  });
  if ((settings.accessMethod === 'scanning' || wasActive) && !editModeSignal.value && !activeModalSignal.value) {
    scanStateSignal.value = scanController.start();
  } else {
    scanStateSignal.value = scanController.stop();
  }
}

export async function initializeStore(): Promise<void> {
  void requestPersistentStorage();
  try {
    const [storedProfiles, savedActiveId, assets, savedSession] = await Promise.all([
      listProfiles(),
      getMeta('activeProfileId'),
      getAllCustomAssets(),
      getMeta('authSession'),
    ]);

    customAssetsSignal.value = assets;

    if (storedProfiles.length > 0) {
      profilesSignal.value = storedProfiles;
      const validId =
        savedActiveId && storedProfiles.some((p) => p.id === savedActiveId)
          ? savedActiveId
          : storedProfiles[0].id;
      activeProfileIdSignal.value = validId;
    } else {
      const initial = createStarterProfile();
      profilesSignal.value = [initial];
      activeProfileIdSignal.value = initial.id;
      await saveProfile(initial);
      await setMeta('activeProfileId', initial.id);
    }

    if (savedSession) {
      try {
        authSessionSignal.value = JSON.parse(savedSession);
      } catch {
        // Ignore malformed local session cache
      }
    }

    const ps = activePageSet.value;
    navSignal.value = createNavigationState(ps);
    await setLocale(activeProfile.value.settings.uiLocale || 'es');
    applyThemeAttribute(activeProfile.value.settings.highContrast);
    syncScannerWithCurrentPage();
  } catch {
    // Keep starter in-memory fallback if IndexedDB is restricted
    applyThemeAttribute(activeProfile.value.settings.highContrast);
    syncScannerWithCurrentPage();
  }
}

export function applyThemeAttribute(highContrast: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = highContrast ? 'high-contrast' : 'standard';
  }
}

export async function updateActiveProfile(updater: (profile: UserProfile) => UserProfile): Promise<void> {
  const current = activeProfile.value;
  const nextRaw = updater(current);
  const updatedAt = Date.now();
  const next: UserProfile = {
    ...nextRaw,
    updatedAt,
    syncHash: computeSyncHash({
      name: nextRaw.name,
      activePageSetId: nextRaw.activePageSetId,
      pageSets: nextRaw.pageSets,
      settings: nextRaw.settings,
    }),
  };

  profilesSignal.value = profilesSignal.value.map((p) => (p.id === next.id ? next : p));
  applyThemeAttribute(next.settings.highContrast);
  await saveProfile(next);
  syncScannerWithCurrentPage();
}

export async function updateActivePageSet(updater: (ps: PageSet) => PageSet): Promise<void> {
  await updateActiveProfile((profile) => {
    const ps = profile.pageSets[profile.activePageSetId];
    const nextPsRaw = updater(ps);
    const nextPs: PageSet = {
      ...nextPsRaw,
      updatedAt: Date.now(),
      syncHash: computeSyncHash({
        activeGridDimension: nextPsRaw.activeGridDimension,
        pages: nextPsRaw.pages,
        elements: nextPsRaw.elements,
        vocabLists: nextPsRaw.vocabLists,
        activeVocabListId: nextPsRaw.activeVocabListId,
        vocabPlannerEnabled: nextPsRaw.vocabPlannerEnabled,
      }),
    };
    return {
      ...profile,
      pageSets: { ...profile.pageSets, [nextPs.id]: nextPs },
    };
  });
}

export async function updateSettings(patch: Partial<ProfileSettings>): Promise<void> {
  await updateActiveProfile((profile) => ({
    ...profile,
    settings: { ...profile.settings, ...patch },
  }));
  if (patch.uiLocale) {
    await setLocale(patch.uiLocale);
  }
}

export async function switchProfile(profileId: string): Promise<void> {
  const target = profilesSignal.value.find((p) => p.id === profileId);
  if (!target) return;
  activeProfileIdSignal.value = target.id;
  await setMeta('activeProfileId', target.id);
  const ps = target.pageSets[target.activePageSetId] ?? Object.values(target.pageSets)[0];
  navSignal.value = createNavigationState(ps);
  messageSignal.value = createMessageWindowState();
  applyThemeAttribute(target.settings.highContrast);
  syncScannerWithCurrentPage();
}

export async function createNewProfile(name: string): Promise<void> {
  const cleanName = name.trim() || 'Nuevo perfil';
  const created = createStarterProfile(cleanName, `profile-${Date.now()}`);
  profilesSignal.value = [created, ...profilesSignal.value];
  await saveProfile(created);
  await switchProfile(created.id);
}

export async function switchPageSet(pageSetId: string): Promise<void> {
  const profile = activeProfile.value;
  const target = profile.pageSets[pageSetId];
  if (!target) return;
  await updateActiveProfile((p) => ({ ...p, activePageSetId: pageSetId }));
  navSignal.value = createNavigationState(target);
  keyboardOpenSignal.value = target.kind === 'text';
  syncScannerWithCurrentPage();
}

export function navigateToPage(pageId: string, isVisit = false): void {
  const ps = activePageSet.value;
  if (!ps.pages[pageId]) return;
  const nav = navSignal.value;
  navSignal.value = {
    currentPageId: pageId,
    dynamicHomePageId: nav.dynamicHomePageId,
    history: pageId !== nav.currentPageId ? [...nav.history, nav.currentPageId] : nav.history,
    visit: isVisit
      ? { active: true, returnPageId: nav.currentPageId, extended: false }
      : { active: false, returnPageId: null, extended: false },
  };
  syncScannerWithCurrentPage();
}

export function speakText(text: string, interrupt = true, deferUntilTouchEnd = false): void {
  const settings = activeProfile.value.settings;
  const ps = activePageSet.value;
  speechEngine.speak(text, {
    engine: settings.voiceEngine,
    voiceId: settings.voiceId,
    locale: ps.locale || settings.uiLocale || 'es',
    rate: settings.speechRate,
    pitch: settings.speechPitch,
    exceptions: settings.pronunciationExceptions,
    interrupt,
    deferUntilTouchEnd,
  });
}

export function speakCurrentMessage(deferUntilTouchEnd = false): void {
  const sentence = toSpokenSentence(messageSignal.value.tokens);
  if (!sentence) return;
  localPredictor.learnSentence(sentence);
  speakText(sentence, true, deferUntilTouchEnd);
}

export function stopAllAudioAndScan(): void {
  speechEngine.stop();
  if (scanStateSignal.value.active && !scanStateSignal.value.paused) {
    scanStateSignal.value = scanController.pause();
  }
}

export function applyInflectionTag(tag: string): void {
  const tokens = messageSignal.value.tokens;
  if (tokens.length === 0) return;
  const last = tokens[tokens.length - 1];
  const inflector = getInflector(activePageSet.value.locale || 'es');
  const nextWord = inflector.inflect(last.text, tag, last.baseText);
  messageSignal.value = replaceLastTokenText(messageSignal.value, nextWord, nextWord);
  speakText(nextWord, true);
}

export function activateElement(
  element: AacElement,
  fromScanner = false,
  deferSpeechUntilTouchEnd = false,
): void {
  unlockAudioOnFirstGesture();
  const settings = activeProfile.value.settings;
  const now = Date.now();

  // Anti-bounce filter against accidental tremor double-taps on the same button
  const debounceMs = element.accessOverrides?.holdDebounceMs ?? settings.holdDebounceMs;
  if (!fromScanner && debounceMs > 0 && lastTappedElementId === element.id && now - lastTapAt < debounceMs) {
    return;
  }
  lastTapAt = now;
  lastTappedElementId = element.id;

  // Auditory Touch mode: 1st tap speaks preview cue, 2nd tap activates
  if (!fromScanner && settings.accessMethod === 'auditory_touch') {
    const decision = auditoryTouchTracker.tap(element.id);
    if (decision === 'preview') {
      auditoryPreviewIdSignal.value = element.id;
      playAudioCue('cue');
      speakText(element.audioCue || element.label, true, deferSpeechUntilTouchEnd);
      return;
    }
    auditoryPreviewIdSignal.value = null;
  }

  const ps = activePageSet.value;
  const { nav, effects } = executeElementCommands(ps, navSignal.value, element);
  const changedPage = nav.currentPageId !== navSignal.value.currentPageId;
  navSignal.value = nav;

  playAudioCue(changedPage ? 'enter_nav' : 'enter');

  // Clear guided search when target reached
  if (guidedSearchSignal.value?.targetElementId === element.id) {
    guidedSearchSignal.value = null;
  }

  for (const tok of effects.appendTokens) {
    messageSignal.value = appendToken(messageSignal.value, {
      id: `tok-${now}-${Math.random().toString(36).slice(2, 6)}`,
      text: tok.text,
      baseText: tok.text,
      vocalization: tok.vocalization,
      symbol: tok.element.symbol,
      role: tok.element.role,
      elementId: tok.element.id,
    });
  }

  if (effects.stopSound) speechEngine.stop();
  for (const phrase of effects.speakImmediate) {
    speakText(phrase, true, deferSpeechUntilTouchEnd);
  }
  if (effects.speakMessage) speakCurrentMessage(deferSpeechUntilTouchEnd);
  if (effects.clearMessage) messageSignal.value = clearMessage(messageSignal.value);
  if (effects.backspace) messageSignal.value = backspaceToken(messageSignal.value);
  if (effects.undoMessage) messageSignal.value = undoMessage(messageSignal.value);
  if (effects.redoMessage) messageSignal.value = redoMessage(messageSignal.value);
  if (effects.copyMessageToButton) void copyMessageToQuickFires();
  if (effects.openKeyboard) keyboardOpenSignal.value = true;
  if (effects.openWhiteboard) {
    supportTabSignal.value = 'whiteboard';
    activeModalSignal.value = 'supports';
  }
  if (effects.openSupport) {
    supportTabSignal.value = effects.openSupport;
    activeModalSignal.value = 'supports';
  }
  if (effects.openWordFinder) activeModalSignal.value = 'search';
  if (effects.toggleVocabPlanner) {
    void updateActivePageSet((cur) => ({ ...cur, vocabPlannerEnabled: !cur.vocabPlannerEnabled }));
  }
  for (const tag of effects.inflectTags) {
    applyInflectionTag(tag);
  }

  // Local-only usage log (Usage vs Modeling)
  void logUsageRecord({
    id: `use-${now}-${Math.random().toString(36).slice(2, 7)}`,
    profileId: activeProfile.value.id,
    elementId: element.id,
    label: element.label,
    timestamp: now,
    modeling: settings.modelingMode,
    accessMethod: settings.accessMethod,
  }).catch(() => {});

  if (changedPage) {
    syncScannerWithCurrentPage();
  }
}

export async function copyMessageToQuickFires(): Promise<void> {
  const sentence = toSpokenSentence(messageSignal.value.tokens);
  if (!sentence) return;

  await updateActivePageSet((ps) => {
    const targetPageId = ps.quickFiresPageId ?? ps.homePageId;
    const page = ps.pages[targetPageId];
    if (!page) return ps;
    const layout = resolvePageLayout(page, ps.activeGridDimension);
    const occupied = new Set(layout.placements.map((p) => `${p.col},${p.row}`));

    let freePos: { col: number; row: number } | null = null;
    for (let r = 0; r < layout.rows && !freePos; r++) {
      for (let c = 0; c < layout.cols; c++) {
        if (!occupied.has(`${c},${r}`)) {
          freePos = { col: c, row: r };
          break;
        }
      }
    }
    if (!freePos) return ps;

    const newId = `phrase-${Date.now()}`;
    const newEl: AacElement = {
      id: newId,
      elementType: 'button',
      label: sentence,
      vocalization: sentence,
      role: 'social',
      symbol: { provider: 'local', id: 'chat', alt: sentence },
      commands: [{ type: 'do_message', mode: 'speak_immediate' }],
    };

    const nextLayout = {
      ...layout,
      placements: [
        ...layout.placements,
        { elementId: newId, col: freePos.col, row: freePos.row, colSpan: 1, rowSpan: 1, visible: true },
      ],
    };

    return {
      ...ps,
      elements: { ...ps.elements, [newId]: newEl },
      pages: {
        ...ps.pages,
        [page.id]: {
          ...page,
          updatedAt: Date.now(),
          layouts: { ...page.layouts, [layout.dimensionKey]: nextLayout },
        },
      },
    };
  });

  showToast(t('communicator.savedPhraseToast'));
}

export function buildSyncEnvelope(): SyncEnvelope {
  const profiles = profilesSignal.value.filter((p) => !p.deletedAt);
  const customAssets = customAssetsSignal.value;
  const syncHash = computeSyncHash({
    activeProfileId: activeProfileIdSignal.value,
    profiles: profiles.map((p) => ({ id: p.id, syncHash: p.syncHash })),
    assetKeys: Object.keys(customAssets).sort(),
  });
  return {
    version: 1,
    exportedAt: Date.now(),
    syncHash,
    activeProfileId: activeProfileIdSignal.value,
    profiles,
    customAssets,
  };
}

/**
 * Safely restores a SyncEnvelope after creating a recoverable local backup (Golden Rule).
 */
export async function applyEnvelopeWithBackup(
  envelope: SyncEnvelope,
  reason: 'cloud_restore' | 'json_import',
): Promise<void> {
  await createLocalBackup(reason, buildSyncEnvelope());

  for (const [assetId, dataUrl] of Object.entries(envelope.customAssets ?? {})) {
    await saveCustomAsset(assetId, dataUrl);
  }
  customAssetsSignal.value = { ...customAssetsSignal.value, ...(envelope.customAssets ?? {}) };

  const validProfiles = envelope.profiles.filter((p) => !p.deletedAt);
  if (validProfiles.length === 0) return;

  for (const p of validProfiles) {
    await saveProfile(p);
  }

  profilesSignal.value = validProfiles;
  const nextActive = validProfiles.some((p) => p.id === envelope.activeProfileId)
    ? envelope.activeProfileId
    : validProfiles[0].id;
  activeProfileIdSignal.value = nextActive;
  await setMeta('activeProfileId', nextActive);

  const active = validProfiles.find((p) => p.id === nextActive) ?? validProfiles[0];
  const ps = active.pageSets[active.activePageSetId] ?? Object.values(active.pageSets)[0];
  navSignal.value = createNavigationState(ps);
  applyThemeAttribute(active.settings.highContrast);
  await setLocale(active.settings.uiLocale || 'es');
  syncScannerWithCurrentPage();
}

export async function restoreLatestBackup(): Promise<boolean> {
  const backup = await getLatestLocalBackup();
  if (!backup) return false;
  const envelope = JSON.parse(backup.payload) as SyncEnvelope;
  await applyEnvelopeWithBackup(envelope, 'json_import');
  return true;
}

export async function saveAuthSession(
  session: { token: string; email: string; lastSyncAt: number | null; lastSyncHash: string | null } | null,
): Promise<void> {
  authSessionSignal.value = session;
  await setMeta('authSession', session ? JSON.stringify(session) : '');
}

export async function registerCustomAsset(dataUrl: string): Promise<string> {
  const id = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await saveCustomAsset(id, dataUrl);
  customAssetsSignal.value = { ...customAssetsSignal.value, [id]: dataUrl };
  return id;
}

export function appendKeyboardText(text: string): void {
  if (!text.trim()) return;
  messageSignal.value = appendFreeText(messageSignal.value, text);
  speakText(text, true);
}
