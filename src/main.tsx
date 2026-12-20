import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { routes } from './routes';
import '@fontsource-variable/inter/opsz.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/controls.css';
import './styles/event.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html is missing the #root element');

createRoot(root).render(
  <StrictMode>
    {routes}
  </StrictMode>,
);
