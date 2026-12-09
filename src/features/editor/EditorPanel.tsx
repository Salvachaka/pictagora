import { useEffect, useRef, useState } from 'preact/hooks';
import { availableLocales, currentLocale, t, tList } from '../../core/i18n';
import { resolvePageLayout } from '../../core/model/commandEngine';
import { exportPageSetToObz, importObfBoard, importObzToPageSet, type ObfBoard } from '../../core/model/obfAdapter';
import type {
  AacElement,
  AccessMethodType,
  CommandAction,
  GrammarRole,
  Page,
  ScanPattern,
  SyncEnvelope,
  ToolbarLocation,
  VoiceEngineType,
} from '../../core/model/types';
import {
  browserVoicesVersion,
  lastSpeechStatus,
  neuralDownloadState,
  speechEngine,
} from '../../core/speech/speechEngine';
import { compressImageFile, createLocalBackup } from '../../core/storage/db';
import {
  searchArasaacSymbols,
  searchLocalSymbols,
  type ArasaacSearchResult,
} from '../../core/symbols/catalog';
import {
  activeLayout,
  activePage,
  activePageSet,
  activeProfile,
  applyEnvelopeWithBackup,
  buildSyncEnvelope,
  createNewProfile,
  customAssetsSignal,
  editModeSignal,
  navigateToPage,
  profilesSignal,
  registerCustomAsset,
  restoreLatestBackup,
  selectedCellPosSignal,
  showToast,
  speakText,
  swapSourceSignal,
  switchPageSet,
  switchProfile,
  updateActivePageSet,
  updateActiveProfile,
  updateSettings,
} from '../../state/appStore';
import { SymbolView } from '../communicator/SymbolView';

type EditorTab = 'cell' | 'grid' | 'voice' | 'access' | 'portability' | 'about';

const ROLES: GrammarRole[] = [
  'pronoun',
  'verb',
  'noun',
  'adjective',
  'social',
  'question',
  'negation',
  'navigation',
  'custom',
];

