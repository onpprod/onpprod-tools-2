import { create } from 'zustand';
import { apiFetch } from '../lib/api';

// --- AUTH TYPES ---
export interface User {
  id: number;
  username: string;
  email: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  register: (username: string, email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

// --- KANBAN TYPES ---
export interface Card {
  id: string;
  title: string;
  description: string;
}

export interface Column {
  id: string;
  title: string;
  cards: Card[];
}

interface KanbanState {
  kanbanColumns: Column[];
  loadKanban: () => void;
  saveKanban: (cols: Column[]) => void;
  addColumn: (title: string) => void;
  renameColumn: (id: string, title: string) => void;
  removeColumn: (id: string) => void;
  addCard: (columnId: string, title: string, description: string) => void;
  updateCard: (cardId: string, title: string, description: string) => void;
  removeCard: (columnId: string, cardId: string) => void;
  resetKanban: () => void;
}

// --- APP STORE UNION ---
type AppStore = AuthState & KanbanState;

const KANBAN_STORAGE_KEY = "onpprod.kanban.v1";

const generateId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

const defaultKanbanState = (): Column[] => [
  { id: generateId(), title: "To Do", cards: [] },
  { id: generateId(), title: "In Progress", cards: [] },
  { id: generateId(), title: "Done", cards: [] }
];

export const useAppStore = create<AppStore>((set, get) => ({
  // --- AUTH IMPLEMENTATION ---
  user: null,
  isAuthenticated: false,

  login: async (username, password) => {
    const data = await apiFetch<{ success: boolean; user: User }>('/api/auth/login/', {
      method: 'POST',
      json: { username, password },
    });
    set({ user: data.user, isAuthenticated: data.success });
    return data.success;
  },

  register: async (username, email, password) => {
    const data = await apiFetch<{ success: boolean; user: User }>('/api/auth/register/', {
      method: 'POST',
      json: { username, email, password },
    });
    set({ user: data.user, isAuthenticated: data.success });
    return data.success;
  },

  logout: async () => {
    await apiFetch<{ success: boolean }>('/api/auth/logout/', {
      method: 'POST',
    });
    set({ user: null, isAuthenticated: false });
  },

  refreshAuth: async () => {
    try {
      const data = await apiFetch<{ is_authenticated: boolean; user: User | null }>('/api/auth/user/');
      set({ user: data.user, isAuthenticated: data.is_authenticated });
    } catch {
      set({ user: null, isAuthenticated: false });
    }
  },

  // --- KANBAN IMPLEMENTATION ---
  kanbanColumns: [],

  loadKanban: () => {
    const raw = localStorage.getItem(KANBAN_STORAGE_KEY);
    if (!raw) {
      const def = defaultKanbanState();
      set({ kanbanColumns: def });
      localStorage.setItem(KANBAN_STORAGE_KEY, JSON.stringify(def));
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        set({ kanbanColumns: parsed });
      } else if (parsed && Array.isArray(parsed.columns)) {
        set({ kanbanColumns: parsed.columns });
      } else {
        set({ kanbanColumns: defaultKanbanState() });
      }
    } catch {
      set({ kanbanColumns: defaultKanbanState() });
    }
  },

  saveKanban: (cols) => {
    set({ kanbanColumns: cols });
    localStorage.setItem(KANBAN_STORAGE_KEY, JSON.stringify(cols));
  },

  addColumn: (title) => {
    const cols = [...get().kanbanColumns, { id: generateId(), title: title.trim(), cards: [] }];
    get().saveKanban(cols);
  },

  renameColumn: (id, title) => {
    const cols = get().kanbanColumns.map(col => 
      col.id === id ? { ...col, title: title.trim() } : col
    );
    get().saveKanban(cols);
  },

  removeColumn: (id) => {
    if (get().kanbanColumns.length <= 1) {
      window.alert("At least one column is required.");
      return;
    }
    const cols = get().kanbanColumns.filter(col => col.id !== id);
    get().saveKanban(cols);
  },

  addCard: (columnId, title, description) => {
    const cols = get().kanbanColumns.map(col => {
      if (col.id === columnId) {
        return {
          ...col,
          cards: [...col.cards, { id: generateId(), title: title.trim(), description: description.trim() }]
        };
      }
      return col;
    });
    get().saveKanban(cols);
  },

  updateCard: (cardId, title, description) => {
    const cols = get().kanbanColumns.map(col => ({
      ...col,
      cards: col.cards.map(card => 
        card.id === cardId ? { ...card, title: title.trim(), description: description.trim() } : card
      )
    }));
    get().saveKanban(cols);
  },

  removeCard: (columnId, cardId) => {
    const cols = get().kanbanColumns.map(col => {
      if (col.id === columnId) {
        return {
          ...col,
          cards: col.cards.filter(card => card.id !== cardId)
        };
      }
      return col;
    });
    get().saveKanban(cols);
  },

  resetKanban: () => {
    const def = defaultKanbanState();
    get().saveKanban(def);
  }
}));
