import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PublicLayout } from './components/PublicLayout';
import { LoadingState } from './components/ui';
import { isSupabaseConfigured } from './lib/supabase';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import Contact from './pages/Contact';
import Home from './pages/Home';
import MyOrders from './pages/MyOrders';
import Addresses from './pages/Addresses';
import NotFound from './pages/NotFound';
import OrderDetail from './pages/OrderDetail';
import ProductPage from './pages/ProductPage';
import ForgotPassword from './pages/auth/ForgotPassword';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ResetPassword from './pages/auth/ResetPassword';

// Painel admin carregado sob demanda (clientes não baixam gráficos)
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminOrders = lazy(() => import('./pages/admin/Orders'));
const AdminOrderDetail = lazy(() => import('./pages/admin/OrderDetail'));
const AdminProducts = lazy(() => import('./pages/admin/Products'));
const AdminCustomers = lazy(() => import('./pages/admin/Customers'));
const AdminCatalog = lazy(() => import('./pages/admin/Catalog'));
const AdminCoupons = lazy(() => import('./pages/admin/Coupons'));
const AdminSiteImages = lazy(() => import('./pages/admin/SiteImages'));

function MissingConfig() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <div className="card">
        <h1 className="text-xl font-semibold">Configuração pendente</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Crie o arquivo <code className="rounded bg-muted px-1">.env</code> a partir do{' '}
          <code className="rounded bg-muted px-1">.env.example</code> e preencha{' '}
          <code className="rounded bg-muted px-1">VITE_SUPABASE_URL</code> e{' '}
          <code className="rounded bg-muted px-1">VITE_SUPABASE_ANON_KEY</code>. Depois reinicie o servidor.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  if (!isSupabaseConfigured) return <MissingConfig />;
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<Home />} />
              <Route path="produtos/:slug" element={<ProductPage />} />
              <Route path="contato" element={<Contact />} />
              {/* Programa de revendedores foi retirado: links antigos voltam ao início */}
              <Route path="revendedor" element={<Navigate to="/" replace />} />
              <Route path="lojista" element={<Navigate to="/" replace />} />
              <Route path="carrinho" element={<Cart />} />
              <Route path="entrar" element={<Login />} />
              <Route path="cadastro" element={<Register />} />
              <Route path="esqueci-senha" element={<ForgotPassword />} />
              <Route path="redefinir-senha" element={<ResetPassword />} />

              {/* Área do cliente (requer login) */}
              <Route element={<ProtectedRoute />}>
                <Route path="checkout" element={<Checkout />} />
                <Route path="meus-pedidos" element={<MyOrders />} />
                <Route path="meus-pedidos/:id" element={<OrderDetail />} />
                <Route path="enderecos" element={<Addresses />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>

            {/* Painel do proprietário (requer role = admin) */}
            <Route path="admin" element={<ProtectedRoute role="admin" />}>
              <Route element={<AdminLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="pedidos" element={<AdminOrders />} />
                <Route path="pedidos/:id" element={<AdminOrderDetail />} />
                <Route path="produtos" element={<AdminProducts />} />
                <Route path="catalogo" element={<AdminCatalog />} />
                <Route path="cupons" element={<AdminCoupons />} />
                <Route path="imagens" element={<AdminSiteImages />} />
                <Route path="clientes" element={<AdminCustomers />} />
              </Route>
            </Route>
          </Routes>
          </Suspense>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
