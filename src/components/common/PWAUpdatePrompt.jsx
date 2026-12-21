import { useRegisterSW } from 'virtual:pwa-register/react';
import { useLocation } from 'react-router-dom';
import { RefreshCw, X } from 'lucide-react';

/**
 * Safe prompt-based Service Worker update handler.
 * NEVER forces a reload while a student is actively taking an exam (/exam/*).
 */
export function PWAUpdatePrompt() {
  const location = useLocation();
  const isInExam = location.pathname.startsWith('/exam/');

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(err) {
      console.warn('SW registration skipped:', err);
    },
  });

  if (!needRefresh || isInExam) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        insetBlockEnd: 'calc(5rem + env(safe-area-inset-bottom, 0px))',
        insetInlineStart: '1rem',
        insetInlineEnd: '1rem',
        maxInlineSize: 420,
        zIndex: 65,
        background: 'var(--bg-surface)',
        border: '1px solid var(--accent)',
        borderRadius: 'var(--radius-md)',
        padding: '0.8rem 1rem',
        boxShadow: 'var(--shadow-soft)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.6rem',
      }}
    >
      <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', flex: '1 1 180px' }}>
        <strong>Update available.</strong> Safe to refresh when you finish studying.
      </div>
      <div className="row-wrap" style={{ gap: '0.35rem' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => updateServiceWorker(true)}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Dismiss update notice"
          onClick={() => setNeedRefresh(false)}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
