// Shared types of the Vi runtime contract (docs/ARCHITECTURE.md, section 3).

/** Vi attribute names, unchanged (`text_content`, `on_click`, ...). */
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
