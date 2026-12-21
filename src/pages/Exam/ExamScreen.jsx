import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Grid2x2,
  Send,
  X,
} from 'lucide-react';
import { db } from '../../services/database/db.js';
import { scoreAttempt } from '../../services/scoringEngine/scoringEngine.js';
import { useAppStore } from '../../store/useAppStore.js';
import { MathText } from '../../components/common/MathText.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { formatClock, OPTION_LETTERS, subjectPillClass } from '../../utils/format.js';
import './ExamScreen.css';

export function ExamScreen() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const { recordSubmittedAttempt, showToast } = useAppStore();

  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState({});
  const [visited, setVisited] = useState(new Set());
  const [remainingSec, setRemainingSec] = useState(0);
  const [showSubmitDlg, setShowSubmitDlg] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  const submittingRef = useRef(false);
  const questionStartRef = useRef(Date.now());
  const sessionKey = `neetbooster-exam-ui-${attemptId}`;

  // Load persisted attempt from IndexedDB (never loses progress on refresh)
  useEffect(() => {
    let active = true;
    (async () => {
      const rec = await db.testAttempts.get(attemptId);
      if (!active) return;
      if (!rec) {
        setLoading(false);
        return;
      }
      if (rec.status === 'submitted') {
        navigate(`/results/${attemptId}`, { replace: true });
        return;
      }
      setAttempt(rec);
      setResponses(rec.responses || {});
      const vis = new Set(rec.visited || []);
      let startIdx = rec.currentIndex || 0;
      try {
        const ui = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
        if (ui && Number.isInteger(ui.currentIndex)) startIdx = ui.currentIndex;
      } catch {
        // ignore
      }
      startIdx = Math.max(0, Math.min((rec.snapshots?.length || 1) - 1, startIdx));
      if (rec.snapshots?.[startIdx]) vis.add(rec.snapshots[startIdx].id);
      setVisited(vis);
      setCurrentIndex(startIdx);
      setRemainingSec(Math.max(0, Math.ceil((rec.endTimeMs - Date.now()) / 1000)));
      questionStartRef.current = Date.now();
      setLoading(false);
    })();
    return () => { active = false; };
  }, [attemptId, navigate, sessionKey]);

  const persistAttemptState = useCallback(async (nextResponses, nextVisited, nextIdx) => {
    if (!attemptId) return;
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify({ currentIndex: nextIdx }));
    } catch {
      // ignore
    }
    const existing = await db.testAttempts.get(attemptId);
    if (!existing || existing.status === 'submitted') return;
    await db.testAttempts.put({
      ...existing,
      responses: nextResponses,
      visited: [...nextVisited],
      currentIndex: nextIdx,
    });
  }, [attemptId, sessionKey]);

  const flushCurrentQuestionTime = useCallback((baseResponses) => {
    if (!attempt?.snapshots?.[currentIndex]) return baseResponses;
    const qid = attempt.snapshots[currentIndex].id;
    const delta = Math.max(0, Math.round((Date.now() - questionStartRef.current) / 1000));
    questionStartRef.current = Date.now();
    if (delta <= 0) return baseResponses;
    const prev = baseResponses[qid] || { selectedOptionIndex: null, markedForReview: false, timeSpentSec: 0, changeCount: 0 };
    return {
      ...baseResponses,
      [qid]: { ...prev, timeSpentSec: (prev.timeSpentSec || 0) + delta },
    };
  }, [attempt, currentIndex]);

  const handleSubmit = useCallback(async (auto = false) => {
    if (submittingRef.current || !attempt) return;
    submittingRef.current = true;
    const finalResponses = flushCurrentQuestionTime(responses);
    const result = scoreAttempt(attempt.snapshots, finalResponses, attempt.marking);
    await recordSubmittedAttempt(
      { ...attempt, responses: finalResponses, visited: [...visited], currentIndex },
      result,
    );
    try {
      sessionStorage.removeItem(sessionKey);
    } catch {
      // ignore
    }
    showToast(auto ? 'Time expired — test auto-submitted.' : 'Test submitted! Viewing analysis.', 4000);
    navigate(`/results/${attempt.id}`, { replace: true });
  }, [attempt, responses, visited, currentIndex, flushCurrentQuestionTime, recordSubmittedAttempt, navigate, sessionKey, showToast]);

  // Countdown anchored strictly to absolute endTimeMs (refresh-safe!)
  useEffect(() => {
    if (!attempt) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((attempt.endTimeMs - Date.now()) / 1000));
      setRemainingSec(rem);
      if (rem <= 0) {
        handleSubmit(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [attempt, handleSubmit]);

  const goToIndex = useCallback((idx) => {
    if (!attempt) return;
    const clamped = Math.max(0, Math.min(attempt.snapshots.length - 1, idx));
    const updatedResp = flushCurrentQuestionTime(responses);
    const nextVis = new Set(visited);
    nextVis.add(attempt.snapshots[clamped].id);
    setResponses(updatedResp);
    setVisited(nextVis);
    setCurrentIndex(clamped);
    setMobilePaletteOpen(false);
    persistAttemptState(updatedResp, nextVis, clamped);
  }, [attempt, responses, visited, flushCurrentQuestionTime, persistAttemptState]);

  const currentQ = attempt?.snapshots?.[currentIndex];
  const currentResp = currentQ ? (responses[currentQ.id] || { selectedOptionIndex: null, markedForReview: false, timeSpentSec: 0, changeCount: 0 }) : null;

  const selectOption = useCallback((optIdx) => {
    if (!currentQ) return;
    const prev = responses[currentQ.id] || { selectedOptionIndex: null, markedForReview: false, timeSpentSec: 0, changeCount: 0 };
    const changed = prev.selectedOptionIndex !== null && prev.selectedOptionIndex !== optIdx;
    const nextResponses = {
      ...responses,
      [currentQ.id]: {
        ...prev,
        selectedOptionIndex: optIdx,
        changeCount: (prev.changeCount || 0) + (changed ? 1 : 0),
      },
    };
    setResponses(nextResponses);
    persistAttemptState(nextResponses, visited, currentIndex);
  }, [currentQ, responses, visited, currentIndex, persistAttemptState]);

  const clearResponse = useCallback(() => {
    if (!currentQ) return;
    const prev = responses[currentQ.id] || { selectedOptionIndex: null, markedForReview: false, timeSpentSec: 0, changeCount: 0 };
    const nextResponses = {
      ...responses,
      [currentQ.id]: { ...prev, selectedOptionIndex: null },
    };
    setResponses(nextResponses);
    persistAttemptState(nextResponses, visited, currentIndex);
  }, [currentQ, responses, visited, currentIndex, persistAttemptState]);

  const toggleMarkReview = useCallback(() => {
    if (!currentQ) return;
    const prev = responses[currentQ.id] || { selectedOptionIndex: null, markedForReview: false, timeSpentSec: 0, changeCount: 0 };
    const nextResponses = {
      ...responses,
      [currentQ.id]: { ...prev, markedForReview: !prev.markedForReview },
    };
    setResponses(nextResponses);
    persistAttemptState(nextResponses, visited, currentIndex);
  }, [currentQ, responses, visited, currentIndex, persistAttemptState]);

  // Keyboard shortcuts for desktop speed
  useEffect(() => {
    if (!attempt || showSubmitDlg) return;
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === '1' || e.key === 'a' || e.key === 'A') selectOption(0);
      else if (e.key === '2' || e.key === 'b' || e.key === 'B') selectOption(1);
      else if (e.key === '3' || e.key === 'c' || e.key === 'C') selectOption(2);
      else if (e.key === '4' || e.key === 'd' || e.key === 'D') selectOption(3);
      else if (e.key === 'ArrowRight') goToIndex(currentIndex + 1);
      else if (e.key === 'ArrowLeft') goToIndex(currentIndex - 1);
      else if (e.key === 'm' || e.key === 'M') toggleMarkReview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [attempt, showSubmitDlg, currentIndex, selectOption, goToIndex, toggleMarkReview]);

  const paletteCounts = useMemo(() => {
    if (!attempt) return { answered: 0, notAnswered: 0, review: 0, answeredReview: 0, notVisited: 0 };
    let answered = 0, notAnswered = 0, review = 0, answeredReview = 0, notVisited = 0;
    for (const snap of attempt.snapshots) {
      const r = responses[snap.id];
      const hasAns = r && Number.isInteger(r.selectedOptionIndex);
      const isRev = Boolean(r?.markedForReview);
      const isVis = visited.has(snap.id);
      if (hasAns && isRev) answeredReview++;
      else if (isRev) review++;
      else if (hasAns) answered++;
      else if (isVis) notAnswered++;
      else notVisited++;
    }
    return { answered, notAnswered, review, answeredReview, notVisited };
  }, [attempt, responses, visited]);

  if (loading) {
    return (
      <div className="page-wrap empty-state">
        <p>Loading exam session…</p>
      </div>
    );
  }

  if (!attempt || !currentQ) {
    return (
      <div className="page-wrap empty-state">
        <h1>Test session not found</h1>
        <p>This test may have been removed or cleared from browser storage.</p>
        <Link to="/test-builder" className="btn btn-primary">Create a New Test</Link>
      </div>
    );
  }

  const getPaletteStatusClass = (snap, idx) => {
    const r = responses[snap.id];
    const hasAns = r && Number.isInteger(r.selectedOptionIndex);
    const isRev = Boolean(r?.markedForReview);
    const isVis = visited.has(snap.id);
    const cls = ['palette-btn'];
    if (idx === currentIndex) cls.push('current');
    if (hasAns && isRev) cls.push('answered-review');
    else if (isRev) cls.push('review');
    else if (hasAns) cls.push('answered');
    else if (isVis) cls.push('not-answered');
    return cls.join(' ');
  };

  return (
    <div className="exam-shell">
      <header className="exam-topbar">
        <div className="exam-topbar-meta">
          <div className="exam-topbar-title">{attempt.title}</div>
          <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }} className="tnum">
            Q {currentIndex + 1} of {attempt.snapshots.length} · +{attempt.marking.positive} / −{attempt.marking.negative}
          </div>
        </div>

        <div className="exam-topbar-actions">
          <div className={`exam-timer${remainingSec <= 300 ? ' urgent' : ''}`} role="timer" aria-live="off" aria-label={`Time remaining ${formatClock(remainingSec)}`}>
            <Clock size={15} aria-hidden="true" />
            <span>{formatClock(remainingSec)}</span>
          </div>
          <div className="row-wrap" style={{ gap: '0.35rem' }}>
            <button
              type="button"
              className="btn btn-soft btn-sm palette-toggle-mobile"
              style={{ minBlockSize: 38 }}
              onClick={() => setMobilePaletteOpen((v) => !v)}
              aria-label="Toggle question palette"
              aria-expanded={mobilePaletteOpen}
            >
              <Grid2x2 size={16} aria-hidden="true" />
              <span>Palette</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ minBlockSize: 38 }}
              onClick={() => setShowSubmitDlg(true)}
            >
              <Send size={14} aria-hidden="true" />
              <span>Submit</span>
            </button>
          </div>
        </div>
      </header>

      <div className="exam-body">
        <main className="exam-question-pane">
          <div className="row-between">
            <div className="row-wrap">
              <span className={`pill ${subjectPillClass(currentQ.subject)}`}>{currentQ.subject}</span>
              <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{currentQ.chapter}</span>
              {currentQ.source?.year && (
                <span className="pill tnum">{currentQ.source.exam} {currentQ.source.year}</span>
              )}
            </div>
            {currentResp?.markedForReview && (
              <span className="pill pill-review">
                <Flag size={12} aria-hidden="true" />
                <span>Marked for review</span>
              </span>
            )}
          </div>

          <h1 style={{ fontSize: 'clamp(1.06rem, 0.98rem + 0.35vw, 1.2rem)', fontWeight: 500, lineHeight: 1.65 }}>
            <span className="tnum" style={{ color: 'var(--ink-muted)', marginInlineEnd: '0.5rem' }}>
              {currentIndex + 1}.
            </span>
            <MathText text={currentQ.text} />
          </h1>

          {currentQ.image && (
            <img src={currentQ.image} alt="Question diagram" style={{ maxInlineSize: '100%', borderRadius: 'var(--radius-md)' }} />
          )}

          <div role="radiogroup" aria-label="Answer options" className="exam-options">
            {currentQ.options.map((opt, idx) => {
              const selected = currentResp?.selectedOptionIndex === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className="exam-option"
                  onClick={() => selectOption(idx)}
                >
                  <span className="exam-option-key">{OPTION_LETTERS[idx]}</span>
                  <span style={{ flex: 1, lineHeight: 1.5, paddingBlockStart: '0.15rem' }}>
                    <MathText text={opt} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="exam-controls">
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-soft"
                onClick={toggleMarkReview}
                aria-pressed={Boolean(currentResp?.markedForReview)}
              >
                <Flag size={15} aria-hidden="true" />
                <span>{currentResp?.markedForReview ? 'Unmark Review' : 'Mark for Review'}</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={clearResponse}
                disabled={currentResp?.selectedOptionIndex === null || currentResp?.selectedOptionIndex === undefined}
              >
                <Eraser size={15} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>

            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-outline"
                disabled={currentIndex === 0}
                onClick={() => goToIndex(currentIndex - 1)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                <span>Previous</span>
              </button>
              {currentIndex < attempt.snapshots.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => goToIndex(currentIndex + 1)}
                >
                  <span>Save &amp; Next</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowSubmitDlg(true)}
                >
                  <Send size={15} aria-hidden="true" />
                  <span>Review &amp; Submit</span>
                </button>
              )}
            </div>
          </div>

          <p style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
            Auto-saved locally after every action. Shortcuts: 1–4 / A–D select · ← / → navigate · M mark for review.
          </p>
        </main>

        {/* Dim backdrop for mobile palette drawer */}
        <div
          className={`exam-palette-backdrop${mobilePaletteOpen ? ' open' : ''}`}
          aria-hidden="true"
          onClick={() => setMobilePaletteOpen(false)}
        />

        {/* Right: Question navigation palette */}
        <aside className={`exam-palette-pane${mobilePaletteOpen ? ' mobile-open' : ''}`} aria-label="Question palette">
          <div className="row-between">
            <h2 style={{ fontSize: '0.96rem' }}>Question Palette</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm palette-toggle-mobile"
              onClick={() => setMobilePaletteOpen(false)}
              aria-label="Close palette"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="palette-legend tnum">
            <span><span className="palette-dot" style={{ background: 'var(--ok-soft)', border: '1px solid var(--ok)' }} />Answered ({paletteCounts.answered})</span>
            <span><span className="palette-dot" style={{ background: 'var(--warn-soft)', border: '1px solid var(--warn)' }} />Not answered ({paletteCounts.notAnswered})</span>
            <span><span className="palette-dot" style={{ background: 'var(--review-soft)', border: '1px solid var(--review)' }} />Review ({paletteCounts.review})</span>
            <span><span className="palette-dot" style={{ background: 'var(--accent-soft)', border: '1px solid var(--review)' }} />Ans + Rev ({paletteCounts.answeredReview})</span>
            <span><span className="palette-dot" style={{ background: 'var(--bg-canvas)', border: '1px solid var(--hairline)' }} />Not visited ({paletteCounts.notVisited})</span>
          </div>

          <div className="palette-grid">
            {attempt.snapshots.map((snap, idx) => (
              <button
                key={snap.id}
                type="button"
                className={getPaletteStatusClass(snap, idx)}
                aria-label={`Question ${idx + 1}`}
                aria-current={idx === currentIndex ? 'true' : undefined}
                onClick={() => goToIndex(idx)}
              >
                {idx + 1}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-soft"
            style={{ marginBlockStart: 'auto' }}
            onClick={() => navigate('/')}
          >
            Save &amp; Exit to Dashboard
          </button>
        </aside>
      </div>

      <ConfirmDialog
        open={showSubmitDlg}
        title="Submit test now?"
        description="Once submitted, your answers will be scored and saved to your performance history."
        confirmLabel="Submit Test"
        cancelLabel="Continue Exam"
        onConfirm={() => handleSubmit(false)}
        onCancel={() => setShowSubmitDlg(false)}
      >
        <div className="tonal-band tnum" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', textAlign: 'center', fontSize: '0.86rem' }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: '1.2rem', color: 'var(--ok)' }}>
              {paletteCounts.answered + paletteCounts.answeredReview}
            </div>
            <div style={{ color: 'var(--ink-muted)' }}>Answered</div>
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: '1.2rem', color: 'var(--warn)' }}>
              {attempt.snapshots.length - (paletteCounts.answered + paletteCounts.answeredReview)}
            </div>
            <div style={{ color: 'var(--ink-muted)' }}>Unanswered</div>
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: '1.2rem', color: 'var(--review)' }}>
              {paletteCounts.review + paletteCounts.answeredReview}
            </div>
            <div style={{ color: 'var(--ink-muted)' }}>Marked</div>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
