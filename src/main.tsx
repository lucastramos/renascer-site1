import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { captureCouponFromUrl } from './services/couponsService';

// Link de influenciador (?cupom=CODIGO): guarda o cupom para o checkout
captureCouponFromUrl();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
