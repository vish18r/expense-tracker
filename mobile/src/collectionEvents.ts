const listeners = new Set<() => void>();

/** Lets the Daily collection screen refresh the moment the headless task stores a payment. */
export function notifyCollectionChanged(): void {
  listeners.forEach((l) => l());
}

export function subscribeCollectionChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
