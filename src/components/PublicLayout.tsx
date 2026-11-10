import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { captureCouponFromUrl } from '../services/couponsService';
import { Footer } from './Footer';
import { Header } from './Header';

export function PublicLayout() {
  const { search } = useLocation();
  // Link de influenciador (?cupom=CODIGO): guarda o cupom para o checkout
  useEffect(() => {
    if (search.includes('cupom=')) captureCouponFromUrl();
  }, [search]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
