import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { App } from './app/App';
import { startTwin } from './twin/store';
import { usePrefs } from './twin/prefs';

document.documentElement.dataset.theme = usePrefs.getState().theme;
startTwin();
createRoot(document.getElementById('root')!).render(<App />);
