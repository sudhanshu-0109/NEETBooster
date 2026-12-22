import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, RotateCcw, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';
import { MathText, QuestionStem } from '../../components/common/MathText.jsx';
import { DiagramFigure } from '../../components/common/DiagramFigure.jsx';
import { REVISION_INTERVALS } from '../../services/revisionEngine/revisionEngine.js';
import { OPTION_LETTERS, subjectPillClass, todayIso } from '../../utils/format.js';

export function Revision() {
  const {
    questions,
    revisionSchedule,
    analytics,
    markRevisionOutcome,
  } = useAppStore();

  const [revealed, setRevealed] = useState({});
  const [tab, setTab] = useState('due');

  const qMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const today = todayIso();

  const due = revisionSchedule.filter((r) => r.status !== 'mastered' && r.dueDate && r.dueDate <= today);
  const upcoming = revisionSchedule.filter((r) => r.status !== 'mastered' && r.dueDate && r.dueDate > today);
  const mastered = revisionSchedule.filter((r) => r.status === 'mastered');

  const activeList = tab === 'due' ? due : tab === 'upcoming' ? upcoming : mastered;

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Spaced Repetition (1 · 3 · 7 · 14 · 30 Days)</span>
          <h1>Revision Centre</h1>
          <p className="page-subtitle">
            Incorrect questions automatically enter your Day-1 queue. Mark each question as revised to step forward, or mark difficult to reset.
          </p>
        </div>
        <div className="row-wrap">
          <Link to="/test-builder?preset=incorrect" className="btn btn-soft">
            <RotateCcw size={15} aria-hidden="true" />
            <span>Retest Mistakes</span>
          </Link>
          <Link to="/test-builder?preset=adaptive" className="btn btn-primary">
            <Sparkles size={15} aria-hidden="true" />
            <span>Adaptive Retest</span>
          </Link>
        </div>
      </header>

      <section className="stat-strip">
        <div className="stat-item">
          <span className="stat-label">Due today</span>
          <span className="stat-value tnum" style={{ color: due.length > 0 ? 'var(--accent)' : 'var(--ink-primary)' }}>
            {due.length}
          </span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Upcoming</span>
          <span className="stat-value tnum">{upcoming.length}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Mastered</span>
          <span className="stat-value tnum">{mastered.length}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Weak chapters</span>
          <span className="stat-value tnum">{analytics.weakestChapters.length}</span>
        </div>
      </section>

      <div role="tablist" aria-label="Revision queue tabs" className="tab-row">
        <button type="button" role="tab" aria-selected={tab === 'due'} className="tab-btn" onClick={() => setTab('due')}>
          Due today ({due.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'upcoming'} className="tab-btn" onClick={() => setTab('upcoming')}>
          Upcoming ({upcoming.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'mastered'} className="tab-btn" onClick={() => setTab('mastered')}>
          Mastered ({mastered.length})
        </button>
      </div>

      {activeList.length === 0 ? (
        <div className="tonal-band empty-state">
          <p>
            {tab === 'due'
              ? 'Nothing due for revision today. Incorrect answers from custom tests or questions you schedule from the Question Bank will appear here.'
              : `No ${tab} items yet.`}
          </p>
          <Link to="/questions" className="btn btn-soft btn-sm">Open Question Bank</Link>
        </div>
      ) : (
        <ul className="hairline-list">
          {activeList.map((entry) => {
            const q = qMap.get(entry.questionId);
            if (!q) return null;
            const show = Boolean(revealed[entry.questionId]);
            const dayLabel = `Day ${REVISION_INTERVALS[entry.intervalStep ?? 0]}`;
            return (
              <li key={entry.questionId} style={{ paddingBlock: '1.25rem' }} className="stack-3">
                <div className="row-between">
                  <div className="row-wrap">
                    <span className={`pill ${subjectPillClass(entry.subject)}`}>{entry.subject}</span>
                    <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{entry.chapter}</span>
                    <span className="pill">{dayLabel}</span>
                    {entry.dueDate && <span className="pill tnum">Due {entry.dueDate}</span>}
                  </div>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => setRevealed((prev) => ({ ...prev, [entry.questionId]: !prev[entry.questionId] }))}
                  >
                    <Eye size={14} aria-hidden="true" />
                    <span>{show ? 'Hide answer' : 'Reveal answer'}</span>
                  </button>
                </div>

                <div className="question-stem"><QuestionStem text={q.question?.text} /></div>
                <DiagramFigure image={q.question?.image} images={q.question?.images} alt={`${q.subject} — ${q.chapter} diagram`} />

                {show && (
                  <div className="tonal-band stack-3">
                    <div style={{ color: 'var(--ok)', fontWeight: 600, fontSize: '0.92rem' }}>
                      ({OPTION_LETTERS[q.answer?.correctOptionIndex]}) <MathText text={q.question?.options?.[q.answer?.correctOptionIndex]} />
                    </div>
                    {q.answer?.explanation && (
                      <div style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                        <MathText text={q.answer.explanation} />
                      </div>
                    )}
                    {tab !== 'mastered' && (
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => markRevisionOutcome(entry.questionId, 'revised')}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>Revised — advance interval</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => markRevisionOutcome(entry.questionId, 'difficult')}
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          <span>Still difficult — reset to Day 1</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
