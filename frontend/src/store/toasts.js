import { create } from 'zustand';
export const useToasts = create((set) => ({
  items: [],
  dismiss: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
  add: (message, tone = 'success') => {
    const id = crypto.randomUUID();
    set((state) => ({ items: [...state.items.slice(-3), { id, message, tone }] }));
    setTimeout(() => useToasts.getState().dismiss(id), 6000);
  },
}));
