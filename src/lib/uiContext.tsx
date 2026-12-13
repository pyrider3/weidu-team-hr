import { createContext, useContext } from 'react';

export interface UiContextValue {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  openCommandPalette: () => void;
}

export const UiContext = createContext<UiContextValue>({
  theme: 'dark',
  toggleTheme: () => {},
  soundEnabled: true,
  toggleSound: () => {},
  openCommandPalette: () => {}
});

export function useUi(): UiContextValue {
  return useContext(UiContext);
}
