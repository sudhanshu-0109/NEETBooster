import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, beforeEach, vi } from 'vitest';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: vi.fn(),
  }),
}));
import { WelcomeNameScreen } from '../../src/components/common/WelcomeNameScreen.jsx';
import { AppShell } from '../../src/components/layout/AppShell.jsx';
import { Dashboard } from '../../src/pages/Dashboard/Dashboard.jsx';
import { QuestionBank } from '../../src/pages/QuestionBank/QuestionBank.jsx';
import { TestBuilder } from '../../src/pages/TestBuilder/TestBuilder.jsx';
import { Tracker } from '../../src/pages/Tracker/Tracker.jsx';
import { Settings } from '../../src/pages/Settings/Settings.jsx';
import { useAppStore } from '../../src/store/useAppStore.js';

const mockQuestions = [
  {
    id: 'NEET_2026_BOT_001',
    subject: 'Botany',
    subjects: ['Botany'],
    chapter: 'Plant Growth and Development',
    topic: 'PGRs',
    question: {
      text: 'Which plant growth regulator promotes nutrient mobilisation?',
      image: null,
      options: ['Auxin', 'Kinetin', 'ABA', 'Ethylene'],
    },
    answer: {
      correctOptionIndex: 1,
      explanation: 'Kinetin delays senescence and promotes nutrient mobilisation.',
      explanationMethod: 'source_pdf',
    },
    source: { type: 'PYQ', exam: 'NEET', year: 2026, reference: 'NEET 2026 Q.115' },
    difficulty: { base: 'Easy', method: 'estimated', confidence: 'low' },
    status: { verified: true, answerVerified: true, inCurrentSyllabus: true, needsReview: false },
  },
  {
    id: 'NEET_2025_PHY_001',
    subject: 'Physics',
    subjects: ['Physics'],
    chapter: 'Kinematics',
    topic: 'Projectile Motion',
    question: {
      text: 'At maximum height of a projectile, vertical velocity is:',
      image: null,
      options: ['Maximum', 'Zero', 'Constant non-zero', 'Infinite'],
    },
    answer: {
      correctOptionIndex: 1,
      explanation: 'Vertical component vanishes at the highest point.',
      explanationMethod: 'source_pdf',
    },
    source: { type: 'PYQ', exam: 'NEET', year: 2025, reference: 'NEET 2025 Q.1' },
    difficulty: { base: 'Easy', method: 'estimated', confidence: 'low' },
    status: { verified: true, answerVerified: true, inCurrentSyllabus: true, needsReview: false },
  },
];

beforeEach(() => {
  useAppStore.setState({
    initialized: true,
    questions: mockQuestions,
    chapters: [
      { id: 'bot-11', subjectId: 'Botany', name: 'Plant Growth and Development', classLevel: 11, section: 'Plant Physiology', inCurrentSyllabus: true, topics: ['Auxin', 'Kinetin'] },
      { id: 'phy-02', subjectId: 'Physics', name: 'Kinematics', classLevel: 11, section: 'Mechanics', inCurrentSyllabus: true, topics: ['Projectile motion'] },
    ],
    testAttempts: [],
    answers: [],
    bookmarks: [],
    notebooks: [],
    revisionSchedule: [],
    dailyActivity: [],
    testConfigurations: [],
    chapterProgress: {},
    syllabusMeta: { title: 'NEET UG 2027 Provisional Syllabus', officialNote: 'Official NMC/NTA baseline.', officialReferences: [] },
    prefs: { userName: 'Student', targetLabel: 'NEET 2027', onboarded: true, dailyTarget: 45, positiveMarks: 4, negativeMarks: 1 },
  });
  useAppStore.getState().reloadDerived();
});

