import { useEffect, useRef } from 'react';
import { CheckCircle2, Share, Smartphone } from 'lucide-react';

/**
 * Accessible native <dialog> explaining how to install NEETBooster honestly
 * on iOS/iPadOS Safari and browsers that do not expose beforeinstallprompt.
 */
export function InstallGuideDialog({ open, isIOS, isInstalled, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="install-guide-title"
      closedby="any"
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        onClose?.();
      }}
    >
      <div className="dialog-inner">
        <h1 id="install-guide-title" style={{ fontSize: '1.18rem' }}>
          Install NEETBooster
        </h1>

        {isInstalled ? (
          <div className="tonal-band row-wrap" style={{ gap: '0.6rem', color: 'var(--ok)' }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>NEETBooster is already running as an installed app on this device.</span>
          </div>
        ) : isIOS ? (
          <div className="stack-3" style={{ fontSize: '0.92rem', color: 'var(--ink-secondary)' }}>
            <p>
              Safari on iPhone and iPad does not show an automatic install button. Follow these steps to add NEETBooster to your Home Screen:
            </p>
            <ol style={{ margin: 0, paddingInlineStart: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.55rem', color: 'var(--ink-primary)' }}>
              <li>Open <strong>NEETBooster</strong> in <strong>Safari</strong>.</li>
              <li>
                Tap the <strong>Share</strong> button <Share size={14} style={{ verticalAlign: '-2px' }} aria-hidden="true" /> in the Safari toolbar.
              </li>
              <li>Scroll down and select <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> in the top corner to confirm installation.</li>
            </ol>
          </div>
        ) : (
          <div className="stack-3" style={{ fontSize: '0.92rem', color: 'var(--ink-secondary)' }}>
            <div className="row-wrap" style={{ color: 'var(--ink-primary)' }}>
              <Smartphone size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <strong>Manual install instructions</strong>
            </div>
            <p>
              Your browser has not offered a one-click install prompt right now (this can happen in private browsing, Firefox, or when the app is already installed).
            </p>
            <ul style={{ margin: 0, paddingInlineStart: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', color: 'var(--ink-primary)' }}>
              <li><strong>Android Chrome / Edge:</strong> Open the browser menu (⋮) → <em>Install app</em> or <em>Add to Home screen</em>.</li>
              <li><strong>Windows / Mac Chrome or Edge:</strong> Click the install icon in the address bar or open browser menu → <em>Install NEETBooster</em>.</li>
              <li><strong>iPhone / iPad Safari:</strong> Tap <em>Share</em> → <em>Add to Home Screen</em>.</li>
            </ul>
          </div>
        )}

        <form method="dialog" className="dialog-actions">
          <button type="submit" value="close" className="btn btn-primary" autoFocus>
            Got it
          </button>
        </form>
      </div>
    </dialog>
  );
}
