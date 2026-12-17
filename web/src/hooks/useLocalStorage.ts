import { $, type QRL, useOnWindow, useStore } from "@builder.io/qwik";

export function useLocalStorage<T>(key: string, initialState: T): [{ value: T }, QRL<(value: T) => void>] {
  const store = useStore<{ value: T }>({ value: initialState });

  useOnWindow('load', $(() => {
    try {
      const item = window.localStorage.getItem(key);
      if (!item) {
        window.localStorage.setItem(key, JSON.stringify(initialState));
      }
      const parsed = item ? (JSON.parse(item) as T | null) : null;
      store.value = parsed ?? initialState;
    } catch (error) {
      console.log(error);
      store.value = initialState;
    }
  }));

  const setValue$ = $((value: T) => {
    try {
      store.value = value;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch (error) {
      console.log(error);
    }
  });

  return [store, setValue$];
}
