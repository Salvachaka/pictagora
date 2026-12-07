import { useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import {
  backspaceToken,
  clearMessage,
  redoMessage,
  undoMessage,
} from '../../core/language/messageWindow';
import { localPredictor } from '../../core/language/predictor';
import { isSpeaking } from '../../core/speech/speechEngine';
import {
  activeProfile,
  appendKeyboardText,
  applyInflectionTag,
  copyMessageToQuickFires,
  keyboardOpenSignal,
  messageSignal,
  speakCurrentMessage,
  stopAllAudioAndScan,
} from '../../state/appStore';
import { SymbolView } from './SymbolView';

const INFLECTOR_SHORTCUTS = [
  { tag: 'VERB:VIP1S', labelKey: 'communicator.inflectFirst' as const },
  { tag: 'VERB:VIP3S', labelKey: 'communicator.inflectThird' as const },
  { tag: 'VERB:VIS1S', labelKey: 'communicator.inflectPast' as const },
  { tag: 'VERB:VIF1S', labelKey: 'communicator.inflectFuture' as const },
  { tag: 'VERB:VG', labelKey: 'communicator.inflectGerund' as const },
  { tag: 'SPECIAL:PLU', labelKey: 'communicator.inflectPlural' as const },
  { tag: 'SPECIAL:FEM', labelKey: 'communicator.inflectFem' as const },
  { tag: 'RESET:ResetInflector', labelKey: 'communicator.inflectReset' as const },
];

export function MessageBar() {
  const [draft, setDraft] = useState('');
  const settings = activeProfile.value.settings;
  const msg = messageSignal.value;
  const speaking = isSpeaking.value;
  const showKeyboard = keyboardOpenSignal.value;

  if (!settings.showMessageBar) return null;

  const prevWords = msg.tokens.map((tok) => tok.text);
  const predictions = showKeyboard ? localPredictor.predict(prevWords, draft, 6) : [];

  const handleSubmitDraft = (e: Event) => {
    e.preventDefault();
    if (!draft.trim()) return;
    appendKeyboardText(draft);
    setDraft('');
  };

  return (
    <header class="no-print shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 sm:px-3 sm:py-2">
      <div class="flex items-stretch gap-1.5 sm:gap-2">
        {/* Spoken message strip (click to speak full sentence) */}
        <button
          type="button"
          onClick={() => speakCurrentMessage()}
          aria-label={t('communicator.speakMessage')}
          class="flex min-h-[3.2rem] flex-1 items-center gap-1.5 overflow-x-auto rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-left focus-visible:outline-3 focus-visible:outline-[var(--scan-ring)]"
        >
          {msg.tokens.length === 0 ? (
            <span class="truncate text-sm text-[var(--ink-muted)] sm:text-base">
              {t('communicator.messagePlaceholder')}
            </span>
          ) : (
            msg.tokens.map((tok) => (
              <span
                key={tok.id}
                class="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-sm font-bold text-[var(--ink-primary)] sm:text-base"
              >
                {settings.showSymbolsInMessageBar && tok.symbol && (
                  <SymbolView symbol={tok.symbol} className="h-5 w-5 sm:h-6 sm:w-6" />
                )}
                <span>{tok.text}</span>
              </span>
            ))
          )}
        </button>

        {/* Primary Speak / Stop button */}
        {speaking ? (
          <button
            type="button"
            onClick={() => stopAllAudioAndScan()}
            aria-label={t('communicator.stopSpeech')}
            class="flex shrink-0 items-center justify-center rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700 sm:px-4"
          >
            {t('communicator.stopSpeech')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => speakCurrentMessage()}
            aria-label={t('communicator.speakMessage')}
            class="flex shrink-0 items-center justify-center rounded-xl bg-[var(--accent-speak)] px-3 py-2 text-sm font-bold text-slate-950 sm:px-4"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5 sm:mr-1.5" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true">
              <path d="M11 5L6 9H2v6h4l5 4V5Z" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" stroke-linecap="round" />
            </svg>
            <span class="hidden sm:inline">{t('communicator.speakMessage')}</span>
          </button>
        )}

        {/* Backspace */}
        <button
          type="button"
          onClick={() => {
            messageSignal.value = backspaceToken(messageSignal.value);
          }}
          aria-label={t('communicator.backspace')}
          title={t('communicator.backspace')}
          class="flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)]"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z" />
            <path d="M18 9l-6 6M12 9l6 6" stroke-linecap="round" />
          </svg>
        </button>

        {/* Clear */}
        <button
          type="button"
          onClick={() => {
            messageSignal.value = clearMessage(messageSignal.value);
          }}
          aria-label={t('communicator.clearMessage')}
          title={t('communicator.clearMessage')}
          class="flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)]"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M3 6h18M8 6V4h8v2m1 0v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6" stroke-linecap="round" />
          </svg>
        </button>

        {/* Undo / Redo / Save Phrase (desktop/tablet quick actions) */}
        <div class="hidden items-stretch gap-1 md:flex">
          <button
            type="button"
            disabled={msg.undoStack.length === 0}
            onClick={() => {
              messageSignal.value = undoMessage(messageSignal.value);
            }}
            aria-label={t('communicator.undo')}
            title={t('communicator.undo')}
            class="rounded-xl border border-[var(--border-subtle)] px-2.5 text-sm font-semibold disabled:opacity-40"
          >
            ↶
          </button>
          <button
            type="button"
            disabled={msg.redoStack.length === 0}
            onClick={() => {
              messageSignal.value = redoMessage(messageSignal.value);
            }}
            aria-label={t('communicator.redo')}
            title={t('communicator.redo')}
            class="rounded-xl border border-[var(--border-subtle)] px-2.5 text-sm font-semibold disabled:opacity-40"
          >
            ↷
          </button>
          <button
            type="button"
            disabled={msg.tokens.length === 0}
            onClick={() => void copyMessageToQuickFires()}
            aria-label={t('communicator.copyToButton')}
            title={t('communicator.copyToButton')}
            class="rounded-xl border border-[var(--border-subtle)] px-2.5 text-xs font-semibold disabled:opacity-40"
          >
            +★
          </button>
        </div>
      </div>

      {/* Inline Spanish Inflector strip when there is at least one word in the bar */}
      {msg.tokens.length > 0 && (
        <div
          class="mt-1.5 flex items-center gap-1 overflow-x-auto pb-0.5"
          aria-label={t('communicator.inflectorBar')}
        >
          {INFLECTOR_SHORTCUTS.map((item) => (
            <button
              key={item.tag}
              type="button"
              onClick={() => applyInflectionTag(item.tag)}
              class="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-teal-600"
            >
              {t(item.labelKey)}
            </button>
          ))}
        </div>
      )}

      {/* Optional inline keyboard + predictive SmartSym bar */}
      {showKeyboard && (
        <div class="mt-1.5 flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-1.5">
          <form onSubmit={handleSubmitDraft} class="flex gap-1.5">
            <input
              type="text"
              value={draft}
              onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
              aria-label={t('communicator.keyboardInputLabel')}
              placeholder={t('communicator.keyboardInputLabel')}
              class="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--ink-primary)]"
            />
            <button
              type="submit"
              class="shrink-0 rounded-lg bg-[var(--accent-speak)] px-3 py-1.5 text-sm font-bold text-slate-950"
            >
              {t('communicator.keyboardSend')}
            </button>
          </form>
          {predictions.length > 0 && (
            <div
              class="flex items-center gap-1 overflow-x-auto"
              aria-label={t('communicator.predictionsLabel')}
            >
              {predictions.map((pred) => (
                <button
                  key={pred.word}
                  type="button"
                  onClick={() => {
                    appendKeyboardText(pred.word);
                    setDraft('');
                  }}
                  class="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-bold text-[var(--ink-primary)] hover:border-teal-600"
                >
                  {pred.symbolId && (
                    <SymbolView
                      symbol={{ provider: 'local', id: pred.symbolId }}
                      className="h-4 w-4"
                    />
                  )}
                  <span>{pred.word}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
