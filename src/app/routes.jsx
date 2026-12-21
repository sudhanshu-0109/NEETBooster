import { Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.jsx';
import { Dashboard } from '../pages/Dashboard/Dashboard.jsx';
import { QuestionBank } from '../pages/QuestionBank/QuestionBank.jsx';
import { TestBuilder } from '../pages/TestBuilder/TestBuilder.jsx';
import { ExamScreen } from '../pages/Exam/ExamScreen.jsx';
import { ResultPage } from '../pages/Results/ResultPage.jsx';
import { Analytics } from '../pages/Analytics/Analytics.jsx';
import { Notebook } from '../pages/Notebook/Notebook.jsx';
import { Revision } from '../pages/Revision/Revision.jsx';
import { Tracker } from '../pages/Tracker/Tracker.jsx';
import { Settings } from '../pages/Settings/Settings.jsx';

export function AppRoutes() {
  return (
    <Routes>
      {/* Full-screen distraction-free CBT Exam route */}
      <Route path="/exam/:attemptId" element={<ExamScreen />} />

      {/* Main app shell routes */}
      <Route
        path="/*"
        element={
          <AppShell>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/questions" element={<QuestionBank />} />
              <Route path="/test-builder" element={<TestBuilder />} />
              <Route path="/results/:attemptId" element={<ResultPage />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/notebook" element={<Notebook />} />
              <Route path="/revision" element={<Revision />} />
              <Route path="/tracker" element={<Tracker />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Dashboard />} />
            </Routes>
          </AppShell>
        }
      />
    </Routes>
  );
}
