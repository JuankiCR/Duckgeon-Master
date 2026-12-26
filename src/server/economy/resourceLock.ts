/**
 * Cola de exclusión mutua por clave de recurso (`shop:<id>`, `chest:<id>`).
 * Serializa peticiones concurrentes dentro del mismo proceso Node.js
 * para evitar condiciones de carrera en compras/saqueos simultáneos.
 */
const resourceQueues = new Map<string, Promise<unknown>>();

export async function withResourceLock<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const prev = resourceQueues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const chained = prev.then(() => gate, () => gate);
  resourceQueues.set(key, chained);

  await prev.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (resourceQueues.get(key) === chained) {
      resourceQueues.delete(key);
    }
  }
}
