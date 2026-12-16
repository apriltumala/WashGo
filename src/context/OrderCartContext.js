import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const OrderCartContext = createContext(undefined);

export function OrderCartProvider({ children }) {
  const [items, setItems] = useState([]);

  const addService = useCallback((service, delta = 1) => {
    if (!service?.id) return;
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.service.id === service.id);
      if (idx === -1) {
        return [...prev, { service, quantity: Math.max(1, delta) }];
      }
      const next = [...prev];
      const nextQty = Math.round((next[idx].quantity + delta) * 10) / 10;
      next[idx] = { ...next[idx], service, quantity: Math.max(1, nextQty) };
      return next;
    });
  }, []);

  const ensureService = useCallback((service, defaultQty = 1) => {
    if (!service?.id) return;
    setItems((prev) => {
      if (prev.some((it) => it.service.id === service.id)) {
        return prev;
      }
      return [...prev, { service, quantity: Math.max(1, defaultQty) }];
    });
  }, []);

  const toggleService = useCallback((service) => {
    if (!service?.id) return;
    setItems((prev) => {
      if (prev.some((it) => it.service.id === service.id)) {
        return prev.filter((it) => it.service.id !== service.id);
      }
      return [...prev, { service, quantity: 1 }];
    });
  }, []);

  const updateQuantity = useCallback((serviceId, quantity) => {
    const parsed = typeof quantity === 'number' ? quantity : Number.parseFloat(quantity);
    const safeQty = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 10) / 10) : 0;
    setItems((prev) =>
      prev.map((it) => (it.service.id === serviceId ? { ...it, quantity: safeQty } : it))
    );
  }, []);

  const stepQuantity = useCallback((serviceId, delta) => {
    setItems((prev) =>
      prev
        .map((it) => {
          if (it.service.id !== serviceId) return it;
          const nextQty = Math.round((it.quantity + delta) * 10) / 10;
          return { ...it, quantity: nextQty };
        })
        .filter((it) => it.quantity > 0)
    );
  }, []);

  const removeService = useCallback((serviceId) => {
    setItems((prev) => prev.filter((it) => it.service.id !== serviceId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const getItemQuantity = useCallback(
    (serviceId) => {
      const found = items.find((it) => it.service.id === serviceId);
      return found ? found.quantity : 0;
    },
    [items]
  );

  const totalServices = items.length;
  const totalAmount = useMemo(
    () =>
      items.reduce(
        (sum, it) => sum + Number(it.service.price_per_unit || 0) * Number(it.quantity || 0),
        0
      ),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      addService,
      ensureService,
      toggleService,
      updateQuantity,
      stepQuantity,
      removeService,
      clearCart,
      getItemQuantity,
      totalServices,
      totalAmount,
    }),
    [
      items,
      addService,
      ensureService,
      toggleService,
      updateQuantity,
      stepQuantity,
      removeService,
      clearCart,
      getItemQuantity,
      totalServices,
      totalAmount,
    ]
  );

  return <OrderCartContext.Provider value={value}>{children}</OrderCartContext.Provider>;
}

export function useOrderCart() {
  const ctx = useContext(OrderCartContext);
  if (!ctx) {
    throw new Error('useOrderCart must be used inside an OrderCartProvider');
  }
  return ctx;
}
