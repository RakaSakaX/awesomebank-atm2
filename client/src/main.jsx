import React from 'react';
import { createRoot } from 'react-dom/client';
import './analytics.js'; // start PostHog before the app renders
import App from './App.jsx';
import Admin from './admin/Admin.jsx';
import './styles.css';

const path = window.location.pathname;
const Page = path.startsWith('/admin') ? Admin : App;

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Page />
  </React.StrictMode>
);
