import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const splash = document.getElementById('boot-splash');
if (splash) {
  const minSplashMs = 1350;
  const elapsed = typeof performance !== 'undefined' ? performance.now() : 0;
  const delay = Math.max(0, minSplashMs - elapsed);
  window.setTimeout(() => {
    requestAnimationFrame(() => {
      splash.classList.add('boot-done');
      window.setTimeout(() => splash.remove(), 700);
    });
  }, delay);
}
