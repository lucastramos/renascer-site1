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
  /** Muda a quantidade de um item (usado nas peças do catálogo). */
  setQuantity: (localId: string, quantity: number) => void;
  /** Esvazia o carrinho sem apagar arquivos (usado após o pedido ser criado). */
  clear: () => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);
const storageKey = (userId: string | null) => `grafica:cart:${userId ?? 'visitante'}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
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
    const { total, hasQuote } = cartSummary(items);
    return {
      items,
      count: items.length,
      total,
      hasQuote,
      addItem: (item) =>
        setItems((prev) => {
          // A mesma peça do catálogo de novo: soma a quantidade na linha que já existe
          const same = item.catalog && prev.find((i) => i.catalog?.id === item.catalog!.id);
          if (same) {
            return prev.map((i) =>
              i === same ? { ...i, catalog: item.catalog, quantity: Math.min(10000, i.quantity + item.quantity) } : i,
            );
          }
          return [...prev, { ...item, localId: crypto.randomUUID() }];
        }),
      setQuantity: (localId, quantity) =>
        setItems((prev) =>
          prev.map((i) => (i.localId === localId ? { ...i, quantity: Math.min(10000, Math.max(1, Math.round(quantity))) } : i)),
        ),
      removeItem: (localId) =>
        setItems((prev) => {
          const removed = prev.find((i) => i.localId === localId);
          if (removed?.file_path) void removeArt(removed.file_path).catch(() => undefined);
          return prev.filter((i) => i.localId !== localId);
        }),
      clear: () => setItems([]),
    };
  }, [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart deve ser usado dentro de CartProvider');
  return ctx;
}