export default function EditorPanel({ onClose }: { onClose: () => void }) {
  const selectedCell = selectedCellPosSignal.value;
  const [tab, setTab] = useState<EditorTab>(selectedCell ? 'cell' : 'grid');

  const profile = activeProfile.value;
  const ps = activePageSet.value;
  const page = activePage.value;
  const layout = activeLayout.value;
  const settings = profile.settings;
  const neuralState = neuralDownloadState.value;

  const existingPlacement =
    selectedCell && layout
      ? layout.placements.find((p) => p.col === selectedCell.col && p.row === selectedCell.row)
      : undefined;
  const existingElement =
    selectedCell?.elementId ? ps.elements[selectedCell.elementId] : undefined;

  const [label, setLabel] = useState(existingElement?.label ?? '');
  const [vocalization, setVocalization] = useState(existingElement?.vocalization ?? '');
  const [role, setRole] = useState<GrammarRole>(existingElement?.role ?? 'custom');
  const [visible, setVisible] = useState(existingPlacement?.visible ?? true);
  const [symbol, setSymbol] = useState<AacElement['symbol']>(existingElement?.symbol);
  const [actionKind, setActionKind] = useState<
    'append_speak' | 'speak_immediate' | 'link' | 'visit' | 'go_home' | 'go_back'
  >(() => {
    const first = existingElement?.commands[0];
    if (!first) return 'append_speak';
    if (first.type === 'do_message' && first.mode === 'speak_immediate') return 'speak_immediate';
    if (first.type === 'link') return first.isVisit ? 'visit' : 'link';
    if (first.type === 'go_home') return 'go_home';
    if (first.type === 'go_back') return 'go_back';
    return 'append_speak';
  });
  const [targetPageId, setTargetPageId] = useState<string>(() => {
    const first = existingElement?.commands[0];
    if (first && first.type === 'link') return first.pageId;
    return Object.keys(ps.pages)[0] ?? '';
  });

  const [symQuery, setSymQuery] = useState('');
  const [arasaacResults, setArasaacResults] = useState<ArasaacSearchResult[]>([]);
  const [arasaacLoading, setArasaacLoading] = useState(false);

  const [newPageTitle, setNewPageTitle] = useState('');
  const [newProfileName, setNewProfileName] = useState('');
  const [pinDraft, setPinDraft] = useState(settings.editorPin ?? '');
  const [excFrom, setExcFrom] = useState('');
  const [excTo, setExcTo] = useState('');

  const selectedCellKey = selectedCell
    ? `${selectedCell.col}:${selectedCell.row}:${selectedCell.elementId ?? ''}`
    : '';
  const lastSyncedCellKeyRef = useRef(selectedCellKey);

  useEffect(() => {
    if (!selectedCell || selectedCellKey === lastSyncedCellKeyRef.current) return;
    lastSyncedCellKeyRef.current = selectedCellKey;
    const el = selectedCell.elementId ? ps.elements[selectedCell.elementId] : undefined;
    const pl = layout?.placements.find(
      (p) => p.col === selectedCell.col && p.row === selectedCell.row,
    );
    setLabel(el?.label ?? '');
    setVocalization(el?.vocalization ?? '');
    setRole(el?.role ?? 'custom');
    setVisible(pl?.visible ?? true);
    setSymbol(el?.symbol);
    setTab('cell');
  }, [selectedCellKey]);

  const handleSaveCell = async (e: Event) => {
    e.preventDefault();
    if (!selectedCell || !page || !layout) return;
    const cleanLabel = label.trim() || 'Botón';

    let commands: CommandAction[];
    switch (actionKind) {
      case 'speak_immediate':
        commands = [{ type: 'do_message', mode: 'speak_immediate' }];
        break;
      case 'link':
        commands = [{ type: 'link', pageId: targetPageId, isVisit: false }];
        break;
      case 'visit':
        commands = [{ type: 'link', pageId: targetPageId, isVisit: true }];
        break;
      case 'go_home':
        commands = [{ type: 'go_home' }];
        break;
      case 'go_back':
        commands = [{ type: 'go_back' }];
        break;
      default:
        commands = [{ type: 'do_message', mode: 'append_and_speak' }];
    }

    const elementId = existingElement?.id ?? `btn-${Date.now()}`;
    const updatedElement: AacElement = {
      id: elementId,
      elementType: 'button',
      label: cleanLabel,
      vocalization: vocalization.trim() || undefined,
      role,
      symbol,
      linkIndicator: actionKind === 'link' || actionKind === 'visit' ? 'folder' : 'none',
      commands,
    };

    await updateActivePageSet((cur) => {
      const curPage = cur.pages[page.id];
      const curLayout = resolvePageLayout(curPage, cur.activeGridDimension);
      const filtered = curLayout.placements.filter(
        (p) => !(p.col === selectedCell.col && p.row === selectedCell.row),
      );
      filtered.push({
        elementId,
        col: selectedCell.col,
        row: selectedCell.row,
        colSpan: 1,
        rowSpan: 1,
        visible,
      });

      return {
        ...cur,
        elements: { ...cur.elements, [elementId]: updatedElement },
        pages: {
          ...cur.pages,
          [curPage.id]: {
            ...curPage,
            updatedAt: Date.now(),
            layouts: {
              ...curPage.layouts,
              [curLayout.dimensionKey]: { ...curLayout, placements: filtered },
            },
          },
        },
      };
    });

    selectedCellPosSignal.value = null;
    onClose();
  };

  const handleUploadPhoto = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file, 512);
    const assetId = await registerCustomAsset(compressed);
    setSymbol({ provider: 'custom', id: assetId, alt: label || file.name });
  };

  const handleArasaacSearch = async () => {
    if (!settings.arasaacEnabled || !symQuery.trim()) return;
    setArasaacLoading(true);
    try {
      const res = await searchArasaacSymbols(symQuery, ps.locale || 'es');
      setArasaacResults(res);
    } finally {
      setArasaacLoading(false);
    }
  };

  const handleCreatePage = async () => {
    if (!newPageTitle.trim()) return;
    const newId = `page-${Date.now()}`;
    const [cols, rows] = ps.activeGridDimension.split('x').map((n) => Number.parseInt(n, 10) || 4);
    const newPage: Page = {
      id: newId,
      title: newPageTitle.trim(),
      type: 'grid',
      locale: ps.locale,
      messageBarVisible: true,
      updatedAt: Date.now(),
      layouts: {
        [ps.activeGridDimension]: {
          dimensionKey: ps.activeGridDimension,
          cols,
          rows,
          placements: [],
          scanGroups: [],
        },
      },
    };
    await updateActivePageSet((cur) => ({
      ...cur,
      pages: { ...cur.pages, [newId]: newPage },
    }));
    setNewPageTitle('');
    navigateToPage(newId, false);
  };

  const handleExportObz = () => {
    const bytes = exportPageSetToObz(ps, customAssetsSignal.value);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ps.id}.obz`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportObz = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      await createLocalBackup('obz_import', buildSyncEnvelope());
      showToast(t('editor.backupCreatedNotice'));

      let importedPs;
      if (file.name.toLowerCase().endsWith('.obf')) {
        const text = await file.text();
        const obf = JSON.parse(text) as ObfBoard;
        const { page: impPage, elements } = importObfBoard(obf);
        const dim = Object.keys(impPage.layouts)[0] ?? '4x4';
        importedPs = {
          ...ps,
          id: `obf-${Date.now()}`,
          name: obf.name || file.name,
          homePageId: impPage.id,
          activeGridDimension: dim,
          preferredGridDimensions: [dim],
          pages: { [impPage.id]: impPage },
          elements,
          updatedAt: Date.now(),
        };
      } else {
        const buf = new Uint8Array(await file.arrayBuffer());
        importedPs = importObzToPageSet(buf);
      }

      await updateActiveProfile((p) => ({
        ...p,
        activePageSetId: importedPs.id,
        pageSets: { ...p.pageSets, [importedPs.id]: importedPs },
      }));
      navigateToPage(importedPs.homePageId, false);
      showToast(t('editor.importSuccess'));
    } catch {
      showToast(t('editor.importError'));
    }
  };

  const handleExportJsonBackup = () => {
    const envelope = buildSyncEnvelope();
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pictagora-backup-${new Date().toISOString().slice(0, 10)}.pictagora.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as SyncEnvelope;
      if (!parsed || !Array.isArray(parsed.profiles)) throw new Error('invalid');
      await applyEnvelopeWithBackup(parsed, 'json_import');
      showToast(t('editor.importSuccess'));
    } catch {
      showToast(t('editor.importError'));
    }
  };

  const localSymbols = searchLocalSymbols(symQuery);
  void browserVoicesVersion.value;
  const allVoices = speechEngine.listAllVoices(ps.locale || 'es');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.title')}
      class="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl"
    >
      {/* Header */}
      <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 class="text-base font-bold sm:text-lg">{t('editor.title')}</h2>
        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              editModeSignal.value = false;
              selectedCellPosSignal.value = null;
              onClose();
            }}
            class="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold"
          >
            {t('editor.exitEdit')}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('app.close')}
            class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
          >
            {t('app.close')}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div class="flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold">
        {(
          [
            ['cell', t('editor.tabCell')],
            ['grid', t('editor.tabGrid')],
            ['voice', t('editor.tabVoice')],
            ['access', t('editor.tabAccess')],
            ['portability', t('editor.tabPortability')],
            ['about', t('editor.tabAbout')],
          ] as Array<[EditorTab, string]>
        ).map(([id, name]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            class={`shrink-0 rounded-xl px-3 py-1.5 ${
              tab === id
                ? 'bg-[var(--accent-speak)] text-slate-950'
                : 'bg-[var(--bg-surface)] text-[var(--ink-primary)]'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      {/* Body */}
      <div class="flex-1 overflow-y-auto p-4 text-sm">
        {tab === 'cell' && (
          <div>
            {!selectedCell ? (
              <p class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-[var(--ink-muted)]">
                {t('editor.selectCellHint')}
              </p>
            ) : (
              <form onSubmit={handleSaveCell} class="space-y-4">
                <div class="grid gap-3 sm:grid-cols-2">
                  <label class="block">
                    <span class="mb-1 block text-xs font-bold">{t('editor.cellLabel')}</span>
                    <input
                      type="text"
                      value={label}
                      onInput={(e) => setLabel((e.target as HTMLInputElement).value)}
                      class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                      required
                    />
                  </label>
                  <label class="block">
                    <span class="mb-1 block text-xs font-bold">{t('editor.cellVocalization')}</span>
                    <input
                      type="text"
                      value={vocalization}
                      onInput={(e) => setVocalization((e.target as HTMLInputElement).value)}
                      class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    />
                  </label>
                </div>

                <div class="grid gap-3 sm:grid-cols-2">
                  <label class="block">
                    <span class="mb-1 block text-xs font-bold">{t('editor.cellRole')}</span>
                    <select
                      value={role}
                      onChange={(e) => setRole((e.target as HTMLSelectElement).value as GrammarRole)}
                      class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {t(`roles.${r}`)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label class="block">
                    <span class="mb-1 block text-xs font-bold">{t('editor.cellActionType')}</span>
                    <select
                      value={actionKind}
                      onChange={(e) =>
                        setActionKind(
                          (e.target as HTMLSelectElement).value as typeof actionKind,
                        )
                      }
                      class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <option value="append_speak">{t('editor.actionAppendSpeak')}</option>
                      <option value="speak_immediate">{t('editor.actionSpeakImmediate')}</option>
                      <option value="link">{t('editor.actionLink')}</option>
                      <option value="visit">{t('editor.actionVisit')}</option>
                      <option value="go_home">{t('editor.actionGoHome')}</option>
                      <option value="go_back">{t('editor.actionGoBack')}</option>
                    </select>
                  </label>
                </div>

                {(actionKind === 'link' || actionKind === 'visit') && (
                  <label class="block">
                    <span class="mb-1 block text-xs font-bold">{t('editor.targetPage')}</span>
                    <select
                      value={targetPageId}
                      onChange={(e) => setTargetPageId((e.target as HTMLSelectElement).value)}
                      class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      {Object.values(ps.pages)
                        .filter((pg) => !pg.deletedAt)
                        .map((pg) => (
                          <option key={pg.id} value={pg.id}>
                            {pg.title}
                          </option>
                        ))}
                    </select>
                  </label>
                )}

                <label class="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={(e) => setVisible((e.target as HTMLInputElement).checked)}
                  />
                  <span>{t('editor.cellVisible')}</span>
                </label>

                {/* Symbol picker */}
                <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-bold">{t('editor.symbolSearchLabel')}</span>
                    <div class="flex items-center gap-2">
                      <label class="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-bold">
                        {t('editor.uploadPhoto')}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadPhoto(e)}
                          class="hidden"
                        />
                      </label>
                      {symbol && (
                        <button
                          type="button"
                          onClick={() => setSymbol(undefined)}
                          class="rounded-lg border border-red-300 px-2.5 py-1 text-xs font-bold text-red-700"
                        >
                          {t('editor.removeSymbol')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div class="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={symQuery}
                      onInput={(e) => setSymQuery((e.target as HTMLInputElement).value)}
                      placeholder={t('editor.symbolSearchPlaceholder')}
                      class="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    />
                    {settings.arasaacEnabled && (
                      <button
                        type="button"
                        onClick={() => void handleArasaacSearch()}
                        class="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        ARASAAC
                      </button>
                    )}
                  </div>

                  <div class="mt-2 grid max-h-40 grid-cols-5 gap-1.5 overflow-y-auto sm:grid-cols-8">
                    {localSymbols.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSymbol({ provider: 'local', id: item.id, alt: item.label })}
                        class={`flex flex-col items-center rounded-lg border p-1 text-[10px] ${
                          symbol?.provider === 'local' && symbol.id === item.id
                            ? 'border-teal-600 bg-teal-50'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        <SymbolView symbol={{ provider: 'local', id: item.id }} className="h-8 w-8" />
                        <span class="w-full truncate text-center">{item.label}</span>
                      </button>
                    ))}
                  </div>

                  <div class="mt-2 border-t border-[var(--border-subtle)] pt-2">
                    <label class="inline-flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={settings.arasaacEnabled}
                        onChange={(e) =>
                          void updateSettings({
                            arasaacEnabled: (e.target as HTMLInputElement).checked,
                          })
                        }
                      />
                      <span>{t('editor.symbolProviderArasaac')}</span>
                    </label>
                    {settings.arasaacEnabled && (
                      <p class="mt-1 text-[11px] text-[var(--ink-muted)]">{t('editor.arasaacNotice')}</p>
                    )}
                    {arasaacLoading && <p class="mt-1 text-xs">{t('app.loadingModule')}</p>}
                    {arasaacResults.length > 0 && (
                      <div class="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-6">
                        {arasaacResults.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() =>
                              setSymbol({ provider: 'arasaac', id: a.id, url: a.url, alt: a.label })
                            }
                            class="flex flex-col items-center rounded-lg border border-[var(--border-subtle)] bg-white p-1"
                          >
                            <img src={a.url} alt={a.label} class="h-10 w-10 object-contain" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      swapSourceSignal.value = { col: selectedCell.col, row: selectedCell.row };
                      onClose();
                    }}
                    class="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-bold"
                  >
                    {t('editor.swapCellMode')}
                  </button>
                  <button
                    type="submit"
                    class="rounded-xl bg-[var(--accent-speak)] px-5 py-2 text-sm font-bold text-slate-950"
                  >
                    {t('editor.saveCell')}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {tab === 'grid' && (
          <div class="space-y-4">
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.presetLabel')}</span>
                <select
                  value={profile.activePageSetId}
                  onChange={(e) => void switchPageSet((e.target as HTMLSelectElement).value)}
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  {Object.values(profile.pageSets).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>

              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.gridSizeLabel')}</span>
                <select
                  value={ps.activeGridDimension}
                  onChange={(e) => {
                    const dim = (e.target as HTMLSelectElement).value;
                    void updateActivePageSet((cur) => ({ ...cur, activeGridDimension: dim }));
                  }}
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  {ps.preferredGridDimensions.map((dim) => (
                    <option key={dim} value={dim}>
                      {dim}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.switchProfileLabel')}</span>
                <select
                  value={profile.id}
                  onChange={(e) => void switchProfile((e.target as HTMLSelectElement).value)}
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  {profilesSignal.value.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <div class="flex items-end gap-2">
                <input
                  type="text"
                  value={newProfileName}
                  onInput={(e) => setNewProfileName((e.target as HTMLInputElement).value)}
                  placeholder={t('editor.profileNameLabel')}
                  class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newProfileName.trim()) return;
                    void createNewProfile(newProfileName);
                    setNewProfileName('');
                  }}
                  class="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                >
                  {t('editor.newProfileAction')}
                </button>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.toolbarPositionLabel')}</span>
                <select
                  value={settings.toolbarLocation}
                  onChange={(e) =>
                    void updateSettings({
                      toolbarLocation: (e.target as HTMLSelectElement).value as ToolbarLocation,
                    })
                  }
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <option value="left">{t('editor.toolbarLeft')}</option>
                  <option value="right">{t('editor.toolbarRight')}</option>
                  <option value="bottom">{t('editor.toolbarBottom')}</option>
                </select>
              </label>

              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.languageUiLabel')}</span>
                <select
                  value={currentLocale.value}
                  onChange={(e) =>
                    void updateSettings({ uiLocale: (e.target as HTMLSelectElement).value })
                  }
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  {availableLocales.value.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div class="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <label class="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.highContrast}
                  onChange={(e) =>
                    void updateSettings({ highContrast: (e.target as HTMLInputElement).checked })
                  }
                />
                <span>{t('editor.highContrastLabel')}</span>
              </label>
              <label class="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.showMessageBar}
                  onChange={(e) =>
                    void updateSettings({ showMessageBar: (e.target as HTMLInputElement).checked })
                  }
                />
                <span>{t('editor.showMessageBarLabel')}</span>
              </label>
              <label class="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.showSymbolsInMessageBar}
                  onChange={(e) =>
                    void updateSettings({
                      showSymbolsInMessageBar: (e.target as HTMLInputElement).checked,
                    })
                  }
                />
                <span>{t('editor.showSymbolsInBarLabel')}</span>
              </label>
            </div>

            <div class="flex flex-wrap items-end gap-2">
              <label class="flex-1">
                <span class="mb-1 block text-xs font-bold">{t('editor.pinSetupLabel')}</span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinDraft}
                  onInput={(e) => setPinDraft((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
              <button
                type="button"
                onClick={() => void updateSettings({ editorPin: pinDraft.length === 4 ? pinDraft : null })}
                class="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                {t('app.save')}
              </button>
            </div>

            <div class="flex items-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <label class="flex-1">
                <span class="mb-1 block text-xs font-bold">{t('editor.createPageTitle')}</span>
                <input
                  type="text"
                  value={newPageTitle}
                  onInput={(e) => setNewPageTitle((e.target as HTMLInputElement).value)}
                  placeholder={t('editor.createPagePlaceholder')}
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
              <button
                type="button"
                onClick={() => void handleCreatePage()}
                class="rounded-xl bg-[var(--accent-speak)] px-4 py-2 text-xs font-bold text-slate-950"
              >
                {t('editor.createPageAction')}
              </button>
            </div>
          </div>
        )}

        {tab === 'voice' && (
          <div class="space-y-4">
            <label class="block">
              <span class="mb-1 block text-xs font-bold">{t('editor.voiceEngineLabel')}</span>
              <select
                value={settings.voiceEngine}
                onChange={(e) =>
                  void updateSettings({
                    voiceEngine: (e.target as HTMLSelectElement).value as VoiceEngineType,
                  })
                }
                class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="kokoro">{t('editor.voiceEngineNeuralKokoro')}</option>
                <option value="piper">{t('editor.voiceEngineNeuralPiper')}</option>
                <option value="browser">{t('editor.voiceEngineBrowser')}</option>
              </select>
            </label>

            {settings.voiceEngine !== 'browser' && (
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/40 bg-teal-500/10 p-3">
                <span class="text-xs font-semibold">
                  {neuralState.status === 'ready' && neuralState.engine === settings.voiceEngine
                    ? t('editor.voiceDownloadReady')
                    : neuralState.status === 'loading'
                      ? t('editor.voiceDownloadProgress', { percent: neuralState.progress })
                      : t('editor.voiceFallbackInfo')}
                </span>
                <button
                  type="button"
                  onClick={() => void speechEngine.prepareNeuralEngine(settings.voiceEngine as 'kokoro' | 'piper')}
                  class="rounded-xl bg-[var(--accent-speak)] px-3 py-1.5 text-xs font-bold text-slate-950"
                >
                  {t('editor.voiceDownloadButton')}
                </button>
              </div>
            )}

            <label class="block">
              <span class="mb-1 block text-xs font-bold">{t('editor.voiceSelectLabel')}</span>
              <select
                value={settings.voiceId}
                onChange={(e) => void updateSettings({ voiceId: (e.target as HTMLSelectElement).value })}
                class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">Automática (mejor voz natural en español)</option>
                {allVoices
                  .filter((v) => settings.voiceEngine === 'browser' ? v.engine === 'browser' : v.engine === settings.voiceEngine || v.engine === 'browser')
                  .map((v) => (
                    <option key={`${v.engine}-${v.id}`} value={v.id}>
                      {v.name}
                    </option>
                  ))}
              </select>
            </label>

            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1 flex justify-between text-xs font-bold">
                  <span>{t('editor.voiceRateLabel')}</span>
                  <span>{settings.speechRate.toFixed(2)}x</span>
                </span>
                <input
                  type="range"
                  min="0.6"
                  max="1.5"
                  step="0.05"
                  value={settings.speechRate}
                  onInput={(e) =>
                    void updateSettings({
                      speechRate: Number.parseFloat((e.target as HTMLInputElement).value),
                    })
                  }
                  class="w-full"
                />
              </label>

              <label class="block">
                <span class="mb-1 flex justify-between text-xs font-bold">
                  <span>{t('editor.voicePitchLabel')}</span>
                  <span>{settings.speechPitch.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min="0.7"
                  max="1.4"
                  step="0.05"
                  value={settings.speechPitch}
                  onInput={(e) =>
                    void updateSettings({
                      speechPitch: Number.parseFloat((e.target as HTMLInputElement).value),
                    })
                  }
                  class="w-full"
                />
              </label>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => speakText(t('editor.voiceTestSample'), true)}
                class="rounded-xl bg-[var(--accent-speak)] px-4 py-2 text-xs font-bold text-slate-950"
              >
                {t('editor.voiceTestButton')}
              </button>
              {lastSpeechStatus.value && (
                <span class="text-xs font-medium text-[var(--ink-muted)]">
                  {t('editor.voiceStatusLabel')}: {lastSpeechStatus.value}
                </span>
              )}
            </div>

            {/* Pronunciation Exceptions */}
            <div class="border-t border-[var(--border-subtle)] pt-3">
              <h3 class="mb-2 text-xs font-bold">{t('editor.pronunciationTitle')}</h3>
              <div class="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={excFrom}
                  onInput={(e) => setExcFrom((e.target as HTMLInputElement).value)}
                  placeholder={t('editor.pronunciationFrom')}
                  class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={excTo}
                  onInput={(e) => setExcTo((e.target as HTMLInputElement).value)}
                  placeholder={t('editor.pronunciationTo')}
                  class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!excFrom.trim() || !excTo.trim()) return;
                    void updateSettings({
                      pronunciationExceptions: [
                        ...settings.pronunciationExceptions,
                        { id: `ex-${Date.now()}`, from: excFrom.trim(), to: excTo.trim(), locale: 'es' },
                      ],
                    });
                    setExcFrom('');
                    setExcTo('');
                  }}
                  class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                >
                  {t('editor.pronunciationAdd')}
                </button>
              </div>
              {settings.pronunciationExceptions.length > 0 && (
                <ul class="mt-2 space-y-1">
                  {settings.pronunciationExceptions.map((rule) => (
                    <li
                      key={rule.id}
                      class="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                    >
                      <span>
                        <strong>{rule.from}</strong> → {rule.to}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void updateSettings({
                            pronunciationExceptions: settings.pronunciationExceptions.filter(
                              (r) => r.id !== rule.id,
                            ),
                          })
                        }
                        class="text-red-600 font-bold"
                      >
                        {t('app.delete')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {tab === 'access' && (
          <div class="space-y-4">
            <label class="block">
              <span class="mb-1 block text-xs font-bold">{t('editor.accessMethodLabel')}</span>
              <select
                value={settings.accessMethod}
                onChange={(e) =>
                  void updateSettings({
                    accessMethod: (e.target as HTMLSelectElement).value as AccessMethodType,
                  })
                }
                class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="touch_enter">{t('editor.accessTouchEnter')}</option>
                <option value="touch_exit">{t('editor.accessTouchExit')}</option>
                <option value="auditory_touch">{t('editor.accessAuditoryTouch')}</option>
                <option value="mouse_dwell">{t('editor.accessMouseDwell')}</option>
                <option value="scanning">{t('editor.accessScanning')}</option>
              </select>
            </label>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.holdDebounceLabel')}</span>
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="20"
                  value={settings.holdDebounceMs}
                  onInput={(e) =>
                    void updateSettings({
                      holdDebounceMs: Number.parseInt((e.target as HTMLInputElement).value, 10) || 0,
                    })
                  }
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>

              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.dwellTimeLabel')}</span>
                <input
                  type="number"
                  min="250"
                  max="3000"
                  step="50"
                  value={settings.dwellTimeMs}
                  onInput={(e) =>
                    void updateSettings({
                      dwellTimeMs: Number.parseInt((e.target as HTMLInputElement).value, 10) || 900,
                    })
                  }
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.scanPatternLabel')}</span>
                <select
                  value={settings.scanPattern}
                  onChange={(e) =>
                    void updateSettings({
                      scanPattern: (e.target as HTMLSelectElement).value as ScanPattern,
                    })
                  }
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <option value="row_col">{t('editor.scanRowCol')}</option>
                  <option value="linear">{t('editor.scanLinear')}</option>
                  <option value="scan_groups">{t('editor.scanGroups')}</option>
                </select>
              </label>

              <label class="block">
                <span class="mb-1 block text-xs font-bold">{t('editor.scanIntervalLabel')}</span>
                <input
                  type="number"
                  min="400"
                  max="4000"
                  step="100"
                  value={settings.scanIntervalMs}
                  onInput={(e) =>
                    void updateSettings({
                      scanIntervalMs:
                        Number.parseInt((e.target as HTMLInputElement).value, 10) || 1300,
                    })
                  }
                  class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
            </div>

            <label class="inline-flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={settings.scanAuditoryCue}
                onChange={(e) =>
                  void updateSettings({ scanAuditoryCue: (e.target as HTMLInputElement).checked })
                }
              />
              <span>{t('editor.scanAuditoryCueLabel')}</span>
            </label>
          </div>
        )}

        {tab === 'portability' && (
          <div class="space-y-3">
            <div class="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportObz}
                class="rounded-xl bg-[var(--accent-speak)] px-4 py-3 text-sm font-bold text-slate-950"
              >
                {t('editor.exportObz')}
              </button>

              <label class="flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-sm font-bold">
                {t('editor.importObz')}
                <input
                  type="file"
                  accept=".obz,.obf,.zip,.json"
                  onChange={(e) => void handleImportObz(e)}
                  class="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleExportJsonBackup}
                class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-sm font-bold"
              >
                {t('editor.exportBackup')}
              </button>

              <label class="flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-sm font-bold">
                {t('editor.importBackup')}
                <input
                  type="file"
                  accept=".json,.pictagora.json"
                  onChange={(e) => void handleImportJsonBackup(e)}
                  class="hidden"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={async () => {
                const ok = await restoreLatestBackup();
                if (ok) showToast(t('editor.importSuccess'));
              }}
              class="w-full rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2.5 text-xs font-bold"
            >
              {t('editor.restoreBackupBtn')}
            </button>
          </div>
        )}

        {tab === 'about' && (
          <div class="space-y-3">
            <h3 class="text-base font-bold">{t('editor.aboutTitle')}</h3>
            <p class="text-sm text-[var(--ink-muted)]">{t('editor.aboutText')}</p>
            <ul class="list-disc space-y-1.5 pl-5 text-xs text-[var(--ink-primary)]">
              {tList('editor.licensesList').map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
