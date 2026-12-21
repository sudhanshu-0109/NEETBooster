import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '../../store/useAppStore.js';
import { StatusPill } from '../../components/common/StatusPill.jsx';
import { formatDuration, formatShortDate, subjectPillClass } from '../../utils/format.js';

export function Analytics() {
  const { analytics, testAttempts } = useAppStore();
  const [subjectFilter, setSubjectFilter] = useState('All');

  const submitted = testAttempts.filter((a) => a.status === 'submitted');
  const filteredChapters = analytics.chapterStats
    .filter((c) => subjectFilter === 'All' || c.subject === subjectFilter)
    .sort((a, b) => (a.masteryScore ?? -1) - (b.masteryScore ?? -1));

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Performance Analytics</span>
          <h1>Analytics &amp; Mastery</h1>
          <p className="page-subtitle">
            Honest chapter mastery scores based on accuracy, attempt volume, speed, and repeat-error consistency across tests.
          </p>
        </div>
        <Link to="/test-builder" className="btn btn-primary">Create Test</Link>
      </header>

      {submitted.length === 0 ? (
        <section className="surface-soft empty-state">
          <h2>No performance data yet</h2>
          <p style={{ maxWidth: '48ch' }}>
            Submit your first custom test to unlock score progression charts, subject accuracy comparisons, and adaptive chapter mastery insights.
          </p>
          <Link to="/test-builder" className="btn btn-primary">Start a Custom Test</Link>
        </section>
      ) : (
        <>
          <section className="stat-strip">
            <div className="stat-item">
              <span className="stat-label">Total tests</span>
              <span className="stat-value tnum">{analytics.totalTests}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Overall accuracy</span>
              <span className="stat-value tnum">{analytics.overallAccuracy}%</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Unique questions solved</span>
              <span className="stat-value tnum">{analytics.uniqueAttempted.toLocaleString()}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">PYQ coverage</span>
              <span className="stat-value tnum">{analytics.pyqCompletionPct}%</span>
              <span className="stat-meta tnum">of {analytics.totalPyqs.toLocaleString()} PYQs</span>
            </div>
          </section>

          <div className="grid-2">
            <section className="section-block">
              <h2>Score % &amp; accuracy trend</h2>
              <div style={{ blockSize: 250, inlineSize: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.scoreTrend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[(dataMin) => (dataMin < 0 ? Math.min(-20, Math.floor(dataMin / 10) * 10) : 0), 100]} unit="%" tick={{ fill: 'var(--ink-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', borderRadius: '8px', color: 'var(--ink-primary)' }}
                    />
                    <Line type="monotone" dataKey="scorePct" stroke="var(--accent)" strokeWidth={2.2} name="Score %" dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="accuracy" stroke="var(--phy)" strokeWidth={2} name="Accuracy %" dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="section-block">
              <h2>Subject-wise accuracy</h2>
              <div style={{ blockSize: 250, inlineSize: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.subjectStats} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--hairline)" vertical={false} />
                    <XAxis dataKey="subject" tick={{ fill: 'var(--ink-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fill: 'var(--ink-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', borderRadius: '8px', color: 'var(--ink-primary)' }}
                    />
                    <Bar dataKey="accuracy" fill="var(--accent)" radius={[6, 6, 0, 0]} name="Accuracy %" maxBarSize={52} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="section-block">
            <div className="row-between">
              <h2>Chapter mastery &amp; weakness detection</h2>
              <div className="filter-chips">
                {['All', 'Physics', 'Chemistry', 'Botany', 'Zoology'].map((s) => (
                  <button key={s} type="button" className="chip-toggle" aria-pressed={subjectFilter === s} onClick={() => setSubjectFilter(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap desktop-table-only">
              <table className="data-table">
                <caption>Chapters require at least 5 attempted questions before Strong/Weak classification.</caption>
                <thead>
                  <tr>
                    <th scope="col">Chapter</th>
                    <th scope="col">Subject</th>
                    <th scope="col">Mastery</th>
                    <th scope="col">Accuracy</th>
                    <th scope="col">Attempts</th>
                    <th scope="col">Status</th>
                    <th scope="col">Reasoning</th>
                  </tr>
                </thead>
                <tbody className="tnum">
                  {filteredChapters.map((c) => (
                    <tr key={`${c.subject}-${c.chapter}`}>
                      <td style={{ fontWeight: 500 }}>{c.chapter}</td>
                      <td><span className={`pill ${subjectPillClass(c.subject)}`}>{c.subject}</span></td>
                      <td style={{ fontWeight: 600 }}>{c.masteryScore !== null ? `${c.masteryScore}/100` : '—'}</td>
                      <td>{c.accuracy}%</td>
                      <td>{c.attempted}</td>
                      <td><StatusPill status={c.status} /></td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', maxWidth: 320 }}>{c.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-cards-only">
              {filteredChapters.map((c) => (
                <div key={`${c.subject}-${c.chapter}`} className="mobile-stat-card tnum">
                  <div className="row-between">
                    <strong style={{ fontSize: '0.9rem', overflowWrap: 'anywhere' }}>{c.chapter}</strong>
                    <StatusPill status={c.status} />
                  </div>
                  <div className="row-between" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    <span>{c.subject} · {c.attempted} attempts</span>
                    <strong>{c.masteryScore !== null ? `${c.masteryScore}/100` : '—'} ({c.accuracy}%)</strong>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{c.reason}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="section-block">
            <h2>Test history</h2>
            <ul className="hairline-list">
              {submitted.map((att) => (
                <li key={att.id}>
                  <Link to={`/results/${att.id}`} className="row-between" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="stack-2" style={{ gap: '0.15rem' }}>
                      <span style={{ fontWeight: 500 }}>{att.title}</span>
                      <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                        {formatShortDate(att.submittedAt)} · {att.result?.totalQuestions} questions · {formatDuration(att.result?.totalTimeSec)}
                      </span>
                    </div>
                    <div style={{ textAlign: 'end' }} className="tnum">
                      <div style={{ fontWeight: 600 }}>{att.result?.score}/{att.result?.maxMarks}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>{att.result?.accuracy}% accuracy</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
