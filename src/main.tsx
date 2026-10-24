import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import { registerSyncTriggers } from './field/sync';
import './styles.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}
registerSyncTriggers();

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
