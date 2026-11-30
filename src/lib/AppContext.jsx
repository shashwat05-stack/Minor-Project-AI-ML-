import { createContext, useContext, useEffect, useState } from "react";
import { PERSONAS } from "@/lib/demoData";
import { readLocalValue, writeLocalValue } from "@/lib/localData";

const AppContext = createContext(null);
const DEFAULT_NOTIFICATIONS = [
  { id: "weather-alert", type: "notice", title: "Weather update", body: "Check today's forecast before field work.", unread: true },
  { id: "market-update", type: "market", title: "Market rates updated", body: "Local crop prices are ready to view.", unread: true },
];

export function AppProvider({ children }) {
  const [personaId, setPersonaId] = useState(PERSONAS[0].id);
  const [role, setRole] = useState("farmer");
  const [district, setDistrict] = useState("durg");
  const [cart, setCart] = useState([]);
  const [notifications, setNotifications] = useState(DEFAULT_NOTIFICATIONS);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  useEffect(() => {
    try {
      setPersonaId(readLocalValue("persona-id", PERSONAS[0].id));
      setRole(readLocalValue("role", "farmer"));
      setDistrict(readLocalValue("district", "durg"));
      setCart(readLocalValue("cart", []));
      setNotifications(readLocalValue("notifications", DEFAULT_NOTIFICATIONS));
    } catch (error) {
      console.error("Could not load saved app preferences.", error);
    } finally {
      setPreferencesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      writeLocalValue("persona-id", personaId);
      writeLocalValue("role", role);
      writeLocalValue("district", district);
      writeLocalValue("cart", cart);
      writeLocalValue("notifications", notifications);
    } catch (error) {
      console.error("Could not save app preferences.", error);
    }
  }, [personaId, role, district, cart, notifications, preferencesLoaded]);

  const persona = PERSONAS.find((item) => item.id === personaId) || PERSONAS[0];
  const addToCart = (product) => {
    setCart((items) => {
      const existing = items.find((item) => item.id === product.id);
      return existing
        ? items.map((item) => (item.id === product.id ? { ...item, qty: item.qty + 1 } : item))
        : [...items, { ...product, qty: 1 }];
    });
  };
  const setQty = (id, qty) => {
    setCart((items) => qty < 1
      ? items.filter((item) => item.id !== id)
      : items.map((item) => (item.id === id ? { ...item, qty } : item)));
  };
  const clearCart = () => setCart([]);
  const markAllRead = () => setNotifications((items) => items.map((item) => ({ ...item, unread: false })));

  const value = {
    persona,
    personaId,
    setPersonaId,
    role,
    setRole,
    district,
    setDistrict,
    cart,
    addToCart,
    setQty,
    clearCart,
    cartCount: cart.reduce((total, item) => total + item.qty, 0),
    cartTotal: cart.reduce((total, item) => total + item.price * item.qty, 0),
    notifications,
    markAllRead,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within AppProvider.");
  }
  return context;
}