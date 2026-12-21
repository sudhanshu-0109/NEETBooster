import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Clock, Play } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';
import { StatusPill } from '../../components/common/StatusPill.jsx';
import { questionMatchesSubjects } from '../../services/testEngine/testEngine.js';

const SUBJECTS = ['Physics', 'Chemistry', 'Botany', 'Zoology'];

export function Tracker() {
  const {
    questions,
    chapters,
    chapterProgress,
    syllabusMeta,
    analytics,
    setChapterCompletion,
  } = useAppStore();

  const [activeSubject, setActiveSubject] = useState('Physics');
  const [showArchived, setShowArchived] = useState(false);

  const visibleChapters = useMemo(() => {
    return chapters.filter((c) => {
      if (c.subjectId !== activeSubject) return false;
      if (!showArchived && !c.inCurrentSyllabus) return false;
      return true;
    });
  }, [chapters, activeSubject, showArchived]);

  const currentTotal = chapters.filter((c) => c.inCurrentSyllabus).length;
  const completedTotal = chapters.filter((c) => c.inCurrentSyllabus && chapterProgress[c.id] === 'completed').length;
  const overallPct = currentTotal > 0 ? Math.round((completedTotal / currentTotal) * 100) : 0;

  const cycleStatus = (chapterId) => {
    const cur = chapterProgress[chapterId] || 'not_started';
    const next = cur === 'not_started' ? 'in_progress' : cur === 'in_progress' ? 'completed' : 'not_started';
    setChapterCompletion(chapterId, next);
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Editable Syllabus &amp; Preparation Checklist</span>
          <h1>Syllabus Tracker</h1>
          <p className="page-subtitle">
            {syllabusMeta?.officialNote || 'Provisional NEET UG 2027 syllabus based on official NMC/NTA 2026 units.'}
          </p>
        </div>
        <div style={{ minInlineSize: 180 }}>
          <div className="row-between" style={{ fontSize: '0.84rem', marginBlockEnd: '0.3rem' }}>
            <span style={{ color: 'var(--ink-muted)' }}>Syllabus completed</span>
            <span className="tnum" style={{ fontWeight: 600 }}>{completedTotal}/{currentTotal} ({overallPct}%)</span>
          </div>
          <div className="meter"><div className="meter-fill" style={{ inlineSize: `${overallPct}%` }} /></div>
        </div>
      </header>

      <div className="row-between">
        <div role="tablist" aria-label="Syllabus subjects" className="tab-row" style={{ borderBlockEnd: 0 }}>
          {SUBJECTS.map((s) => {
            const subChs = chapters.filter((c) => c.subjectId === s && c.inCurrentSyllabus);
            const done = subChs.filter((c) => chapterProgress[c.id] === 'completed').length;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={activeSubject === s}
                className="tab-btn"
                onClick={() => setActiveSubject(s)}
              >
                {s} <span className="tnum" style={{ fontSize: '0.8rem', opacity: 0.72 }}>({done}/{subChs.length})</span>
              </button>
            );
          })}
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived chapters
        </label>
      </div>

      <ul className="hairline-list" style={{ borderBlockStart: '1px solid var(--hairline)' }}>
        {visibleChapters.map((ch) => {
          const prog = chapterProgress[ch.id] || 'not_started';
          const qCount = questions.filter((q) => questionMatchesSubjects(q, [ch.subjectId]) && q.chapter === ch.name).length;
          const mastery = analytics.chapterStatsMap[`${ch.subjectId}::${ch.name}`];
          const ProgIcon = prog === 'completed' ? CheckCircle2 : prog === 'in_progress' ? Clock : Circle;
          const progColor = prog === 'completed' ? 'var(--ok)' : prog === 'in_progress' ? 'var(--warn)' : 'var(--ink-muted)';
          return (
            <li key={ch.id} style={{ paddingBlock: '0.95rem' }}>
              <div className="row-between">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', flex: '1 1 200px', minInlineSize: 0 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '0.25rem', minBlockSize: 44, minInlineSize: 44, color: progColor, flexShrink: 0 }}
                    onClick={() => cycleStatus(ch.id)}
                    aria-label={`Mark ${ch.name} status (currently ${prog.replace('_', ' ')})`}
                  >
                    <ProgIcon size={19} aria-hidden="true" />
                  </button>
                  <div className="stack-2" style={{ gap: '0.2rem' }}>
                    <div className="row-wrap" style={{ gap: '0.45rem' }}>
                      <span style={{ fontWeight: 500 }}>{ch.name}</span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        Class {ch.classLevel}
                        {ch.section ? ` · ${ch.section}` : ''}
                        {ch.sharedWith?.length > 0 ? ' · Shared Bio' : ''}
                      </span>
                      {!ch.inCurrentSyllabus && <span className="pill pill-warn">Archived</span>}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                      {ch.topics?.slice(0, 5).join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="row-wrap">
                  <span className="tnum" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    {qCount} Qs
                  </span>
                  {mastery && <StatusPill status={mastery.status} />}
                  <Link
                    to={`/test-builder?subject=${encodeURIComponent(ch.subjectId)}&chapter=${encodeURIComponent(ch.name)}`}
                    className="btn btn-soft btn-sm"
                  >
                    <Play size={13} aria-hidden="true" />
                    <span>Practise</span>
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {syllabusMeta?.officialReferences?.length > 0 && (
        <div className="tonal-band stack-2" style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
          <strong>Official references</strong>
          <div className="row-wrap" style={{ gap: '1rem' }}>
            {syllabusMeta.officialReferences.map((r) => (
              <a key={r.url} href={r.url} target="_blank" rel="noreferrer">{r.label}</a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
