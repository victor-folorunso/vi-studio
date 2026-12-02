// Vi runtime: the library that generated App.tsx files import as './vi/runtime'.
// Contract: docs/ARCHITECTURE.md, section 3. Ships inside every Vi app; keep it small.

export { vi } from './vi';
export { Box, Row, type BoxProps } from './Box';
export { ViApp, ViConsole, type ViAppProps, type ViConsoleProps } from './ViApp';
export { viCore, type ViCore } from './core';
export type { Attrs, Ctx, Ref } from './types';
