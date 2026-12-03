// Shared types of the Vi runtime contract (docs/ARCHITECTURE.md, section 3).

/** Vi attributes (`text`, `on_tap`, ...; normalize() adds the internal keys). */
export type Attrs = Record<string, unknown>;

/** A handle to a container instance, or to a group of repeated instances. */
export interface Ref {
  /** 'grid', 'grid/X1Y0', 'parent.child', or a full rendered path. */
  readonly path: string;
  child(name: string): Ref;
  /** Repeat instances, or rendered child containers. */
  readonly children: Ref[];
  /** Live value: override ?? last rendered value. */
  get(attr: string): unknown;
  /** Same as vi.modify(this, attrs). */
  set(attrs: Attrs): void;
  /** A repeated copy: `at(x, y)` in a grid, `at(n)` counting from 0 along the rows. */
  at(x: number, y?: number): Ref;
}

/** Passed to a container's `attrs` function on every render. */
export interface Ctx {
  self: Ref;
  parent: Ref | null;
  /** repeat_by.index (0-based, row-major), 0 when not repeated. */
  index: number;
  x: number;
  y: number;
  z: number;
}
