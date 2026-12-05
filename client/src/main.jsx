import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/nav.css';
import './styles/board.css';
import './styles/workspace.css';
import './styles/guide.css';
import './styles/tutor.css';
import './styles/history.css';
import './styles/achievements.css';
import './styles/journal.css';
import './styles/historyModal.css';
import './styles/resources.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
