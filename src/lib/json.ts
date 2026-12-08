/**
 * Loosely typed JSON: jsonb columns, tool inputs/outputs and LLM output.
 * Shapes vary per tool and are validated with Zod at every trust boundary, so
 * this is the single, deliberate escape hatch from `no-explicit-any`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;
