/** Registry of GPU resources so a rebuild (context loss, mode change) frees everything. */
export interface Disposable {
  dispose(): void;
}

const registry = new Set<Disposable>();

export function registerDisposable<T extends Disposable>(item: T): T {
  registry.add(item);
  return item;
}

export function disposeAll(): void {
  for (const item of registry) item.dispose();
  registry.clear();
}

export function disposableCount(): number {
  return registry.size;
}
