import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export function routeTitle(path) {
  const exact = {
    '/': 'Learn with clarity',
    '/login': 'Sign in',
    '/register': 'Create account',
    '/forgot-password': 'Forgot password',
    '/reset-password': 'Reset password',
    '/dashboard': 'Student dashboard',
    '/exams': 'Explore examinations',
    '/results': 'My results',
    '/profile': 'Profile and settings',
    '/account': 'Account settings',
    '/403': 'Access restricted',
    '/admin': 'Administrator overview',
    '/admin/exams': 'Manage examinations',
    '/admin/exams/new': 'Create examination',
    '/admin/questions': 'Question bank',
    '/admin/questions/new': 'Add question',
    '/admin/questions/import': 'Import questions',
    '/admin/results': 'Results and reports',
    '/admin/students': 'Student management',
    '/admin/analytics': 'Learning analytics',
    '/admin/audit-logs': 'Audit log',
    '/admin/settings': 'Administrator settings',
  };
  if (exact[path]) return exact[path];
  if (/^\/admin\/exams\/\d+\/edit$/.test(path)) return 'Edit examination';
  if (/^\/admin\/questions\/\d+\/edit$/.test(path)) return 'Edit question';
  if (/^\/admin\/results\/\d+$/.test(path)) return 'Review attempt';
  if (/^\/exams\/\d+$/.test(path)) return 'Examination instructions';
  if (/^\/attempts\/\d+\/result$/.test(path)) return 'Examination result';
  if (/^\/attempts\/\d+$/.test(path)) return 'Examination in progress';
  return 'Page not found';
}
export function usePageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = `${routeTitle(pathname)} | Commerce Exam Portal`;
  }, [pathname]);
}
