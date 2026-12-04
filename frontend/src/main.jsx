import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { makeRouter } from './routes/router';
import { Toaster } from './components/ui/index.js';
import { ThemeProvider } from './components/shared/ThemeProvider';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './styles.css';
import './styles/tokens.css';
import './styles/components.css';
import './styles/showcase.css';
import './styles/portal.css';
import './styles/student.css';
import './styles/exam.css';
import './styles/admin.css';
import './styles/polish.css';

// Bound initial URL work before routing. All programmatic destinations are fixed local routes.
const root = ReactDOM.createRoot(document.getElementById('root'));
if (location.pathname.length > 2048 || /[\\\u0000-\u001f]/.test(location.pathname)) {
  root.render(
    <main className="container py-12">
      <h1>Invalid address</h1>
      <a href="/">Return to campus home</a>
    </main>,
  );
} else {
  startApp();
}
async function startApp() {
  const preview = import.meta.env.DEV && import.meta.env.VITE_STUDENT_PREVIEW === 'true';
  if (preview) {
    const { installStudentPreview } = await import('./features/student/preview');
    installStudentPreview();
    if (import.meta.env.VITE_ADMIN_PREVIEW === 'true') {
      const { installAdminPreview } = await import('./features/admin/preview');
      installAdminPreview();
    }
    if (import.meta.env.VITE_EXAM_PREVIEW === 'true') {
      const { installExamPreview } = await import('./features/exam/preview');
      installExamPreview();
    }
  }
  const router = makeRouter();
  root.render(
    <React.StrictMode>
      <ThemeProvider>
        {preview && (
          <div className="student-preview-banner" role="status">
            {import.meta.env.VITE_ADMIN_PREVIEW === 'true'
              ? 'Sample administrator workspace · Records are illustrative. Changes are not saved.'
              : import.meta.env.VITE_EXAM_PREVIEW === 'true'
                ? 'Sample examination · Answers stay in this preview tab. No live requests are sent.'
                : 'Sample workspace · All student records are illustrative. Changes are not saved.'}
          </div>
        )}
        <RouterProvider router={router} />
        <Toaster />
      </ThemeProvider>
    </React.StrictMode>,
  );
}
