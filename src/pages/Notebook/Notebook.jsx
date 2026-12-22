import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Play, Save, Trash2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';
import { MathText, QuestionStem } from '../../components/common/MathText.jsx';
import { DiagramFigure } from '../../components/common/DiagramFigure.jsx';
import { OPTION_LETTERS, subjectPillClass } from '../../utils/format.js';

export function Notebook() {
  const {
    questions,
    bookmarks,
    notebooks,
    toggleBookmark,
    saveNotebookEntry,
    deleteNotebookEntry,
  } = useAppStore();

  const [tab, setTab] = useState('mistakes');
  const [editingId, setEditingId] = useState(null);
  const [draftNote, setDraftNote] = useState('');

  const qMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);

  const mistakeItems = notebooks.filter((n) => n.type === 'mistake');
  const importantItems = notebooks.filter((n) => n.type === 'important' || n.type === 'note');
  const bookmarkQuestions = bookmarks.map((b) => ({ entry: b, q: qMap.get(b.questionId) })).filter((x) => x.q);

  const startEdit = (entry) => {
    setEditingId(entry.id);
    setDraftNote(entry.note || '');
  };

  const commitEdit = async (entry) => {
    await saveNotebookEntry({
      questionId: entry.questionId,
      type: entry.type,
      subject: entry.subject,
      chapter: entry.chapter,
      note: draftNote,
    });
    setEditingId(null);
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Personal Notes &amp; Mistakes</span>
          <h1>My Notebook</h1>
          <p className="page-subtitle">
            Notes and bookmarks are stored separately from the question bank, so dataset updates never overwrite your reflections.
          </p>
        </div>
        <Link to="/test-builder?preset=bookmarked" className="btn btn-primary">
          <Play size={15} aria-hidden="true" />
          <span>Test Bookmarks</span>
        </Link>
      </header>

      <div role="tablist" aria-label="Notebook sections" className="tab-row">
        <button type="button" role="tab" aria-selected={tab === 'mistakes'} className="tab-btn" onClick={() => setTab('mistakes')}>
          Mistakes ({mistakeItems.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'bookmarks'} className="tab-btn" onClick={() => setTab('bookmarks')}>
          Bookmarks ({bookmarkQuestions.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'important'} className="tab-btn" onClick={() => setTab('important')}>
          Important Notes ({importantItems.length})
        </button>
      </div>

      {tab === 'bookmarks' ? (
        bookmarkQuestions.length === 0 ? (
          <div className="tonal-band empty-state">
            <Bookmark size={24} style={{ color: 'var(--ink-muted)' }} aria-hidden="true" />
            <p>No bookmarked questions yet. Bookmark tricky questions from the Question Bank or Result Review.</p>
            <Link to="/questions" className="btn btn-soft btn-sm">Browse Question Bank</Link>
          </div>
        ) : (
          <ul className="hairline-list">
            {bookmarkQuestions.map(({ q }) => (
              <li key={q.id} style={{ paddingBlock: '1.1rem' }} className="stack-3">
                <div className="row-between">
                  <div className="row-wrap">
                    <span className={`pill ${subjectPillClass(q.subject)}`}>{q.subject}</span>
                    <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{q.chapter}</span>
                    {q.source?.year && <span className="pill tnum">{q.source.exam} {q.source.year}</span>}
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleBookmark(q)}>
                    Remove
                  </button>
                </div>
                <div className="question-stem"><QuestionStem text={q.question?.text} /></div>
                <DiagramFigure image={q.question?.image} images={q.question?.images} alt={`${q.subject} — ${q.chapter} diagram`} />
                <div style={{ fontSize: '0.86rem', color: 'var(--ok)', fontWeight: 500 }}>
                  Correct: ({OPTION_LETTERS[q.answer?.correctOptionIndex]}) <MathText text={q.question?.options?.[q.answer?.correctOptionIndex]} />
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        (() => {
          const list = tab === 'mistakes' ? mistakeItems : importantItems;
          if (list.length === 0) {
            return (
              <div className="tonal-band empty-state">
                <p>No {tab === 'mistakes' ? 'mistake entries' : 'important notes'} yet. Add questions from your exam results or the Question Bank.</p>
              </div>
            );
          }
          return (
            <ul className="hairline-list">
              {list.map((entry) => {
                const q = qMap.get(entry.questionId);
                const isEditing = editingId === entry.id;
                return (
                  <li key={entry.id} style={{ paddingBlock: '1.15rem' }} className="stack-3">
                    <div className="row-between">
                      <div className="row-wrap">
                        <span className={`pill ${subjectPillClass(entry.subject)}`}>{entry.subject}</span>
                        <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{entry.chapter}</span>
                        {q?.source?.year && <span className="pill tnum">{q.source.exam} {q.source.year}</span>}
                      </div>
                      <div className="row-wrap">
                        {!isEditing && (
                          <button type="button" className="btn btn-soft btn-sm" onClick={() => startEdit(entry)}>
                            Edit note
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-label="Delete notebook entry"
                          onClick={() => deleteNotebookEntry(entry.id)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {q && (
                      <>
                        <div className="question-stem"><QuestionStem text={q.question?.text} /></div>
                <DiagramFigure image={q.question?.image} images={q.question?.images} alt={`${q.subject} — ${q.chapter} diagram`} />
                        <div style={{ fontSize: '0.86rem', color: 'var(--ok)', fontWeight: 500 }}>
                          Correct: ({OPTION_LETTERS[q.answer?.correctOptionIndex]}) <MathText text={q.question?.options?.[q.answer?.correctOptionIndex]} />
                        </div>
                      </>
                    )}

                    {isEditing ? (
                      <div className="stack-2">
                        <label htmlFor={`note-${entry.id}`} className="visually-hidden">Personal note</label>
                        <textarea
                          id={`note-${entry.id}`}
                          className="textarea"
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          placeholder="Write why you missed this, the NCERT line, or key formula…"
                        />
                        <div className="row-wrap">
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => commitEdit(entry)}>
                            <Save size={14} aria-hidden="true" />
                            <span>Save note</span>
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : entry.note ? (
                      <div className="tonal-band" style={{ fontSize: '0.9rem' }}>{entry.note}</div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          );
        })()
      )}
    </div>
  );
}
