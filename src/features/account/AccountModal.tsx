import { useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import type { SyncEnvelope } from '../../core/model/types';
import { HttpSyncProvider, mergeEnvelopesKeepBoth } from '../../core/sync/syncClient';
import { SyncConflictError } from '../../core/sync/types';
import { createStarterProfile } from '../../data/presets/es';
import {
  applyEnvelopeWithBackup,
  authSessionSignal,
  buildSyncEnvelope,
  saveAuthSession,
  showToast,
} from '../../state/appStore';

const syncProvider = new HttpSyncProvider();

export default function AccountModal({ onClose }: { onClose: () => void }) {
  const session = authSessionSignal.value;
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictEnvelope, setConflictEnvelope] = useState<SyncEnvelope | null>(null);

  const handleRegister = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const auth = await syncProvider.register(email.trim(), password);
      const envelope = buildSyncEnvelope();
      const pushed = await syncProvider.pushSnapshot(auth.token, envelope, { force: true });
      await saveAuthSession({
        token: auth.token,
        email: auth.user.email,
        lastSyncAt: pushed.updatedAt,
        lastSyncHash: pushed.syncHash,
      });
      showToast(t('account.registerSuccess'));
      onClose();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setErrorMsg(
        code.includes('Failed to fetch') || code.includes('NetworkError')
          ? t('account.serverUnavailable')
          : t('account.authError'),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const auth = await syncProvider.login(email.trim(), password);
      const meta = await syncProvider.getMeta(auth.token);
      if (meta.hasSnapshot) {
        const remote = await syncProvider.pullSnapshot(auth.token);
        const local = buildSyncEnvelope();
        await saveAuthSession({
          token: auth.token,
          email: auth.user.email,
          lastSyncAt: remote.updatedAt,
          lastSyncHash: remote.syncHash,
        });

        // If local device already has edits different from remote, ask user clearly
        if (local.syncHash !== remote.syncHash && local.profiles.some((p) => p.updatedAt > 0)) {
          await applyEnvelopeWithBackup(remote.envelope, 'cloud_restore');
          showToast(t('account.cloudRestored'));
          onClose();
          return;
        }
        await applyEnvelopeWithBackup(remote.envelope, 'cloud_restore');
        showToast(t('account.cloudRestored'));
        onClose();
      } else {
        const local = buildSyncEnvelope();
        const pushed = await syncProvider.pushSnapshot(auth.token, local, { force: true });
        await saveAuthSession({
          token: auth.token,
          email: auth.user.email,
          lastSyncAt: pushed.updatedAt,
          lastSyncHash: pushed.syncHash,
        });
        showToast(t('account.syncSuccess'));
        onClose();
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setErrorMsg(
        code.includes('Failed to fetch') || code.includes('NetworkError')
          ? t('account.serverUnavailable')
          : t('account.authError'),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    if (!session) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const envelope = buildSyncEnvelope();
      const res = await syncProvider.pushSnapshot(session.token, envelope, {
        expectedSyncHash: session.lastSyncHash,
      });
      await saveAuthSession({
        ...session,
        lastSyncAt: res.updatedAt,
        lastSyncHash: res.syncHash,
      });
      showToast(t('account.syncSuccess'));
    } catch (err) {
      if (err instanceof SyncConflictError) {
        const remote = await syncProvider.pullSnapshot(session.token);
        setConflictEnvelope(remote.envelope);
      } else {
        setErrorMsg(t('account.serverUnavailable'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePullCloud = async () => {
    if (!session) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const remote = await syncProvider.pullSnapshot(session.token);
      await applyEnvelopeWithBackup(remote.envelope, 'cloud_restore');
      await saveAuthSession({
        ...session,
        lastSyncAt: remote.updatedAt,
        lastSyncHash: remote.syncHash,
      });
      showToast(t('account.cloudRestored'));
      onClose();
    } catch {
      setErrorMsg(t('account.serverUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  const resolveConflict = async (choice: 'cloud' | 'local' | 'both') => {
    if (!session || !conflictEnvelope) return;
    setBusy(true);
    try {
      if (choice === 'cloud') {
        await applyEnvelopeWithBackup(conflictEnvelope, 'cloud_restore');
        await saveAuthSession({
          ...session,
          lastSyncAt: Date.now(),
          lastSyncHash: conflictEnvelope.syncHash,
        });
        showToast(t('account.cloudRestored'));
      } else if (choice === 'local') {
        const local = buildSyncEnvelope();
        const res = await syncProvider.pushSnapshot(session.token, local, { force: true });
        await saveAuthSession({ ...session, lastSyncAt: res.updatedAt, lastSyncHash: res.syncHash });
        showToast(t('account.syncSuccess'));
      } else {
        const merged = mergeEnvelopesKeepBoth(buildSyncEnvelope(), conflictEnvelope);
        await applyEnvelopeWithBackup(merged, 'cloud_restore');
        const res = await syncProvider.pushSnapshot(session.token, merged, { force: true });
        await saveAuthSession({ ...session, lastSyncAt: res.updatedAt, lastSyncHash: res.syncHash });
        showToast(t('account.syncSuccess'));
      }
      setConflictEnvelope(null);
      onClose();
    } catch {
      setErrorMsg(t('account.serverUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async (clearForSharedDevice: boolean) => {
    if (session) {
      await syncProvider.logout(session.token).catch(() => {});
    }
    await saveAuthSession(null);
    if (clearForSharedDevice) {
      const fresh = createStarterProfile();
      await applyEnvelopeWithBackup(
        {
          version: 1,
          exportedAt: Date.now(),
          syncHash: fresh.syncHash,
          activeProfileId: fresh.id,
          profiles: [fresh],
          customAssets: {},
        },
        'json_import',
      );
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('account.title')}
      class="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-[var(--ink-primary)] shadow-2xl"
    >
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold">{t('account.title')}</h2>
          <p class="mt-1 text-xs text-[var(--ink-muted)]">{t('account.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('app.close')}
          class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
        >
          {t('app.close')}
        </button>
      </div>

      {conflictEnvelope ? (
        <div class="mt-4 space-y-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4">
          <h3 class="text-sm font-bold">{t('account.conflictTitle')}</h3>
          <p class="text-xs text-[var(--ink-muted)]">{t('account.conflictBody')}</p>
          <div class="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolveConflict('cloud')}
              class="rounded-xl bg-[var(--accent-speak)] px-3 py-2 text-xs font-bold text-slate-950"
            >
              {t('account.conflictUseCloud')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolveConflict('local')}
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold"
            >
              {t('account.conflictPushLocal')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolveConflict('both')}
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold"
            >
              {t('account.conflictKeepBoth')}
            </button>
          </div>
        </div>
      ) : session ? (
        <div class="mt-4 space-y-3">
          <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
            <p class="font-bold">{t('account.signedInAs', { email: session.email })}</p>
            <p class="mt-1 text-[var(--ink-muted)]">
              {session.lastSyncAt
                ? t('account.lastSync', { time: new Date(session.lastSyncAt).toLocaleString('es') })
                : t('account.neverSynced')}
            </p>
          </div>

          <div class="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncNow()}
              class="rounded-xl bg-[var(--accent-speak)] px-3 py-2.5 text-xs font-bold text-slate-950"
            >
              {t('account.syncNowButton')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePullCloud()}
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-bold"
            >
              {t('account.pullCloudButton')}
            </button>
          </div>

          <div class="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => void handleLogout(false)}
              class="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold"
            >
              {t('account.logoutKeepLocal')}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout(true)}
              class="w-full rounded-xl border border-amber-500/40 px-3 py-2 text-xs font-semibold text-amber-700"
            >
              {t('account.logoutSharedDevice')}
            </button>
          </div>
        </div>
      ) : (
        <div class="mt-4 space-y-3">
          <div class="rounded-xl bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-muted)]">
            {t('account.guestBadge')}
          </div>

          <div class="flex gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMode('register')}
              class={`flex-1 rounded-lg py-1.5 ${
                mode === 'register' ? 'bg-[var(--accent-speak)] text-slate-950' : ''
              }`}
            >
              {t('account.tabRegister')}
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              class={`flex-1 rounded-lg py-1.5 ${
                mode === 'login' ? 'bg-[var(--accent-speak)] text-slate-950' : ''
              }`}
            >
              {t('account.tabLogin')}
            </button>
          </div>

          <form onSubmit={mode === 'register' ? handleRegister : handleLogin} class="space-y-3">
            <label class="block">
              <span class="mb-1 block text-xs font-bold">{t('account.emailLabel')}</span>
              <input
                type="email"
                required
                value={email}
                onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold">{t('account.passwordLabel')}</span>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
                class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </label>

            {errorMsg && <p class="text-xs font-semibold text-red-600">{errorMsg}</p>}

            <button
              type="submit"
              disabled={busy}
              class="w-full rounded-xl bg-[var(--accent-speak)] px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"
            >
              {mode === 'register' ? t('account.registerButton') : t('account.loginButton')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
