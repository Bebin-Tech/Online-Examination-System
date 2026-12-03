import { createBrowserRouter, Link, Navigate, useRouteError } from 'react-router-dom';
import { SessionBoundary, Protected, StudentOnly, AdminOnly } from './SessionBoundary';
import { Layout } from '../components/Layout';
import { Alert, Loading } from '../components/UI';
import { Landing } from '../pages/Landing';
import { AuthPage } from '../pages/Auth';

const page = (load, name) => async () => ({ Component: (await load())[name] });

function RouteError() {
  const error = useRouteError();
  return (
    <main className="container py-12">
      <h1>{error?.status === 404 ? 'Page not found' : 'This page could not be displayed'}</h1>
      <Alert tone="info">
        {error?.status === 404
          ? 'Check the address or return to your workspace.'
          : 'Reload this page to try again. Saved examination answers remain on the server.'}
      </Alert>
      <Link className="btn btn-primary" to="/">
        Campus home
      </Link>
    </main>
  );
}
export function makeRouter() {
  return createBrowserRouter(
    [
      {
        element: <SessionBoundary />,
        HydrateFallback: Loading,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <Landing /> },
          ...[
            ['login', 'login'],
            ['register', 'register'],
            ['forgot-password', 'forgot'],
            ['reset-password', 'reset'],
          ].map(([path, mode]) => ({ path, element: <AuthPage key={mode} mode={mode} /> })),
          {
            element: <Protected />,
            children: [
              {
                element: <Layout />,
                children: [
                  { path: '/account', lazy: page(() => import('../pages/Profile'), 'Profile') },
                  {
                    element: <AdminOnly />,
                    children: [
                      {
                        path: '/admin',
                        lazy: page(() => import('../pages/admin/Dashboard'), 'AdminDashboard'),
                      },
                      {
                        path: '/admin/exams',
                        lazy: page(() => import('../pages/admin/Exams'), 'AdminExams'),
                      },
                      {
                        path: '/admin/exams/new',
                        lazy: page(() => import('../pages/admin/Exams'), 'AdminExamEditor'),
                      },
                      {
                        path: '/admin/exams/:id/edit',
                        lazy: page(() => import('../pages/admin/Exams'), 'AdminExamEditor'),
                      },
                      {
                        path: '/admin/questions',
                        lazy: page(() => import('../pages/admin/Questions'), 'AdminQuestions'),
                      },
                      {
                        path: '/admin/questions/new',
                        lazy: page(() => import('../pages/admin/Questions'), 'AdminQuestionEditor'),
                      },
                      {
                        path: '/admin/questions/:id/edit',
                        lazy: page(() => import('../pages/admin/Questions'), 'AdminQuestionEditor'),
                      },
                      {
                        path: '/admin/questions/import',
                        lazy: page(() => import('../pages/admin/Import'), 'AdminImport'),
                      },
                      {
                        path: '/admin/results',
                        lazy: page(() => import('../pages/admin/Results'), 'AdminResults'),
                      },
                      {
                        path: '/admin/results/:id',
                        lazy: page(() => import('../pages/admin/Results'), 'AdminResultReview'),
                      },
                      {
                        path: '/admin/students',
                        lazy: page(() => import('../pages/admin/Students'), 'AdminStudents'),
                      },
                    ],
                  },
                  {
                    element: <StudentOnly />,
                    children: [
                      {
                        path: '/dashboard',
                        lazy: page(() => import('../pages/Dashboard'), 'Dashboard'),
                      },
                      { path: '/exams', lazy: page(() => import('../pages/Exams'), 'Exams') },
                      {
                        path: '/exams/:id',
                        lazy: page(() => import('../pages/Exams'), 'ExamDetails'),
                      },
                      {
                        path: '/attempts/:id',
                        lazy: page(() => import('../pages/ExamRoom'), 'ExamRoom'),
                      },
                      {
                        path: '/attempts/:id/result',
                        lazy: page(() => import('../pages/Results'), 'ResultDetails'),
                      },
                      { path: '/results', lazy: page(() => import('../pages/Results'), 'Results') },
                      { path: '/profile', lazy: page(() => import('../pages/Profile'), 'Profile') },
                    ],
                  },
                ],
              },
            ],
          },
          { path: '/home', element: <Navigate to="/dashboard" replace /> },
          { path: '*', element: <RouteError /> },
        ],
      },
    ],
    // This SPA never consumes window.__staticRouterHydrationData or serialized SSR errors.
    { hydrationData: {} },
  );
}