describe('Core pages render real local data cleanly', () => {
  it('renders Dashboard with exact empty-state messaging and local bank count', () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );
    expect(screen.getByText('NEET Question Banks')).toBeInTheDocument();
    expect(screen.getByText(/No submitted tests yet/i)).toBeInTheDocument();
    expect(screen.getByText(/1 verified PYQs/i)).toBeInTheDocument();
  });

  it('renders QuestionBank items with provenance & estimated difficulty labels', () => {
    render(
      <MemoryRouter>
        <QuestionBank />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Which plant growth regulator/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Estimated/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/NEET 2026/)).toBeInTheDocument();
  });

  it('renders TestBuilder with honest available count warning (no silent duplication)', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TestBuilder />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Botany Diagram/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Zoology Diagram/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Only 2 unique questions match/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Test \(2 Qs\)/i })).toBeInTheDocument();
  });

  it('renders Syllabus Tracker with chapter counts', () => {
    render(
      <MemoryRouter>
        <Tracker />
      </MemoryRouter>,
    );
    expect(screen.getByText('Kinematics')).toBeInTheDocument();
    expect(screen.getByText('1 Qs')).toBeInTheDocument();
  });

  it('allows changing the user display name and goal label from Settings', () => {
    render(
      <MemoryRouter>
        <AppShell>
          <Settings />
        </AppShell>
      </MemoryRouter>,
    );
    const nameInput = screen.getByLabelText(/Display name/i);
    fireEvent.change(nameInput, { target: { value: 'Aarav' } });
    const goalInput = screen.getByLabelText(/Goal \/ Exam label/i);
    fireEvent.change(goalInput, { target: { value: 'AIIMS Target' } });
    expect(screen.getByText('Aarav')).toBeInTheDocument();
    expect(screen.getByText('AIIMS Target')).toBeInTheDocument();
  });

  it('prompts for user name on first launch and saves it', () => {
    useAppStore.setState({
      prefs: { userName: '', targetLabel: 'NEET 2027', onboarded: false, dailyTarget: 45, positiveMarks: 4, negativeMarks: 1 },
    });
    render(<WelcomeNameScreen />);
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/enter your name/i);

    fireEvent.change(screen.getByLabelText(/Your name/i), { target: { value: 'Rohan' } });
    fireEvent.change(screen.getByLabelText(/Target exam/i), { target: { value: 'NEET 2028' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(useAppStore.getState().prefs.onboarded).toBe(true);
    expect(useAppStore.getState().prefs.userName).toBe('Rohan');
    expect(useAppStore.getState().prefs.targetLabel).toBe('NEET 2028');
  });

  it('shows Botany Diagram and Zoology Diagram sections with chapter selection and no Class 11/12 screen', () => {
    useAppStore.setState({
      questions: [
        ...mockQuestions,
        {
          id: 'DIAG_BOT_1',
          subject: 'Botany',
          subjects: ['Botany'],
          diagramSection: 'Botany Diagram',
          chapter: 'Anatomy of Flowering Plants',
          topic: 'Stomata',
          question: { text: 'Label the bean-shaped guard cell diagram', image: '/data/diagrams/ch01/p01_fig1.webp', options: ['A', 'B', 'C', 'D'] },
          answer: { correctOptionIndex: 1, explanation: '', explanationMethod: 'answer_key_only' },
          source: { type: 'Practice', exam: 'NEET Diagram Worksheet', year: null, reference: 'Anatomy Set - 1 Q1' },
          difficulty: { base: 'Medium', method: 'estimated', confidence: 'low' },
          status: { verified: false, answerVerified: true, inCurrentSyllabus: true, needsReview: false },
        },
      ],
    });
    useAppStore.getState().reloadDerived();

    render(
      <MemoryRouter initialEntries={['/test-builder?subject=Botany+Diagram']}>
        <Routes>
          <Route path="/test-builder" element={<TestBuilder />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Botany Diagram/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Zoology Diagram/i })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Anatomy of Flowering Plants')).toBeInTheDocument();
    expect(screen.queryByText(/Class 11/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Class 12/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Test \(1 Qs\)/i })).toBeInTheDocument();
  });
});
