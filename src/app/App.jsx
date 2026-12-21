import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { applyThemeMeta, useAppStore } from '../store/useAppStore.js';
import { WelcomeNameScreen } from '../components/common/WelcomeNameScreen.jsx';
import { AppRoutes } from './routes.jsx';

export function App() {
  const { initialized, bootStage, bootProgress, bootError, bootstrap, setOnline, setThemeMode, prefs } = useAppStore();

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // Listen to online/offline events for calm offline badge
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setOnline]);

  // Sync theme override across browser tabs (Modern Web Guidance)
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'neetbooster-color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        applyThemeMeta(next);
        setThemeMode(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setThemeMode]);

  if (!initialized) {
    return (
      <main
        style={{
          minBlockSize: '100dvh',
          display: 'grid',
          placeContent: 'center',
          padding: '2rem',
          background: 'var(--bg-canvas)',
        }}
      >
        <div style={{ inlineSize: 'min(360px, 86dvw)', display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'center', alignItems: 'center' }}>
          <div
            style={{
              inlineSize: 46,
              blockSize: 46,
              borderRadius: 12,
              background: 'var(--accent-grad)',
              color: '#ffffff',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
              fontSize: '1rem',
            }}
            aria-hidden="true"
          >
            NB
          </div>
          <div>
            <h1 style={{ fontSize: '1.25rem' }}>NEETBooster — By Sudhanshu</h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBlockStart: '0.25rem' }}>
              {bootStage}
            </p>
          </div>
          <div className="meter" role="progressbar" aria-valuenow={bootProgress} aria-valuemin={0} aria-valuemax={100}>
            <div className="meter-fill" style={{ inlineSize: `${bootProgress}%` }} />
          </div>
          <p style={{ fontSize: '0.77rem', color: 'var(--ink-muted)' }}>
            First launch saves your verified PYQ bank locally for offline practice.
          </p>
        </div>
      </main>
    );
  }

  if (!prefs?.onboarded) {
    return <WelcomeNameScreen />;
  }

  return (
    <BrowserRouter>
      {bootError && (
        <div className="tonal-band" role="alert" style={{ borderRadius: 0, fontSize: '0.85rem', color: 'var(--warn)', textAlign: 'center' }}>
          {bootError}
        </div>
      )}
      <AppRoutes />
    </BrowserRouter>
  );
}
