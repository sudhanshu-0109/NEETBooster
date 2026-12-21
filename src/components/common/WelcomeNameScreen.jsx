import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';

/**
 * Clean first-launch welcome screen shown once until the user saves their name.
 * Responsive across 320px through desktop, respects light & dark color schemes.
 */
export function WelcomeNameScreen() {
  const { completeOnboarding, analytics } = useAppStore();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('NEET 2027');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) {
      setError('Please enter your name to continue.');
      return;
    }
    completeOnboarding({
      userName: cleaned,
      targetLabel: target.trim() || 'NEET 2027',
    });
  };

  return (
    <main
      style={{
        minBlockSize: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 'clamp(1rem, 4vw, 2rem)',
        background: 'var(--bg-canvas)',
      }}
    >
      <section
        aria-labelledby="welcome-heading"
        style={{
          inlineSize: '100%',
          maxInlineSize: 420,
          background: 'var(--bg-surface)',
          border: '1px solid var(--hairline)',
          borderRadius: 'var(--radius-lg)',
          padding: 'clamp(1.35rem, 4vw, 2rem)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
          boxShadow: 'var(--shadow-soft)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <svg width="30" height="28" viewBox="0 0 26 24" fill="none" aria-hidden="true">
            <path d="M4 5h18l-2.5 3.8H1.5L4 5Z" fill="#1D42B8" />
            <path d="M5.5 10.6h16l-2.5 3.8H3l2.5-3.8Z" fill="#2A56DB" />
            <path d="M7 16.2h12.5L17 20H4.5L7 16.2Z" fill="#4C77F2" />
          </svg>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.1 }}>NEETBooster</div>
            <div style={{ fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--accent)' }}>
              By Sudhanshu
            </div>
          </div>
        </div>

        <div className="stack-2" style={{ gap: '0.35rem' }}>
          <h1 id="welcome-heading" style={{ fontSize: 'clamp(1.3rem, 1.1rem + 0.6vw, 1.55rem)' }}>
            Welcome — what should we call you?
          </h1>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
            Your name and progress stay saved privately on this device alongside{' '}
            <span className="tnum">{analytics.totalQuestions.toLocaleString()}</span> offline-ready PYQs. You can change this anytime in Settings.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="stack-4" noValidate>
          <div className="field">
            <label htmlFor="welcome-name">Your name</label>
            <input
              id="welcome-name"
              type="text"
              className="input"
              maxLength={40}
              autoFocus
              autoComplete="given-name"
              placeholder="Enter your name"
              value={name}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? 'welcome-name-err' : undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
            />
            {error && (
              <span id="welcome-name-err" role="alert" style={{ fontSize: '0.8rem', color: 'var(--bad)' }}>
                {error}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="welcome-target">Target exam (optional)</label>
            <input
              id="welcome-target"
              type="text"
              className="input"
              maxLength={30}
              placeholder="e.g. NEET 2027"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ inlineSize: '100%', minBlockSize: 46 }}>
            <span>Continue</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
      </section>
    </main>
  );
}
