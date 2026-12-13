import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import App from './App';

async function bootstrap() {
  if (typeof globalThis.Temporal === 'undefined') {
    const polyfill = await import('temporal-polyfill');
    (globalThis as unknown as { Temporal: typeof polyfill.Temporal }).Temporal = polyfill.Temporal;
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

bootstrap();
