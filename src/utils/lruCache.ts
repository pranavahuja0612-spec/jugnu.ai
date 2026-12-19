/** A small cache that forgets the least recently used item once it is full. */
export function createLruCache<V>(maxItems: number) {
  const items = new Map<string, V>();
  return {
    get(key: string): V | undefined {
      const value = items.get(key);
      if (value === undefined) return undefined;
      // A Map keeps insertion order, so re-adding an item marks it as the most recent.
      items.delete(key);
      items.set(key, value);
      return value;
    },
    set(key: string, value: V): void {
      items.delete(key);
      items.set(key, value);
      const oldest = items.keys().next();
      if (items.size > maxItems && !oldest.done) items.delete(oldest.value);
    },
    clear: () => items.clear(),
  };
}
