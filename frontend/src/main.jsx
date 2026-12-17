import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { IconoirProvider } from 'iconoir-react';
import './index.css';
import App from './App';
import { ThemeProvider } from './contexts/ThemeContext';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <IconoirProvider iconProps={{ strokeWidth: 1.75 }}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </IconoirProvider>
  </StrictMode>
);
