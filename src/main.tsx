import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Workbench } from './app/workbench.tsx';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<StrictMode><Workbench /></StrictMode>);
