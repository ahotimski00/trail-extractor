import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import esriConfig from '@arcgis/core/config.js';
import { readConfig } from './config';
import { App } from './App';
import './index.css';

const { arcgisApiKey } = readConfig(import.meta.env);
if (arcgisApiKey) esriConfig.apiKey = arcgisApiKey;

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
