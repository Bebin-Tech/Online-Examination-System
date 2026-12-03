import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { makeRouter } from './routes/router';
import { Loading, Toasts } from './components/UI';
import './styles.css';

// Bound initial URL work before the v6 matcher. All programmatic destinations are fixed local routes.
const root = ReactDOM.createRoot(document.getElementById('root'));
if (location.pathname.length > 2048 || /[\\\u0000-\u001f]/.test(location.pathname)) {
  root.render(
    <main className="container py-12">
      <h1>Invalid address</h1>
      <a href="/">Return to campus home</a>
    </main>,
  );
} else {
  const router = makeRouter();
  root.render(
    <React.StrictMode>
      <RouterProvider
        router={router}
        fallbackElement={<Loading />}
        future={{ v7_startTransition: true }}
      />
      <Toasts />
    </React.StrictMode>,
  );
}
