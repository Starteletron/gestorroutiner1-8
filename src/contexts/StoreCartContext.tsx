import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";

export interface CartItem {
  id: string; // product or kit id
  type: "product" | "kit";
  name: string;
  price: number;
  quantity: number;
  maxQuantity?: number | null;
  image_url?: string | null;
}

interface StoreCartContextType {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity"> & { quantity?: number }) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  totalPrice: number;
}

const StoreCartContext = createContext<StoreCartContextType | null>(null);

const defaultCart: StoreCartContextType = {
  items: [],
  addItem: () => {},
  removeItem: () => {},
  updateQuantity: () => {},
  clearCart: () => {},
  totalItems: 0,
  totalPrice: 0,
};

export const useStoreCart = () => {
  const ctx = useContext(StoreCartContext);
  return ctx ?? defaultCart;
};

export const StoreCartProvider = ({
  companyId,
  children,
}: {
  companyId: string;
  children: ReactNode;
}) => {
  // Read customer session to isolate cart per customer
  const getCustomerId = useCallback(() => {
    try {
      const saved = localStorage.getItem(`store_session_${companyId}`);
      if (saved) {
        const session = JSON.parse(saved);
        return session?.customer_id || "guest";
      }
    } catch {}
    return "guest";
  }, [companyId]);

  const [customerId, setCustomerId] = useState(getCustomerId);
  const storageKey = `store_cart_${companyId}_${customerId}`;

  // Watch for customer session changes (login/logout)
  useEffect(() => {
    const interval = setInterval(() => {
      const current = getCustomerId();
      setCustomerId((prev) => {
        if (prev !== current) return current;
        return prev;
      });
    }, 500);
    return () => clearInterval(interval);
  }, [getCustomerId]);

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Reload cart when customer changes
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setItems(saved ? JSON.parse(saved) : []);
    } catch {
      setItems([]);
    }
  }, [storageKey]);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(items));
  }, [items, storageKey]);

  const addItem = useCallback(
    (item: Omit<CartItem, "quantity"> & { quantity?: number }) => {
      setItems((prev) => {
        const existing = prev.find((i) => i.id === item.id);
        if (existing) {
          const newQty = existing.quantity + (item.quantity || 1);
          const max = item.maxQuantity ?? existing.maxQuantity;
          return prev.map((i) =>
            i.id === item.id
              ? { ...i, quantity: max != null ? Math.min(newQty, max) : newQty, price: item.price }
              : i
          );
        }
        return [...prev, { ...item, quantity: item.quantity || 1 }];
      });
    },
    []
  );

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.id !== id));
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const max = i.maxQuantity;
        return { ...i, quantity: max != null ? Math.min(quantity, max) : quantity };
      })
    );
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <StoreCartContext.Provider
      value={{ items, addItem, removeItem, updateQuantity, clearCart, totalItems, totalPrice }}
    >
      {children}
    </StoreCartContext.Provider>
  );
};
