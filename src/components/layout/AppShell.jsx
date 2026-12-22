import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  Database,
  Download,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Microscope,
  Moon,
  NotebookPen,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';
import { usePWAInstall } from '../../hooks/usePWAInstall.js';
import { InstallGuideDialog } from '../common/InstallGuideDialog.jsx';
import { PWAUpdatePrompt } from '../common/PWAUpdatePrompt.jsx';

const PRIMARY_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/questions', label: 'Question Bank', icon: Database },
  { to: '/test-builder?subject=Botany+Diagram', label: 'Botany Diagram', icon: Microscope },
  { to: '/test-builder?subject=Zoology+Diagram', label: 'Zoology Diagram', icon: ImageIcon },
  { to: '/test-builder', label: 'Custom Test', icon: SlidersHorizontal },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/notebook', label: 'My Notebook', icon: NotebookPen },
  { to: '/revision', label: 'Revision', icon: RefreshCw, showDueBadge: true },
];

const SECONDARY_NAV = [
  { to: '/tracker', label: 'Syllabus Tracker', icon: CalendarCheck },
  { to: '/settings', label: 'Settings & Data', icon: Settings },
];

const ALL_NAV = [...PRIMARY_NAV, ...SECONDARY_NAV];

const MOBILE_PRIMARY = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/questions', label: 'Bank', icon: BookOpen },
  { to: '/test-builder', label: 'Test', icon: SlidersHorizontal },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/revision', label: 'Revise', icon: RefreshCw },
];

function BrandLogo() {
  return (
    <div className="brand-mark">
      <svg width="26" height="24" viewBox="0 0 26 24" fill="none" aria-hidden="true">
        <path d="M4 5h18l-2.5 3.8H1.5L4 5Z" fill="#1D42B8" />
        <path d="M5.5 10.6h16l-2.5 3.8H3l2.5-3.8Z" fill="#2A56DB" />
        <path d="M7 16.2h12.5L17 20H4.5L7 16.2Z" fill="#4C77F2" />
      </svg>
      <div>
        <div className="brand-title">NEETBooster</div>
        <div className="brand-sub">By Sudhanshu</div>
      </div>
    </div>
  );
}

