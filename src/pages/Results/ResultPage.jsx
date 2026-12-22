import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bookmark,
  Clock,
  NotebookPen,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { db } from '../../services/database/db.js';
import { scoreAttempt } from '../../services/scoringEngine/scoringEngine.js';
import { useAppStore } from '../../store/useAppStore.js';
import { MathText, QuestionStem } from '../../components/common/MathText.jsx';
import { DiagramFigure } from '../../components/common/DiagramFigure.jsx';
import { StatusPill } from '../../components/common/StatusPill.jsx';
import { formatDuration, formatShortDate, OPTION_LETTERS, subjectPillClass } from '../../utils/format.js';

export function ResultPage() {
  const { attemptId } = useParams();
  const { bookmarkSet, toggleBookmark, saveNotebookEntry } = useAppStore();
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewFilter, setReviewFilter] = useState('All');

  useEffect(() => {
    let active = true;
    (async () => {
      const rec = await db.testAttempts.get(attemptId);
      if (active) {
        setAttempt(rec || null);
        setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [attemptId]);

  const report = useMemo(() => {
    if (!attempt) return null;
    return scoreAttempt(attempt.snapshots || [], attempt.responses || {}, attempt.marking);
  }, [attempt]);

  if (loading) return <div className="page-wrap empty-state"><p>Loading result report…</p></div>;
  if (!attempt || !report) {
    return (
      <div className="page-wrap empty-state">
        <h1>Result not found</h1>
        <Link to="/" className="btn btn-primary">Return to Dashboard</Link>
      </div>
    );
  }

  const filteredQs = report.questionResults.filter((r) => {
    if (reviewFilter === 'Correct') return r.status === 'correct';
    if (reviewFilter === 'Incorrect') return r.status === 'incorrect';
    if (reviewFilter === 'Unattempted') return r.status === 'unattempted';
    if (reviewFilter === 'Slow') return r.isSlow;
    return true;
  });

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Performance Report</span>
          <h1>{attempt.title}</h1>
          <p className="page-subtitle">
            Submitted {formatShortDate(attempt.submittedAt)} · Marking +{report.marking.positive} / −{report.marking.negative} / {report.marking.unattempted}
          </p>
        </div>
        <div className="row-wrap no-print">
          <button type="button" className="btn btn-soft" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
          <Link to="/test-builder" className="btn btn-primary">
            <RotateCcw size={15} aria-hidden="true" />
            <span>New Test</span>
          </Link>
        </div>
      </header>

      {/* Open stat strip */}
      <section className="stat-strip" aria-label="Overall result summary">
        <div className="stat-item">
          <span className="stat-label">Total score</span>
          <span className="stat-value tnum" style={{ color: 'var(--accent)' }}>
            {report.score}
            <span style={{ fontSize: '0.95rem', fontWeight: 400, color: 'var(--ink-muted)' }}> / {report.maxMarks}</span>
          </span>
          <span className="stat-meta tnum">{report.attemptRate}% attempted</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Accuracy</span>
          <span className="stat-value tnum">{report.accuracy}%</span>
          <span className="stat-meta tnum">{report.correct} right · {report.incorrect} wrong</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Unattempted</span>
          <span className="stat-value tnum">{report.unattempted}</span>
          <span className="stat-meta tnum">of {report.totalQuestions} questions</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Total time</span>
          <span className="stat-value tnum">{formatDuration(report.totalTimeSec)}</span>
          <span className="stat-meta tnum">{report.avgTimePerQuestionSec}s avg / question</span>
        </div>
      </section>

      {/* Subject-wise & Chapter-wise tables */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="section-block">
          <h2>Subject breakdown</h2>
          <div className="table-wrap desktop-table-only">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Correct</th>
                  <th scope="col">Wrong</th>
                  <th scope="col">Accuracy</th>
                  <th scope="col">Marks</th>
                </tr>
              </thead>
              <tbody className="tnum">
                {report.subjectBreakdown.map((s) => (
                  <tr key={s.subject}>
                    <td><span className={`pill ${subjectPillClass(s.subject)}`}>{s.subject}</span></td>
                    <td style={{ color: 'var(--ok)', fontWeight: 500 }}>{s.correct}</td>
                    <td style={{ color: 'var(--bad)', fontWeight: 500 }}>{s.incorrect}</td>
                    <td>{s.attempted > 0 ? `${s.accuracy}%` : '—'}</td>
                    <td style={{ fontWeight: 600 }}>{s.marks}/{s.maxMarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mobile-cards-only">
            {report.subjectBreakdown.map((s) => (
              <div key={s.subject} className="mobile-stat-card tnum">
                <div className="row-between">
                  <span className={`pill ${subjectPillClass(s.subject)}`}>{s.subject}</span>
                  <strong style={{ fontSize: '0.96rem' }}>{s.marks}/{s.maxMarks}</strong>
                </div>
                <div className="row-between" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                  <span>{s.correct} right · {s.incorrect} wrong</span>
                  <span>{s.attempted > 0 ? `${s.accuracy}% acc` : '—'}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="section-block">
          <h2>Time insights</h2>
          <div className="tonal-band stack-3" style={{ fontSize: '0.9rem' }}>
            <div className="row-between">
              <span style={{ color: 'var(--ink-secondary)' }}>Questions taking longer than 1.5× benchmark</span>
              <span className="tnum" style={{ fontWeight: 600 }}>{report.timeAnalysis.slowQuestions.length}</span>
            </div>
            <div className="row-between">
              <span style={{ color: 'var(--ink-secondary)' }}>Fast but incorrect (possible careless error)</span>
              <span className="tnum" style={{ fontWeight: 600 }}>{report.timeAnalysis.fastWrongQuestions.length}</span>
            </div>
            <div className="row-between">
              <span style={{ color: 'var(--ink-secondary)' }}>Questions where you changed your answer</span>
              <span className="tnum" style={{ fontWeight: 600 }}>{report.timeAnalysis.changedAnswers.length}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Chapter-wise breakdown */}
      <section className="section-block">
        <h2>Chapter-wise performance</h2>
        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Chapter</th>
                <th scope="col">Subject</th>
                <th scope="col">Attempted</th>
                <th scope="col">Correct / Wrong</th>
                <th scope="col">Accuracy</th>
                <th scope="col">Avg time</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody className="tnum">
              {report.chapterBreakdown.map((c) => (
                <tr key={`${c.subject}-${c.chapter}`}>
                  <td style={{ fontWeight: 500 }}>{c.chapter}</td>
                  <td><span className={`pill ${subjectPillClass(c.subject)}`}>{c.subject}</span></td>
                  <td>{c.attempted}/{c.total}</td>
                  <td>{c.correct} / {c.incorrect}</td>
                  <td>{c.attempted > 0 ? `${c.accuracy}%` : '—'}</td>
                  <td>{c.avgTimeSec}s</td>
                  <td><StatusPill status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mobile-cards-only">
          {report.chapterBreakdown.map((c) => (
            <div key={`${c.subject}-${c.chapter}`} className="mobile-stat-card tnum">
              <div className="row-between">
                <strong style={{ fontSize: '0.9rem', overflowWrap: 'anywhere' }}>{c.chapter}</strong>
                <StatusPill status={c.status} />
              </div>
              <div className="row-between" style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                <span>{c.subject} · {c.attempted}/{c.total} att ({c.correct}✓/{c.incorrect}✕)</span>
                <span>{c.attempted > 0 ? `${c.accuracy}%` : '—'} · {c.avgTimeSec}s</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Detailed question-wise answer key */}
      <section className="section-block">
        <div className="row-between">
          <h2>Detailed answer key &amp; explanations</h2>
          <div className="filter-chips no-print">
            {['All', 'Incorrect', 'Correct', 'Unattempted', 'Slow'].map((f) => (
              <button
                key={f}
                type="button"
                className="chip-toggle"
                aria-pressed={reviewFilter === f}
                onClick={() => setReviewFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <ul className="hairline-list">
          {filteredQs.map((qr, idx) => {
            const snap = qr.snapshot;
            const isBm = bookmarkSet.has(snap.id);
            return (
              <li key={snap.id} style={{ paddingBlock: '1.25rem' }}>
                <div className="stack-3">
                  <div className="row-between">
                    <div className="row-wrap" style={{ gap: '0.5rem', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                      <span className="tnum" style={{ fontWeight: 600 }}>#{idx + 1}</span>
                      <StatusPill
                        status={qr.status}
                        label={qr.status === 'correct' ? `Correct (+${qr.marks})` : qr.status === 'incorrect' ? `Incorrect (${qr.marks})` : 'Unattempted (0)'}
                      />
                      <span className={`pill ${subjectPillClass(snap.subject)}`}>{snap.subject}</span>
                      <span>{snap.chapter}</span>
                      {snap.source?.year && <span className="tnum">· {snap.source.exam} {snap.source.year}</span>}
                      {qr.timeSpentSec > 0 && (
                        <span className="tnum" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                          · <Clock size={11} aria-hidden="true" /> {qr.timeSpentSec}s
                        </span>
                      )}
                    </div>

                    <div className="row-wrap no-print" style={{ gap: '0.25rem' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-pressed={isBm}
                        aria-label="Bookmark question"
                        onClick={() => toggleBookmark(snap)}
                      >
                        <Bookmark size={15} fill={isBm ? 'currentColor' : 'none'} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => saveNotebookEntry({
                          questionId: snap.id,
                          type: qr.status === 'incorrect' ? 'mistake' : 'important',
                          subject: snap.subject,
                          chapter: snap.chapter,
                          note: qr.status === 'incorrect'
                            ? `Selected (${OPTION_LETTERS[qr.selectedOptionIndex]}) instead of (${OPTION_LETTERS[qr.correctOptionIndex]}).`
                            : '',
                        })}
                      >
                        <NotebookPen size={14} aria-hidden="true" />
                        <span>Save note</span>
                      </button>
                    </div>
                  </div>

                  <div className="question-stem">
                    <QuestionStem text={snap.text} />
                  </div>

                  <DiagramFigure
                    image={snap.image}
                    images={snap.images}
                    alt={`${snap.subject} — ${snap.chapter} diagram`}
                  />

                  <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '0.45rem 1rem' }}>
                    {snap.options.map((opt, oi) => {
                      const isCorrect = oi === qr.correctOptionIndex;
                      const isPickedWrong = oi === qr.selectedOptionIndex && !isCorrect;
                      const bg = isCorrect ? 'var(--ok-soft)' : isPickedWrong ? 'var(--bad-soft)' : 'transparent';
                      const fg = isCorrect ? 'var(--ok)' : isPickedWrong ? 'var(--bad)' : 'var(--ink-secondary)';
                      return (
                        <li
                          key={oi}
                          style={{
                            padding: '0.45rem 0.65rem',
                            borderRadius: 'var(--radius-sm)',
                            background: bg,
                            color: fg,
                            fontWeight: isCorrect || isPickedWrong ? 600 : 400,
                            fontSize: '0.9rem',
                          }}
                        >
                          <strong style={{ marginInlineEnd: '0.4rem' }}>({OPTION_LETTERS[oi]})</strong>
                          <MathText text={opt} />
                          {isCorrect && <span style={{ marginInlineStart: '0.45rem', fontSize: '0.75rem' }}>✓ Correct</span>}
                          {isPickedWrong && <span style={{ marginInlineStart: '0.45rem', fontSize: '0.75rem' }}>✕ Your choice</span>}
                        </li>
                      );
                    })}
                  </ol>

                  {snap.explanation && (
                    <div className="tonal-band" style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                      <strong style={{ display: 'block', marginBlockEnd: '0.2rem', color: 'var(--ink-secondary)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Explanation
                      </strong>
                      <MathText text={snap.explanation} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
