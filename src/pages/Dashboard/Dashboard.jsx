import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Atom,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dna,
  FlaskConical,
  Image as ImageIcon,
  Microscope,
  Play,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '../../store/useAppStore.js';
import { questionMatchesSubjects } from '../../services/testEngine/testEngine.js';
import { formatShortDate, todayIso } from '../../utils/format.js';
import './Dashboard.css';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function Dashboard() {
  const navigate = useNavigate();
  const { analytics, testAttempts, dailyActivity, revisionSchedule, questions } = useAppStore();

  const [calOffset, setCalOffset] = useState(0);
  const [chartMode, setChartMode] = useState('score');

  const activeAttempt = testAttempts.find((a) => a.status === 'in_progress');
  const today = todayIso();

  const cards = useMemo(() => {
    const phy = analytics.subjectStats.find((s) => s.subject === 'Physics') || { bankCount: 0, attempted: 0, accuracy: 0 };
    const chem = analytics.subjectStats.find((s) => s.subject === 'Chemistry') || { bankCount: 0, attempted: 0, accuracy: 0 };
    const bot = analytics.subjectStats.find((s) => s.subject === 'Botany') || { bankCount: 0, attempted: 0, accuracy: 0 };
    const zoo = analytics.subjectStats.find((s) => s.subject === 'Zoology') || { bankCount: 0, attempted: 0, accuracy: 0 };
    return [
      {
        title: 'Physics',
        subtitle: `${phy.bankCount.toLocaleString()} verified PYQs`,
        foot: phy.attempted > 0 ? `${phy.accuracy}% accuracy · ${phy.attempted} solved` : '20 syllabus units',
        thumbClass: 'course-thumb-phy',
        icon: Atom,
        to: '/test-builder?subject=Physics',
      },
      {
        title: 'Chemistry',
        subtitle: `${chem.bankCount.toLocaleString()} verified PYQs`,
        foot: chem.attempted > 0 ? `${chem.accuracy}% accuracy · ${chem.attempted} solved` : 'Physical, Inorganic & Organic',
        thumbClass: 'course-thumb-chem',
        icon: FlaskConical,
        to: '/test-builder?subject=Chemistry',
      },
      {
        title: 'Biology',
        subtitle: `${(bot.bankCount + zoo.bankCount).toLocaleString()} Bot + Zoo PYQs`,
        foot: bot.attempted + zoo.attempted > 0
          ? `${bot.attempted + zoo.attempted} solved`
          : '42 Botany & Zoology chapters',
        thumbClass: 'course-thumb-bio',
        icon: Dna,
        to: '/questions',
      },
    ];
  }, [analytics.subjectStats]);

  const diagramCards = useMemo(() => {
    const build = (name, thumbClass, icon) => {
      const matched = questions.filter((q) => questionMatchesSubjects(q, [name]));
      const chCount = new Set(matched.map((q) => q.chapter)).size;
      return {
        title: name,
        subtitle: `${matched.length.toLocaleString()} diagram MCQs`,
        foot: chCount > 0 ? `${chCount} chapters` : 'Chapter-wise diagrams',
        thumbClass,
        icon,
        to: `/test-builder?subject=${encodeURIComponent(name)}`,
      };
    };
    return [
      build('Botany Diagram', 'course-thumb-bot-diag', Microscope),
      build('Zoology Diagram', 'course-thumb-zoo-diag', ImageIcon),
    ];
  }, [questions]);

  // 14-day Activity bars (label every other day to stay airy & readable)
  const activityDays = useMemo(() => {
    const map = new Map(dailyActivity.map((d) => [d.date, d.questionsAttempted || 0]));
    const out = [];
    const base = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      out.push({
        iso,
        label: i === 0 ? 'Today' : i % 3 === 0 ? `${d.getDate()}` : '',
        count: map.get(iso) || 0,
      });
    }
    const maxCount = Math.max(1, ...out.map((x) => x.count));
    const peakIdx = out.reduce((best, x, idx) => (x.count >= out[best].count ? idx : best), 0);
    return { days: out, maxCount, peakIdx, hasAny: out.some((x) => x.count > 0) };
  }, [dailyActivity]);

  const calendar = useMemo(() => {
    const now = new Date();
    const view = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
    const year = view.getFullYear();
    const month = view.getMonth();
    const firstDow = view.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();
    const activeDates = new Set(dailyActivity.filter((d) => (d.questionsAttempted || 0) > 0).map((d) => d.date));

    const cells = [];
    for (let i = firstDow - 1; i >= 0; i--) {
      cells.push({ label: prevDays - i, muted: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ label: d, muted: false, isToday: iso === today, active: activeDates.has(iso) });
    }
    let nextDay = 1;
    while (cells.length < 35) {
      cells.push({ label: nextDay++, muted: true });
    }
    return { title: `${MONTH_NAMES[month]} ${year}`, cells };
  }, [calOffset, dailyActivity, today]);

  const taskItems = useMemo(() => {
    const dueRevs = revisionSchedule
      .filter((r) => r.status !== 'mastered' && r.dueDate && r.dueDate <= today)
      .slice(0, 3)
      .map((r) => ({ id: `rev-${r.questionId}`, title: `Revise: ${r.chapter}`, meta: r.dueDate, to: '/revision' }));
    const weakItems = analytics.weakestChapters.slice(0, 3).map((w) => ({
      id: `wk-${w.subject}-${w.chapter}`,
      title: `Practice: ${w.chapter}`,
      meta: `${w.accuracy}%`,
      to: `/test-builder?subject=${encodeURIComponent(w.subject)}&chapter=${encodeURIComponent(w.chapter)}`,
    }));
    const recentTests = analytics.recentAttempts.slice(0, 3).map((att) => ({
      id: `att-${att.id}`,
      title: att.title,
      meta: formatShortDate(att.submittedAt),
      to: `/results/${att.id}`,
    }));
    const combined = [...dueRevs, ...weakItems, ...recentTests];
    if (combined.length > 0) return combined.slice(0, 5);
    return [
      { id: 't1', title: '15-question Physics warm-up', meta: 'Quick', to: '/test-builder?subject=Physics' },
      { id: 't2', title: 'Recent 2024–2026 NEET PYQs', meta: '436 Qs', to: '/test-builder?preset=recent-pyq' },
      { id: 't3', title: 'Review NEET 2027 syllabus', meta: '82 units', to: '/tracker' },
      { id: 't4', title: 'Personalise your profile & goals', meta: 'Settings', to: '/settings' },
    ];
  }, [revisionSchedule, analytics.weakestChapters, analytics.recentAttempts, today]);

  const minChartVal = useMemo(() => {
    if (!analytics.scoreTrend.length) return 0;
    const key = chartMode === 'score' ? 'scorePct' : 'accuracy';
    const lo = Math.min(...analytics.scoreTrend.map((d) => Number(d[key]) || 0));
    return lo < 0 ? Math.min(-25, Math.floor(lo / 10) * 10) : 0;
  }, [analytics.scoreTrend, chartMode]);

  return (
    <div className="dash-wrap">
      {activeAttempt && (
        <section
          className="dash-card row-between"
          aria-label="In-progress test"
          style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
        >
          <div className="stack-2" style={{ gap: '0.1rem' }}>
            <div className="row-wrap">
              <span className="pill pill-accent">In progress</span>
              <strong>{activeAttempt.title}</strong>
            </div>
            <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
              {activeAttempt.snapshots?.length || 0} questions · saved timer continues automatically.
            </span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/exam/${activeAttempt.id}`)}>
            <Play size={14} aria-hidden="true" />
            <span>Resume</span>
          </button>
        </section>
      )}

      {/* Row 1: Calm 3-card subject strip */}
      <section aria-label="Subject practice banks">
        <div className="row-between" style={{ marginBlockEnd: '0.8rem' }}>
          <h1 style={{ fontSize: '1.1rem', fontWeight: 600 }}>NEET Question Banks</h1>
          <Link to="/test-builder" className="btn btn-primary btn-sm">
            Create Custom Test
          </Link>
        </div>
        <div className="course-row">
          {cards.map(({ title, subtitle, foot, thumbClass, icon: Icon, to }) => (
            <Link key={title} to={to} className="course-card">
              <div className="course-card-top">
                <div className={`course-thumb ${thumbClass}`} aria-hidden="true">
                  <Icon size={21} strokeWidth={1.9} />
                </div>
                <div style={{ minInlineSize: 0 }}>
                  <div className="course-title">{title}</div>
                  <div className="course-sub tnum">{subtitle}</div>
                </div>
              </div>
              <div className="course-card-foot">
                <span>{foot}</span>
                <ArrowRight size={15} style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>

        <div className="diagram-shortcuts-row" aria-label="Biology diagram question banks">
          {diagramCards.map(({ title, subtitle, foot, thumbClass, icon: Icon, to }) => (
            <Link key={title} to={to} className="course-card">
              <div className="course-card-top">
                <div className={`course-thumb ${thumbClass}`} aria-hidden="true">
                  <Icon size={21} strokeWidth={1.9} />
                </div>
                <div style={{ minInlineSize: 0 }}>
                  <div className="course-title">{title}</div>
                  <div className="course-sub tnum">{subtitle}</div>
                </div>
              </div>
              <div className="course-card-foot">
                <span>{foot}</span>
                <ArrowRight size={15} style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Main asymmetric grid */}
      <div className="dash-main-grid">
        <div className="dash-left-col">
          <section className="dash-card" aria-label="Performance trend">
            <div className="row-between" style={{ marginBlockEnd: '0.9rem' }}>
              <h2>Performance</h2>
              <div className="row-wrap" style={{ gap: '0.6rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.79rem', color: 'var(--ink-secondary)' }}>
                  <span style={{ inlineSize: 10, blockSize: 3, borderRadius: 2, background: 'var(--accent)' }} aria-hidden="true" />
                  Progress
                </span>
                <select
                  aria-label="Chart metric"
                  className="select"
                  style={{ minBlockSize: 32, paddingBlock: '0.15rem', paddingInline: '0.6rem', inlineSize: 'auto', fontSize: '0.8rem', borderColor: 'var(--hairline)' }}
                  value={chartMode}
                  onChange={(e) => setChartMode(e.target.value)}
                >
                  <option value="score">Score %</option>
                  <option value="accuracy">Accuracy %</option>
                </select>
              </div>
            </div>

            {analytics.scoreTrend.length > 0 ? (
              <div style={{ blockSize: 220, inlineSize: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.scoreTrend} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cobaltArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.12} />
                        <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[minChartVal, 100]} ticks={minChartVal < 0 ? [minChartVal, 0, 30, 50, 70, 100] : [0, 30, 50, 70, 100]} tick={{ fill: 'var(--ink-muted)', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--hairline)',
                        borderRadius: '8px',
                        color: 'var(--ink-primary)',
                        fontSize: '0.82rem',
                      }}
                      formatter={(val) => [`${val}%`, chartMode === 'score' ? 'Score' : 'Accuracy']}
                    />
                    <Area
                      type="monotone"
                      dataKey={chartMode === 'score' ? 'scorePct' : 'accuracy'}
                      stroke="var(--accent)"
                      strokeWidth={2.4}
                      fill="url(#cobaltArea)"
                      dot={{ r: 3.5, fill: 'var(--bg-surface)', stroke: 'var(--accent)', strokeWidth: 2 }}
                      activeDot={{ r: 5.5, fill: 'var(--bg-surface)', stroke: 'var(--accent)', strokeWidth: 3 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="tonal-band stack-3" style={{ alignItems: 'flex-start', paddingBlock: '1.85rem' }}>
                <p style={{ fontSize: '0.91rem', color: 'var(--ink-secondary)' }}>
                  No submitted tests yet. Attempt a custom test to plot your live score and accuracy curve.
                </p>
                <div className="row-wrap">
                  <Link to="/test-builder?preset=adaptive" className="btn btn-primary btn-sm">
                    Start Adaptive Test
                  </Link>
                  <Link to="/questions" className="btn btn-outline btn-sm">
                    Browse {questions.length.toLocaleString()} PYQs
                  </Link>
                </div>
              </div>
            )}
          </section>

          <div className="dash-lower-left">
            <div className="kpi-stack" aria-label="Study metrics">
              <div className="kpi-tile">
                <span className="kpi-circle" aria-hidden="true">
                  <Clock size={18} strokeWidth={2} />
                </span>
                <div>
                  <div className="kpi-label">Attempted Today</div>
                  <div className="kpi-value">
                    {analytics.attemptedToday} / {analytics.dailyTarget} Qs
                  </div>
                </div>
              </div>

              <div className="kpi-tile">
                <span className="kpi-circle" aria-hidden="true">
                  <TrendingUp size={18} strokeWidth={2} />
                </span>
                <div>
                  <div className="kpi-label">Overall Accuracy</div>
                  <div className="kpi-value">
                    {analytics.totalAnswered > 0 ? `${analytics.overallAccuracy}%` : '—'}
                  </div>
                </div>
              </div>

              <div className="kpi-tile">
                <span className="kpi-circle" aria-hidden="true">
                  <Zap size={18} strokeWidth={2} />
                </span>
                <div>
                  <div className="kpi-label">Latest Test Score</div>
                  <div className="kpi-value">
                    {analytics.latestTest
                      ? `${analytics.latestTest.result.score}/${analytics.latestTest.result.maxMarks}`
                      : `${analytics.totalTests} tests`}
                  </div>
                </div>
              </div>
            </div>

            <section className="dash-card" aria-label="14-day practice activity">
              <div className="row-between">
                <h2>Activity</h2>
                <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>Last 14 days</span>
              </div>
              <div className="activity-bars">
                {activityDays.days.map((d, idx) => {
                  const pct = activityDays.hasAny
                    ? Math.max(6, Math.round((d.count / activityDays.maxCount) * 100))
                    : 10;
                  const isPeak = activityDays.hasAny && idx === activityDays.peakIdx && d.count > 0;
                  return (
                    <div key={d.iso} className="activity-col" title={`${d.iso}: ${d.count} questions`}>
                      <div className="activity-track">
                        <div
                          className="activity-fill"
                          style={{ blockSize: `${pct}%`, opacity: d.count > 0 ? 1 : 0.22 }}
                        >
                          {isPeak && (
                            <>
                              <span className="activity-peak-dot" aria-hidden="true" />
                              <span className="activity-peak-tag tnum">{d.count} Q</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="activity-day">{d.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        <div className="dash-right-col">
          <section className="dash-card" aria-label="Study calendar">
            <div className="row-between">
              <button
                type="button"
                className="icon-btn"
                style={{ inlineSize: 30, blockSize: 30 }}
                onClick={() => setCalOffset((c) => c - 1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <h2 style={{ fontSize: '0.94rem' }}>{calendar.title}</h2>
              <button
                type="button"
                className="icon-btn"
                style={{ inlineSize: 30, blockSize: 30 }}
                onClick={() => setCalOffset((c) => c + 1)}
                aria-label="Next month"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="cal-grid">
              {DOW.map((d) => (
                <div key={d} className="cal-dow">{d}</div>
              ))}
              {calendar.cells.map((c, i) => (
                <div
                  key={i}
                  className={`cal-cell${c.muted ? ' muted' : ''}${c.isToday ? ' today' : c.active ? ' active-day' : ''}`}
                  aria-current={c.isToday ? 'date' : undefined}
                >
                  {c.label}
                </div>
              ))}
            </div>
          </section>

          <section className="dash-card" aria-label="Tasks and revision">
            <div className="row-between">
              <h2>Tasks</h2>
              <Link to="/revision" style={{ fontSize: '0.79rem', fontWeight: 500, textDecoration: 'none' }}>
                View All →
              </Link>
            </div>
            <ul className="task-list">
              {taskItems.map((t) => (
                <li key={t.id}>
                  <Link to={t.to} className="task-row">
                    <span className="task-title">{t.title}</span>
                    <span className="task-date tnum">{t.meta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
