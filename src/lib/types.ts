import { z } from "zod";

/* ------------------------------------------------------------------ */
/*  Extraction — what Gemini pulls out of the paper                    */
/* ------------------------------------------------------------------ */

export const ClaimSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  unit: z.string().default(""),
  page: z.number().int().min(1),
  quote: z.string(),
  tolerancePct: z.number().default(5),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const PaperParameterSchema = z.object({
  id: z.string(),
  label: z.string(),
  symbol: z.string(),
  value: z.number(),
  unit: z.string().default(""),
  description: z.string(),
  page: z.number().int().min(1),
  quote: z.string(),
});
export type PaperParameter = z.infer<typeof PaperParameterSchema>;

export const ExtractionSchema = z.object({
  title: z.string(),
  authors: z.array(z.string()).default([]),
  year: z.number().int().default(0),
  abstract: z.string().default(""),
  summary: z.string().default(""),
  focusArea: z
    .enum(["science", "work", "community", "open"])
    .default("science"),
  labKind: z.enum(["simulation", "explorer"]).default("simulation"),
  isSimulatable: z.boolean(),
  notSimulatableReason: z.string().default(""),
  modelDescription: z.string().default(""),
  claims: z.array(ClaimSchema).default([]),
  parameters: z.array(PaperParameterSchema).default([]),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/* ------------------------------------------------------------------ */
/*  Lab manifest — the UI contract for a generated lab                 */
/* ------------------------------------------------------------------ */

export const ControlSchema = z.object({
  id: z.string(),
  label: z.string(),
  symbol: z.string().default(""),
  unit: z.string().default(""),
  min: z.number(),
  max: z.number(),
  step: z.number(),
  defaultValue: z.number(),
  paperValue: z.number().optional(),
  description: z.string().default(""),
});
export type Control = z.infer<typeof ControlSchema>;

export const SeriesDefSchema = z.object({
  id: z.string(),
  label: z.string(),
  unit: z.string().default(""),
  color: z.string().default(""),
});
export type SeriesDef = z.infer<typeof SeriesDefSchema>;

export const MetricDefSchema = z.object({
  id: z.string(),
  label: z.string(),
  unit: z.string().default(""),
  description: z.string().default(""),
  claimId: z.string().optional(),
});
export type MetricDef = z.infer<typeof MetricDefSchema>;

export const ManifestSchema = z.object({
  chartTitle: z.string(),
  xLabel: z.string(),
  xUnit: z.string().default(""),
  chartKind: z.enum(["line", "points", "graph", "layers"]).default("line"),
  explanation: z.string().default(""),
  controls: z.array(ControlSchema).min(1),
  series: z.array(SeriesDefSchema).min(1),
  metrics: z.array(MetricDefSchema).default([]),
});
export type LabManifest = z.infer<typeof ManifestSchema>;

export const BuildSchema = z.object({
  manifest: ManifestSchema,
  simulatorCode: z.string().min(20),
});
export type BuildResult = z.infer<typeof BuildSchema>;

/* ------------------------------------------------------------------ */
/*  Simulator runtime contract                                         */
/*                                                                     */
/*  simulatorCode defines:                                             */
/*    function simulate(params) { ... }                                */
/*  params: Record<controlId, number>                                  */
/*  returns: { x?: number[], series: Record<seriesId, number[]>,       */
/*             metrics: Record<metricId, number> }                     */
/* ------------------------------------------------------------------ */

export interface GraphNode {
  id: string;
  label?: string;
  layer?: number;
}

export interface SimulateGraph {
  nodes: GraphNode[];
  edges: Array<[string, string]>;
}

export interface SimulateOutput {
  x?: number[];
  series: Record<string, number[]>;
  metrics: Record<string, number>;
  /** Optional domain-native diagram (network architecture, process loop). */
  graph?: SimulateGraph;
  /** Per-step node activations aligned with x: frames[i][nodeIndex] in [0,1]. */
  frames?: number[][];
  /** Units per layer for chartKind "layers" (large networks). */
  layers?: number[];
}

export type Params = Record<string, number>;

/* ------------------------------------------------------------------ */
/*  Verification — reproduction receipt                                */
/* ------------------------------------------------------------------ */

export const VerificationRowSchema = z.object({
  claimId: z.string(),
  label: z.string(),
  paperValue: z.number(),
  simValue: z.number().nullable(),
  unit: z.string().default(""),
  tolerancePct: z.number(),
  errorPct: z.number().nullable(),
  pass: z.boolean(),
  page: z.number().int(),
  quote: z.string().default(""),
  metricId: z.string().default(""),
});
export type VerificationRow = z.infer<typeof VerificationRowSchema>;

export interface VerificationReport {
  rows: VerificationRow[];
  passedCount: number;
  total: number;
  attempts: number;
  generatedAt: string;
}

/* ------------------------------------------------------------------ */
/*  Lab bundle — everything one lab page needs                         */
/* ------------------------------------------------------------------ */

export interface LabBundle {
  id: string;
  sourceType: "arxiv" | "upload" | "seed";
  arxivId?: string;
  extraction: Extraction;
  manifest: LabManifest;
  simulatorCode: string;
  verification: VerificationReport | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/*  Ask-the-lab                                                        */
/* ------------------------------------------------------------------ */

export const AskOverrideSchema = z.object({
  controlId: z.string(),
  value: z.number(),
});
export const AskResultSchema = z.object({
  overrides: z.array(AskOverrideSchema).default([]),
  explanation: z.string(),
});
export type AskResult = z.infer<typeof AskResultSchema>;

/* ------------------------------------------------------------------ */
/*  Plain JSON schemas for Gemini structured output                    */
/*  (kept deliberately simple — complex schemas can 400)               */
/* ------------------------------------------------------------------ */

export const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    authors: { type: "array", items: { type: "string" } },
    year: { type: "integer" },
    abstract: { type: "string" },
    summary: { type: "string" },
    focusArea: { type: "string", enum: ["science", "work", "community", "open"] },
    labKind: { type: "string", enum: ["simulation", "explorer"] },
    isSimulatable: { type: "boolean" },
    notSimulatableReason: { type: "string" },
    modelDescription: { type: "string" },
    claims: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          value: { type: "number" },
          unit: { type: "string" },
          page: { type: "integer" },
          quote: { type: "string" },
          tolerancePct: { type: "number" },
        },
        required: ["id", "label", "value", "page", "quote"],
      },
    },
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          symbol: { type: "string" },
          value: { type: "number" },
          unit: { type: "string" },
          description: { type: "string" },
          page: { type: "integer" },
          quote: { type: "string" },
        },
        required: ["id", "label", "symbol", "value", "description", "page", "quote"],
      },
    },
  },
  required: ["title", "isSimulatable", "claims", "parameters"],
} as const;

