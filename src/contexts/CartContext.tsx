import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cartSummary } from '../lib/pricing';
import { removeArt } from '../services/storageService';
import type { CartItem } from '../types';
import { useAuth } from './AuthContext';

interface CartContextValue {
  items: CartItem[];
  count: number;
  total: number;
  hasQuote: boolean;
  addItem: (item: Omit<CartItem, 'localId'>) => void;
  removeItem: (localId: string) => void;
  /** Esvazia o carrinho sem apagar arquivos (usado após o pedido ser criado). */
  clear: () => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);
const storageKey = (userId: string | null) => `grafica:cart:${userId ?? 'visitante'}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const { session, priceTier } = useAuth();
  const userId = session?.user.id ?? null;
  const [items, setItems] = useState<CartItem[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  // Carrinho separado por usuário, salvo no navegador
  useEffect(() => {
    const key = storageKey(userId);
    try {
      const raw = localStorage.getItem(key);
      setItems(raw ? (JSON.parse(raw) as CartItem[]) : []);
    } catch {
      setItems([]);
    }
    setLoadedKey(key);
  }, [userId]);

  useEffect(() => {
    if (loadedKey !== storageKey(userId)) return;
    try {
      localStorage.setItem(loadedKey, JSON.stringify(items));
    } catch {
      /* armazenamento indisponível: carrinho fica só em memória */
    }
  }, [items, loadedKey, userId]);

  const value = useMemo<CartContextValue>(() => {
    const { total, hasQuote } = cartSummary(items, priceTier);
    return {
      items,
      count: items.length,
      total,
      hasQuote,
      addItem: (item) => setItems((prev) => [...prev, { ...item, localId: crypto.randomUUID() }]),
      removeItem: (localId) =>
        setItems((prev) => {
          const removed = prev.find((i) => i.localId === localId);
          if (removed?.file_path) void removeArt(removed.file_path).catch(() => undefined);
          return prev.filter((i) => i.localId !== localId);
        }),
      clear: () => setItems([]),
    };
  }, [items, priceTier.reseller, priceTier.discount]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart deve ser usado dentro de CartProvider');
  return ctx;
}
