import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// The router, providers and AppShell are wired in Phase 2 (T045–T047).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main>BFP iSUPPORT</main>
  </StrictMode>,
);