export function AppShell({ children }) {
  const { isOnline, themeMode, toggleLightDark, toast, analytics, prefs } = useAppStore();
  const displayName = (prefs?.userName || '').trim() || 'Student';
  const targetLabel = (prefs?.targetLabel || '').trim() || 'NEET 2027';
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'S';
  const location = useLocation();
  const navigate = useNavigate();
  const drawerRef = useRef(null);
  const { canPrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  const handleInstallClick = async () => {
    closeDrawer();
    if (canPrompt) {
      await promptInstall();
    } else {
      setShowInstallGuide(true);
    }
  };
  const [osDark, setOsDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = (e) => setOsDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isNavActive = (to) => {
    const [targetPath, targetQuery] = to.split('?');
    if (targetPath === '/') return location.pathname === '/';
    if (targetQuery) {
      const targetSubj = new URLSearchParams(targetQuery).get('subject');
      const curSubj = new URLSearchParams(location.search).get('subject');
      return location.pathname === targetPath && curSubj === targetSubj;
    }
    if (targetPath === '/test-builder') {
      const curSubj = new URLSearchParams(location.search).get('subject');
      return location.pathname.startsWith('/test-builder') && curSubj !== 'Botany Diagram' && curSubj !== 'Zoology Diagram';
    }
    return location.pathname.startsWith(targetPath);
  };

  useEffect(() => {
    const hit = ALL_NAV.find((n) => isNavActive(n.to));
    document.title = hit ? `${hit.label} | NEETBooster — By Sudhanshu` : 'NEETBooster — By Sudhanshu';
  }, [location.pathname, location.search]);

  const renderedDark = themeMode === 'dark' || (themeMode === 'system' && osDark);

  const openDrawer = () => {
    if (drawerRef.current && !drawerRef.current.open) drawerRef.current.showModal();
  };
  const closeDrawer = () => {
    if (drawerRef.current && drawerRef.current.open) drawerRef.current.close();
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {/* Crisp white sidebar matching the ethereal LMS reference */}
      <aside className="app-sidebar" aria-label="Workspace sidebar">
        <NavLink to="/" style={{ textDecoration: 'none' }}>
          <BrandLogo />
        </NavLink>

        <nav aria-label="Primary">
          <ul className="nav-list">
            {PRIMARY_NAV.map(({ to, label, icon: Icon, showDueBadge }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={() => `nav-link${isNavActive(to) ? ' active' : ''}`}
                >
                  <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                  <span>{label}</span>
                  {showDueBadge && analytics.revisionDueToday > 0 && (
                    <span className="nav-badge-red">{analytics.revisionDueToday}</span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <hr className="sidebar-divider" />

        <nav aria-label="Secondary">
          <ul className="nav-list">
            {SECONDARY_NAV.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-footer">
          {!isOnline && (
            <div className="pill pill-warn" style={{ justifyContent: 'center', marginBlockEnd: '0.35rem' }}>
              <WifiOff size={13} aria-hidden="true" />
              <span>Offline mode active</span>
            </div>
          )}
          {!isInstalled && (canPrompt || isIOS) && (
            <button
              type="button"
              className="nav-link"
              onClick={handleInstallClick}
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)', border: 0, cursor: 'pointer', inlineSize: '100%', marginBlockEnd: '0.25rem' }}
            >
              <Download size={17} aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}
          <button
            type="button"
            className="nav-link"
            onClick={toggleLightDark}
            aria-label={renderedDark ? 'Switch to light theme' : 'Switch to dark theme'}
            style={{ background: 'transparent', border: 0, cursor: 'pointer', inlineSize: '100%' }}
          >
            {renderedDark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            <span>{renderedDark ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </aside>

      {/* Main content area with slim white header bar */}
      <div className="app-main">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn topbar-menu-btn"
              onClick={openDrawer}
              aria-label="Open navigation menu"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <NavLink to="/" className="topbar-mobile-brand" style={{ textDecoration: 'none' }}>
              <span style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.98rem' }}>NEETBooster</span>
            </NavLink>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="icon-btn topbar-hide-xs"
              onClick={() => navigate('/questions')}
              aria-label="Search question bank"
            >
              <Search size={18} strokeWidth={1.9} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => navigate('/revision')}
              aria-label={analytics.revisionDueToday > 0 ? `Revision queue: ${analytics.revisionDueToday} due` : 'Revision queue'}
            >
              <Bell size={18} strokeWidth={1.9} aria-hidden="true" />
              {analytics.revisionDueToday > 0 && <span className="icon-dot" aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="icon-btn topbar-menu-btn"
              onClick={toggleLightDark}
              aria-label={renderedDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {renderedDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>

            <NavLink to="/settings" className="profile-chip" aria-label={`Profile and settings for ${displayName}`}>
              <div className="profile-text">
                <div className="profile-name">{displayName}</div>
                <div className="profile-role">{targetLabel}</div>
              </div>
              <span className="profile-avatar" aria-hidden="true">{avatarInitial}</span>
            </NavLink>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="mobile-bottomnav" aria-label="Quick navigation">
        {MOBILE_PRIMARY.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'}>
            <Icon size={19} strokeWidth={1.85} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Mobile drawer dialog */}
      <dialog ref={drawerRef} className="nav-drawer-dialog" aria-label="Full navigation menu" closedby="any">
        <div className="dialog-inner" style={{ blockSize: '100%' }}>
          <div className="row-between">
            <BrandLogo />
            <button type="button" className="icon-btn" onClick={closeDrawer} aria-label="Close navigation menu" autoFocus>
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Drawer">
            <ul className="nav-list">
              {ALL_NAV.map(({ to, label, icon: Icon, showDueBadge }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    onClick={closeDrawer}
                    className={() => `nav-link${isNavActive(to) ? ' active' : ''}`}
                  >
                    <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
                    <span>{label}</span>
                    {showDueBadge && analytics.revisionDueToday > 0 && (
                      <span className="nav-badge-red">{analytics.revisionDueToday}</span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="sidebar-footer">
            {!isOnline && (
              <div className="pill pill-warn" style={{ justifyContent: 'center' }}>
                <WifiOff size={13} aria-hidden="true" />
                <span>Offline mode active</span>
              </div>
            )}
            {!isInstalled && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ inlineSize: '100%', marginBlockEnd: '0.5rem' }}
                onClick={handleInstallClick}
              >
                <Download size={16} aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}
            <div style={{ fontSize: '0.77rem', color: 'var(--ink-muted)', paddingInline: '0.5rem' }}>
              <span className="tnum">{analytics.totalQuestions.toLocaleString()}</span> local questions · offline-first
            </div>
          </div>
        </div>
      </dialog>

      <InstallGuideDialog
        open={showInstallGuide}
        isIOS={isIOS}
        isInstalled={isInstalled}
        onClose={() => setShowInstallGuide(false)}
      />

      <PWAUpdatePrompt />

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
