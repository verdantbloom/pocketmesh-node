export interface Entry<T> {
  label: string;
  before: T;
  after: T;
}

/** Undo and redo over immutable states. Unchanged parts are shared between them. */
export class History<T> {
  private readonly limit: number;
  private done: Entry<T>[] = [];
  private undone: Entry<T>[] = [];

  constructor(limit = 200) {
    this.limit = limit;
  }

  /** Label of the step that would be undone or redone, if there is one. */
  get undoLabel(): string | undefined {
    return this.done.at(-1)?.label;
  }

  get redoLabel(): string | undefined {
    return this.undone.at(-1)?.label;
  }

  push(entry: Entry<T>): void {
    this.done.push(entry);
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
  }

  undo(): T | undefined {
    const entry = this.done.pop();
    if (entry) this.undone.push(entry);
    return entry?.before;
  }

  redo(): T | undefined {
    const entry = this.undone.pop();
    if (entry) this.done.push(entry);
    return entry?.after;
  }
}