export const BUILD_JSON_SCHEMA = {
  type: "object",
  properties: {
    manifest: {
      type: "object",
      properties: {
        chartTitle: { type: "string" },
        xLabel: { type: "string" },
        xUnit: { type: "string" },
        chartKind: { type: "string", enum: ["line", "points", "graph", "layers"] },
        explanation: { type: "string" },
        controls: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              symbol: { type: "string" },
              unit: { type: "string" },
              min: { type: "number" },
              max: { type: "number" },
              step: { type: "number" },
              defaultValue: { type: "number" },
              paperValue: { type: "number" },
              description: { type: "string" },
            },
            required: ["id", "label", "min", "max", "step", "defaultValue"],
          },
        },
        series: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              unit: { type: "string" },
              color: { type: "string" },
            },
            required: ["id", "label"],
          },
        },
        metrics: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              unit: { type: "string" },
              description: { type: "string" },
              claimId: { type: "string" },
            },
            required: ["id", "label"],
          },
        },
      },
      required: ["chartTitle", "xLabel", "controls", "series"],
    },
    simulatorCode: { type: "string" },
  },
  required: ["manifest", "simulatorCode"],
} as const;

export const ASK_JSON_SCHEMA = {
  type: "object",
  properties: {
    overrides: {
      type: "array",
      items: {
        type: "object",
        properties: {
          controlId: { type: "string" },
          value: { type: "number" },
        },
        required: ["controlId", "value"],
      },
    },
    explanation: { type: "string" },
  },
  required: ["overrides", "explanation"],
} as const;
