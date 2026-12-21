import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  HardDrive,
  RefreshCw,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { db, getStorageEstimate, getStoreCounts } from '../../services/database/db.js';
import {
  exportBackupJson,
  parseAndImportFile,
  restoreBackupJson,
  syncFromRemoteUrl,
  triggerDownload,
} from '../../services/syncEngine/syncEngine.js';
import { useAppStore } from '../../store/useAppStore.js';
import { usePWAInstall } from '../../hooks/usePWAInstall.js';
import { InstallGuideDialog } from '../../components/common/InstallGuideDialog.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { formatBytes, formatShortDate } from '../../utils/format.js';

export function Settings() {
  const {
    themeMode,
    setThemeMode,
    prefs,
    updatePrefs,
    syncMetadata,
    reloadData,
    resetAllProgress,
    showToast,
  } = useAppStore();

  const [storage, setStorage] = useState({ usageBytes: 0, quotaBytes: 0 });
  const [counts, setCounts] = useState({});
  const [importReport, setImportReport] = useState(null);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmClearAttempts, setConfirmClearAttempts] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const { canPrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [osDark, setOsDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches,
  );

  const importFileRef = useRef(null);
  const restoreFileRef = useRef(null);

  const refreshStats = async () => {
    try {
      setStorage(await getStorageEstimate());
      if (typeof indexedDB !== 'undefined') {
        setCounts(await getStoreCounts());
      }
    } catch {
      // IndexedDB unavailable or blocked
    }
  };

  useEffect(() => {
    refreshStats();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const h = (e) => setOsDark(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [syncMetadata]);

  const handleImportQuestions = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setImportReport(null);
    try {
      const res = await parseAndImportFile(file);
      setImportReport({ source: file.name, ...res });
      await reloadData();
      await refreshStats();
      showToast(`Imported ${res.addedCount} new questions.`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 5000);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleRemoteSync = async (e) => {
    e.preventDefault();
    if (!remoteUrl.trim()) return;
    setBusy(true);
    setImportReport(null);
    try {
      const res = await syncFromRemoteUrl(remoteUrl.trim());
      setImportReport({ source: remoteUrl.trim(), ...res });
      await reloadData();
      await refreshStats();
      showToast(`Synced ${res.addedCount} new, ${res.updatedCount} updated.`);
    } catch (err) {
      showToast(`Optional sync error: ${err.message}`, 5000);
    } finally {
      setBusy(false);
    }
  };

  const handleBackup = async (includeQuestions) => {
    setBusy(true);
    try {
      const json = await exportBackupJson({ includeQuestions });
      const date = new Date().toISOString().slice(0, 10);
      triggerDownload(json, `neetbooster-backup-${includeQuestions ? 'full' : 'progress'}-${date}.json`);
      showToast('Backup JSON downloaded.');
    } catch (err) {
      showToast(`Backup failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const txt = await file.text();
      await restoreBackupJson(txt);
      await reloadData();
      await refreshStats();
      showToast('Backup restored successfully.');
    } catch (err) {
      showToast(`Restore failed: ${err.message}`, 5000);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleClearAttempts = async () => {
    await db.transaction('rw', db.testAttempts, db.answers, db.dailyActivity, async () => {
      await db.testAttempts.clear();
      await db.answers.clear();
      await db.dailyActivity.clear();
    });
    await reloadData();
    await refreshStats();
    setConfirmClearAttempts(false);
    showToast('Cleared test history & daily activity. Question bank and notes kept intact.');
  };

  const handleResetAll = async () => {
    await resetAllProgress({ resetProfile: true });
    await refreshStats();
    setConfirmResetAll(false);
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Preferences, Hybrid Sync &amp; Backups</span>
          <h1>Settings &amp; Data</h1>
          <p className="page-subtitle">
            All data lives locally inside your browser’s IndexedDB. Export JSON backups regularly — browser storage can be cleared by the OS.
          </p>
        </div>
      </header>

      {/* Profile */}
      <section className="section-block" style={{ paddingBlockEnd: '1.5rem', borderBlockEnd: '1px solid var(--hairline)' }}>
        <h2>Profile</h2>
        <div className="grid-auto" style={{ maxInlineSize: 560 }}>
          <div className="field">
            <label htmlFor="set-user-name">Display name</label>
            <input
              id="set-user-name"
              type="text"
              className="input"
              maxLength={40}
              placeholder="e.g. Student"
              value={prefs.userName ?? 'Student'}
              onChange={(e) => updatePrefs({ userName: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-target-label">Goal / Exam label</label>
            <input
              id="set-target-label"
              type="text"
              className="input"
              maxLength={30}
              placeholder="e.g. NEET 2027"
              value={prefs.targetLabel ?? 'NEET 2027'}
              onChange={(e) => updatePrefs({ targetLabel: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Appearance (3-state control per MWG) */}
      <section className="section-block" style={{ paddingBlockEnd: '1.5rem', borderBlockEnd: '1px solid var(--hairline)' }}>
        <h2>Appearance</h2>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="visually-hidden">Choose color theme</legend>
          <div className="filter-chips">
            {[
              { id: 'system', label: `System (currently ${osDark ? 'dark' : 'light'})` },
              { id: 'light', label: 'Light (warm paper)' },
              { id: 'dark', label: 'Dark (calm slate)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="chip-toggle"
                aria-pressed={themeMode === opt.id}
                onClick={() => setThemeMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      {/* Study defaults */}
      <section className="section-block" style={{ paddingBlockEnd: '1.5rem', borderBlockEnd: '1px solid var(--hairline)' }}>
        <h2>Study defaults</h2>
        <div className="grid-auto" style={{ maxInlineSize: 640 }}>
          <div className="field">
            <label htmlFor="set-daily">Daily question target</label>
            <input
              id="set-daily"
              type="number"
              min="5"
              max="300"
              className="input tnum"
              value={prefs.dailyTarget}
              onChange={(e) => updatePrefs({ dailyTarget: Math.max(5, Number(e.target.value) || 45) })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-pos">Default correct marks (+)</label>
            <input
              id="set-pos"
              type="number"
              min="1"
              max="10"
              className="input tnum"
              value={prefs.positiveMarks}
              onChange={(e) => updatePrefs({ positiveMarks: Math.max(1, Number(e.target.value) || 4) })}
            />
          </div>
          <div className="field">
            <label htmlFor="set-neg">Default negative marks (−)</label>
            <input
              id="set-neg"
              type="number"
              min="0"
              max="10"
              className="input tnum"
              value={prefs.negativeMarks}
              onChange={(e) => updatePrefs({ negativeMarks: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </div>
      </section>

      {/* Import & Optional Hybrid Sync */}
      <section className="section-block" style={{ paddingBlockEnd: '1.5rem', borderBlockEnd: '1px solid var(--hairline)' }}>
        <h2>Hybrid Question-Bank Updates</h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', maxWidth: '64ch' }}>
          Import verified JSON or CSV question packs locally, or optionally pull an updated dataset JSON URL when online. Existing attempts, bookmarks, and notebook notes are never overwritten.
        </p>

        <div className="row-wrap">
          <input ref={importFileRef} type="file" accept=".json,.csv" className="visually-hidden" aria-label="Choose JSON or CSV question file" onChange={handleImportQuestions} />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => importFileRef.current?.click()}>
            <Upload size={15} aria-hidden="true" />
            <span>Import JSON / CSV Pack</span>
          </button>
        </div>

        <form onSubmit={handleRemoteSync} className="row-wrap" style={{ alignItems: 'flex-end', maxInlineSize: 640 }}>
          <div className="field" style={{ flex: '1 1 280px' }}>
            <label htmlFor="set-sync-url">Optional remote dataset URL (JSON)</label>
            <input
              id="set-sync-url"
              type="url"
              className="input"
              placeholder="https://example.com/neet-updates.json"
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-outline" disabled={busy || !remoteUrl.trim()}>
            <Globe size={15} aria-hidden="true" />
            <span>Sync URL</span>
          </button>
        </form>

        {importReport && (
          <div className="tonal-band stack-2" style={{ fontSize: '0.88rem' }}>
            <strong>Import report — {importReport.source}</strong>
            <div className="row-wrap tnum">
              <span className="pill pill-ok">Added: {importReport.addedCount}</span>
              <span className="pill pill-accent">Updated: {importReport.updatedCount}</span>
              <span className="pill">Duplicates skipped: {importReport.duplicatesSkipped}</span>
              <span className={`pill ${importReport.errorCount > 0 ? 'pill-bad' : ''}`}>Errors: {importReport.errorCount}</span>
            </div>
            {importReport.errors?.length > 0 && (
              <ul style={{ margin: 0, paddingInlineStart: '1.25rem', color: 'var(--bad)', fontSize: '0.82rem' }}>
                {importReport.errors.slice(0, 5).map((err, i) => (
                  <li key={i}>Row {err.row}: {err.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Install as App (PWA) */}
      <section className="section-block" style={{ paddingBlockEnd: '1.5rem', borderBlockEnd: '1px solid var(--hairline)' }}>
        <h2>Install as App (Offline PWA)</h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', maxWidth: '64ch' }}>
          Install NEETBooster on Android, iPhone, iPad, or desktop so it opens full-screen and continues working offline with your local IndexedDB question bank.
        </p>
        {isInstalled ? (
          <div className="pill pill-ok" style={{ alignSelf: 'flex-start', padding: '0.45rem 0.8rem' }}>
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>Installed and running in standalone app mode</span>
          </div>
        ) : (
          <div className="row-wrap">
            {canPrompt && (
              <button type="button" className="btn btn-primary" onClick={() => promptInstall()}>
                <Download size={15} aria-hidden="true" />
                <span>Install NEETBooster</span>
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={() => setShowInstallGuide(true)}>
              <Smartphone size={15} aria-hidden="true" />
              <span>{isIOS ? 'iPhone / iPad Safari Instructions' : 'How to Install'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Backups & Storage */}
      <section className="section-block" style={{ paddingBlockEnd: '1.5rem', borderBlockEnd: '1px solid var(--hairline)' }}>
        <div className="section-head">
          <h2>Backups &amp; local storage</h2>
          <span className="pill tnum">
            <HardDrive size={12} aria-hidden="true" />
            <span>{formatBytes(storage.usageBytes)} used</span>
          </span>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn btn-soft" disabled={busy} onClick={() => handleBackup(false)}>
            <Download size={15} aria-hidden="true" />
            <span>Export Progress Backup</span>
          </button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => handleBackup(true)}>
            <Download size={15} aria-hidden="true" />
            <span>Export Full Backup (incl. Questions)</span>
          </button>
          <input ref={restoreFileRef} type="file" accept=".json" className="visually-hidden" aria-label="Restore JSON backup file" onChange={handleRestore} />
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => restoreFileRef.current?.click()}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Restore Backup</span>
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmClearAttempts(true)}>
            <Trash2 size={15} aria-hidden="true" />
            <span>Clear Test History</span>
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmResetAll(true)}>
            <Trash2 size={15} aria-hidden="true" />
            <span>Reset Progress &amp; Name</span>
          </button>
        </div>

        <div className="stat-strip" style={{ borderBlockEnd: 0, paddingBlockEnd: 0 }}>
          <div className="stat-item"><span className="stat-label">Questions</span><span className="stat-value tnum" style={{ fontSize: '1.25rem' }}>{(counts.questions ?? 0).toLocaleString()}</span></div>
          <div className="stat-item"><span className="stat-label">Attempts</span><span className="stat-value tnum" style={{ fontSize: '1.25rem' }}>{counts.testAttempts ?? 0}</span></div>
          <div className="stat-item"><span className="stat-label">Bookmarks</span><span className="stat-value tnum" style={{ fontSize: '1.25rem' }}>{counts.bookmarks ?? 0}</span></div>
          <div className="stat-item"><span className="stat-label">Notes</span><span className="stat-value tnum" style={{ fontSize: '1.25rem' }}>{counts.notebooks ?? 0}</span></div>
          <div className="stat-item"><span className="stat-label">Revision queue</span><span className="stat-value tnum" style={{ fontSize: '1.25rem' }}>{counts.revisionSchedule ?? 0}</span></div>
        </div>
      </section>

      {/* Dataset provenance & sync log */}
      <section className="section-block">
        <h2>Dataset provenance &amp; version history</h2>
        <ul className="hairline-list">
          {syncMetadata.map((m) => (
            <li key={m.id} className="stack-2">
              <div className="row-between">
                <div className="row-wrap">
                  <span style={{ fontWeight: 500 }}>{m.source}</span>
                  <span className="pill tnum">v{m.version}</span>
                </div>
                <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                  {formatShortDate(m.importedAt)} · {(m.questionCount ?? 0).toLocaleString()} records
                </span>
              </div>
              {m.sources?.length > 0 && (
                <ul style={{ margin: 0, paddingInlineStart: '1.2rem', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                  {m.sources.map((s) => <li key={s}>{s}</li>)}
                </ul>
              )}
              {m.notes && <p style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>{m.notes}</p>}
            </li>
          ))}
        </ul>
      </section>

      <InstallGuideDialog
        open={showInstallGuide}
        isIOS={isIOS}
        isInstalled={isInstalled}
        onClose={() => setShowInstallGuide(false)}
      />

      <ConfirmDialog
        open={confirmClearAttempts}
        title="Clear all test history?"
        description="This permanently deletes submitted tests, responses, and daily activity. Your question bank, bookmarks, and notebook entries remain untouched."
        confirmLabel="Clear History"
        cancelLabel="Keep History"
        destructive
        onConfirm={handleClearAttempts}
        onCancel={() => setConfirmClearAttempts(false)}
      />

      <ConfirmDialog
        open={confirmResetAll}
        title="Reset all progress and start fresh?"
        description="This clears all test attempts, answers, bookmarks, notebook notes, revision schedule, syllabus checkmarks, saved presets, and your saved name. The local question bank stays intact."
        confirmLabel="Reset Everything"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleResetAll}
        onCancel={() => setConfirmResetAll(false)}
      />
    </div>
  );
}
