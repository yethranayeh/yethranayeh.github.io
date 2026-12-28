/** localStorage that stays quiet when it is blocked or full. What isn't written is kept in memory only. */
export const guardedLocalStorage = {
  getItem: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The atom still holds the value.
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // The atom is still reset.
    }
  },
};
