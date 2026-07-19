import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
// Archivo (bundled locally — no network fetch, offline-safe) for the Divvy
// wordmark and splash.
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
