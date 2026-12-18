"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { CourseBundle } from "@/lib/store-types";

const STORAGE_KEY = "arkado_cart_v1";

function readStoredCart(): CourseBundle[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as CourseBundle[];
  } catch {
    // corrupted cache — start with an empty cart
  }
  return [];
}

interface CartContextValue {
  items: CourseBundle[];
  isOpen: boolean;
  appendKit: (course: CourseBundle) => void;
  /** Buy-now flow: one course per order — replaces the cart and opens it. */
  addToCart: (course: CourseBundle) => void;
  checkoutSelection: (courses: CourseBundle[]) => void;
  removeItem: (id: string) => void;
  clear: () => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  // Restore only after hydration so the server and the mobile cart badge agree.
  const [items, setItems] = useState<CourseBundle[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const restore = () => {
      const stored = readStoredCart();
      setItems(stored);
      try {
        const resume = sessionStorage.getItem("arkadoResumeCart");
        sessionStorage.removeItem("arkadoResumeCart");
        if (stored.length && resume === location.pathname + location.search) setIsOpen(true);
      } catch { /* Storage blocked. The cart is still usable in memory. */ }
      setRestored(true);
    };
    restore();
  }, []);

  // Persist every change (no setState here — effect only writes out)
  useEffect(() => {
    if (!restored) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // storage full/blocked — cart still works for this session
    }
  }, [items, restored]);

  const appendKit = useCallback((course: CourseBundle) => {
    setItems(prev => prev.some(item => item.id === course.id || item.bundle_items?.includes(course.id))
      ? prev : [...prev,course]);
  }, []);

  const addToCart = useCallback((course: CourseBundle) => {
    setItems([course]);
    setIsOpen(true);
  }, []);

  const checkoutSelection = useCallback((courses: CourseBundle[]) => {
    if (!courses.length) return;
    setItems([...new Map(courses.map(c=>[c.id,c])).values()]);
    setIsOpen(true);
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  return (
    <CartContext.Provider
      value={{ appendKit, items, isOpen, addToCart, removeItem, clear, openCart, closeCart, checkoutSelection }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
