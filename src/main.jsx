import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './app/App.jsx';

// Light-dismiss fallback for browsers without native <dialog closedby="any">
if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.addEventListener('pointerdown', (e) => {
    const dlg = e.target.closest?.('dialog[closedby="any"]');
    if (dlg) dlg.__pressedOutside = outside(e, dlg);
  });
  document.addEventListener('pointerup', (e) => {
    const dlg = e.target.closest?.('dialog[closedby="any"]');
    if (dlg && dlg.__pressedOutside && outside(e, dlg)) {
      dlg.__pressedOutside = false;
      dlg.close();
    }
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
