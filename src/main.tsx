import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import { fieldModeEnabled } from './lib/feature-flags';
import './styles.css';

if ('serviceWorker' in navigator) {
  if (fieldModeEnabled && import.meta.env.PROD) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
  } else {
    void navigator.serviceWorker.getRegistrations().then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())));
  }
}
if (fieldModeEnabled) void import('./field/sync').then(({ registerSyncTriggers }) => registerSyncTriggers());

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
