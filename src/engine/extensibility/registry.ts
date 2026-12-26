/**
 * Registro genérico de módulos y definiciones extensibles.
 * Permite agregar en el futuro estados de efecto, sentidos, climas, terrenos,
 * acciones de ítem, capas de Canvas y widgets del HUD sin modificar el núcleo.
 */
export interface RegistryEntry<TId extends string = string> {
  readonly id: TId;
}

export class ModuleRegistry<
  TId extends string = string,
  TEntry extends RegistryEntry<TId> = RegistryEntry<TId>,
> {
  private readonly entries = new Map<TId, TEntry>();

  constructor(initialEntries: readonly TEntry[] = []) {
    for (const entry of initialEntries) {
      this.register(entry);
    }
  }

  register(entry: TEntry): this {
    if (this.entries.has(entry.id)) {
      throw new Error(`Ya existe una entrada registrada con id "${entry.id}".`);
    }
    this.entries.set(entry.id, entry);
    return this;
  }

  upsert(entry: TEntry): this {
    this.entries.set(entry.id, entry);
    return this;
  }

  registerMany(entries: readonly TEntry[]): this {
    for (const entry of entries) {
      this.register(entry);
    }
    return this;
  }

  get(id: TId): TEntry | undefined {
    return this.entries.get(id);
  }

  getOrThrow(id: TId): TEntry {
    const found = this.entries.get(id);
    if (!found) {
      throw new Error(`No existe una entrada registrada con id "${id}".`);
    }
    return found;
  }

  has(id: TId): boolean {
    return this.entries.has(id);
  }

  list(): TEntry[] {
    return Array.from(this.entries.values());
  }

  filter(predicate: (entry: TEntry) => boolean): TEntry[] {
    return this.list().filter(predicate);
  }

  unregister(id: TId): boolean {
    return this.entries.delete(id);
  }

  clone(): ModuleRegistry<TId, TEntry> {
    return new ModuleRegistry<TId, TEntry>(this.list());
  }

  get size(): number {
    return this.entries.size;
  }
}
