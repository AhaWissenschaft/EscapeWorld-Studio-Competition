import { z } from 'zod';
import type { PlanningAnalysis } from './verifiedPlanning';

export const MAX_CIRCUIT_NODES = 40;
export const MAX_CIRCUIT_EDGES = 120;
export const CIRCUIT_NODE_KINDS = ['signal', 'switch', 'relay', 'indicator', 'lock'] as const;
export const CIRCUIT_DETECTORS = ['A', 'B', 'C'] as const;

const nodeId = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);
const nodeBase = z.strictObject({ id: nodeId, label: z.string().trim().min(1).max(80) });
const nodeSchema = z.discriminatedUnion('kind', [
  nodeBase.extend({ kind: z.literal('signal'), detector: z.enum(CIRCUIT_DETECTORS) }),
  nodeBase.extend({ kind: z.literal('switch') }),
  nodeBase.extend({ kind: z.literal('relay'), mode: z.enum(['all', 'any']) }),
  nodeBase.extend({ kind: z.literal('indicator') }),
  nodeBase.extend({ kind: z.literal('lock') })
]);
const circuitShape = z.strictObject({
  nodes: z.array(nodeSchema).max(MAX_CIRCUIT_NODES),
  edges: z.array(z.strictObject({ from: nodeId, to: nodeId })).max(MAX_CIRCUIT_EDGES)
});

export type CommissioningCircuit = z.infer<typeof circuitShape>;
export type CommissioningNode = CommissioningCircuit['nodes'][number];
export type CommissioningNodeKind = CommissioningNode['kind'];
export type CommissioningEdge = CommissioningCircuit['edges'][number];
export type CommissioningDetector = typeof CIRCUIT_DETECTORS[number];
export type CommissioningDetectorSignals = Partial<Record<CommissioningDetector, boolean>>;
export type CommissioningCircuitError =
  | 'invalid-structure'
  | 'duplicate-node'
  | 'duplicate-edge'
  | 'unknown-node'
  | 'invalid-direction'
  | 'cycle';

export function acceptsCircuitInput(node: CommissioningNode) {
  return node.kind === 'relay' || node.kind === 'indicator' || node.kind === 'lock';
}

export function providesCircuitOutput(node: CommissioningNode) {
  return node.kind === 'relay' || node.kind === 'signal' || node.kind === 'switch';
}

function compileCircuit(circuit: CommissioningCircuit) {
  const nodes = new Map(circuit.nodes.map(node => [node.id, node]));
  if (nodes.size !== circuit.nodes.length) return { error: 'duplicate-node' } as const;
  const inputs = new Map(circuit.nodes.map(node => [node.id, new Set<string>()]));
  const successors = new Map(circuit.nodes.map(node => [node.id, new Set<string>()]));
  for (const edge of circuit.edges) {
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (!source || !target) return { error: 'unknown-node' } as const;
    if (!providesCircuitOutput(source) || !acceptsCircuitInput(target)) return { error: 'invalid-direction' } as const;
    const sources = inputs.get(target.id)!;
    if (sources.has(source.id)) return { error: 'duplicate-edge' } as const;
    sources.add(source.id);
    successors.get(source.id)!.add(target.id);
  }

  const remaining = new Map(circuit.nodes.map(node => [node.id, inputs.get(node.id)!.size]));
  const order = circuit.nodes.filter(node => remaining.get(node.id) === 0);
  for (const node of order) {
    for (const id of successors.get(node.id)!) {
      const pending = remaining.get(id)! - 1;
      remaining.set(id, pending);
      if (pending === 0) order.push(nodes.get(id)!);
    }
  }
  if (order.length !== nodes.size) return { error: 'cycle' } as const;
  return { error: undefined, order, inputs } as const;
}

export const commissioningCircuitSchema = circuitShape.superRefine((value, context) => {
  const result = compileCircuit(value);
  if (result.error) context.addIssue({ code: 'custom', message: result.error });
});

export function readCommissioningDetectors(analysis?: PlanningAnalysis): CommissioningDetectorSignals {
  const channels: CommissioningDetectorSignals = {};
  if (analysis?.trace.valid && analysis.zones.valid) {
    for (const { id, hit } of analysis.zones.results) {
      if (id === 'A' || id === 'B' || id === 'C') channels[id] = hit;
    }
  }
  return channels;
}

function invalidCircuit(error: CommissioningCircuitError) {
  return { valid: false, error, outputs: new Map<string, boolean>(), ranks: new Map<string, number>() } as const;
}

export function evaluateCommissioningCircuit(
  input: unknown,
  detectors: Readonly<CommissioningDetectorSignals> = {},
  closedSwitches: ReadonlySet<string> = new Set()
) {
  const parsed = circuitShape.safeParse(input);
  if (!parsed.success) return invalidCircuit('invalid-structure');
  const compiled = compileCircuit(parsed.data);
  if (compiled.error) return invalidCircuit(compiled.error);
  const { order, inputs } = compiled;
  const outputs = new Map<string, boolean>();
  const ranks = new Map<string, number>();
  for (const node of order) {
    const sources = [...inputs.get(node.id)!];
    ranks.set(node.id, sources.length ? 1 + Math.max(...sources.map(id => ranks.get(id)!)) : 0);
    const energized = (id: string) => outputs.get(id) === true;
    let active: boolean;
    switch (node.kind) {
      case 'signal': active = detectors[node.detector] === true; break;
      case 'switch': active = closedSwitches.has(node.id); break;
      case 'relay':
        active = sources.length > 0 && (node.mode === 'any' ? sources.some(energized) : sources.every(energized));
        break;
      case 'indicator':
      case 'lock': active = sources.length > 0 && sources.every(energized); break;
    }
    outputs.set(node.id, active);
  }
  return { valid: true, outputs, ranks } as const;
}
