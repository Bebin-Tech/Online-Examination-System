import { createBrowserRouter, Navigate } from 'react-router-dom';
import { SessionBoundary, Protected, StudentOnly, AdminOnly } from './SessionBoundary';
import { Loading } from '../components/UI';
import { PublicLayout } from '../layouts/PublicLayout';
import { RouteError, StatusPage } from '../pages/StatusPage';

const page = (load, name) => async () => ({ Component: (await load())[name] });
const authPage = (mode) => async () => {
  const { AuthPage } = await import('../pages/Auth');
  return { Component: () => <AuthPage key={mode} mode={mode} /> };
};

export function makeRouter() {
  return createBrowserRouter(
    [
      ...(import.meta.env.DEV
        ? [
            {
              path: '/design-system',
              HydrateFallback: Loading,
              lazy: page(() => import('../pages/DesignSystem'), 'DesignSystem'),
            },
          ]
        : []),
      {
        element: <SessionBoundary />,
        HydrateFallback: Loading,
        errorElement: <RouteError />,
        children: [
          {
            element: <PublicLayout />,
            children: [{ path: '/', lazy: page(() => import('../pages/Landing'), 'Landing') }],
          },
          { path: '/403', element: <StatusPage status={403} /> },
          ...[
            ['login', 'login'],
            ['register', 'register'],
            ['forgot-password', 'forgot'],
            ['reset-password', 'reset'],
          ].map(([path, mode]) => ({ path, lazy: authPage(mode) })),
          {
            element: <Protected />,
            children: [
              {
                lazy: page(() => import('../components/Layout'), 'Layout'),
                children: [
                  { path: '/account', lazy: page(() => import('../pages/Profile'), 'Profile') },
                  {
                    element: <AdminOnly />,
                    children: [
                      {
                        path: '/admin/analytics',
                        lazy: page(() => import('../pages/admin/Insights'), 'AdminAnalytics'),
                      },
                      {
                        path: '/admin/audit-logs',
                        lazy: page(() => import('../pages/admin/Insights'), 'AdminAuditLog'),
                      },
                      {
                        path: '/admin/settings',
                        lazy: page(() => import('../pages/Profile'), 'Profile'),
                      },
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
                      {
                        path: '/leaderboard',
                        lazy: page(() => import('../pages/Leaderboard'), 'Leaderboard'),
                      },
                    ],
                  },
                ],
              },
            ],
          },
          { path: '/home', element: <Navigate to="/dashboard" replace /> },
          { path: '*', element: <StatusPage /> },
        ],
      },
    ],
    // This SPA never consumes window.__staticRouterHydrationData or serialized SSR errors.
    { hydrationData: {} },
  );
}
