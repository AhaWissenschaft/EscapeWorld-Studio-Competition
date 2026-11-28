import assert from 'node:assert/strict';
import { test } from 'node:test';
import reference from '../../examples/verification-lab.json';
import {
  commissioningCircuitSchema,
  evaluateCommissioningCircuit,
  readCommissioningDetectors,
  type CommissioningCircuit
} from './commissioningCircuit';
import { analyzeRoom } from './verifiedPlanning';
import { parseWorldFile } from './worldFile';

function circuit(): CommissioningCircuit {
  return {
    nodes: [
      { id: 'release', kind: 'lock', label: 'Puzzle lock' },
      { id: 'ready', kind: 'indicator', label: 'Ready lamp' },
      { id: 'interlock', kind: 'relay', label: 'Release relay', mode: 'all' },
      { id: 'enable', kind: 'switch', label: 'Enable' },
      { id: 'beam', kind: 'signal', label: 'Optical signal', detector: 'A' }
    ],
    edges: [
      { from: 'interlock', to: 'release' },
      { from: 'enable', to: 'interlock' },
      { from: 'interlock', to: 'ready' },
      { from: 'beam', to: 'interlock' }
    ]
  };
}

test('a virtual lock and indicator follow both relay inputs regardless of storage order', () => {
  const graph = circuit();
  const enabled = new Set(['enable']);
  assert.equal(evaluateCommissioningCircuit(graph, { A: true }).outputs.get('release'), false);
  assert.equal(evaluateCommissioningCircuit(graph, { A: false }, enabled).outputs.get('release'), false);
  const active = evaluateCommissioningCircuit(graph, { A: true }, enabled);
  assert.equal(active.valid, true);
  assert.equal(active.outputs.get('release'), true);
  assert.equal(active.outputs.get('ready'), true);
  graph.nodes.reverse();
  graph.edges.reverse();
  assert.deepEqual(evaluateCommissioningCircuit(graph, { A: true }, enabled).outputs, active.outputs);
});

test('an OR relay can use one active input without latching or mutating the graph', () => {
  const graph = circuit();
  graph.nodes = graph.nodes.map(node => node.kind === 'relay' ? { ...node, mode: 'any' } : node);
  const snapshot = structuredClone(graph);
  assert.equal(evaluateCommissioningCircuit(graph, {}, new Set(['enable'])).outputs.get('release'), true);
  assert.equal(evaluateCommissioningCircuit(graph, {}).outputs.get('release'), false);
  assert.deepEqual(graph, snapshot);
});

test('unwired relay and lock do not activate on empty inputs', () => {
  const graph = circuit();
  graph.edges = [{ from: 'interlock', to: 'ready' }];
  const state = evaluateCommissioningCircuit(graph, { A: true }, new Set(['enable']));
  assert.equal(state.outputs.get('interlock'), false);
  assert.equal(state.outputs.get('ready'), false);
  assert.equal(state.outputs.get('release'), false);
});

test('detector channels use valid room optics, including configured misses and an absent C', () => {
  const firstRoom = parseWorldFile(JSON.stringify(reference))[0];
  const secondRoom = structuredClone(firstRoom);
  secondRoom.modules[0].y = 2.2;
  const ready = readCommissioningDetectors(analyzeRoom(firstRoom));
  const missed = readCommissioningDetectors(analyzeRoom(secondRoom));
  assert.deepEqual(ready, { A: true, B: true });
  assert.deepEqual(missed, { A: false, B: false });
  assert.equal(evaluateCommissioningCircuit(circuit(), ready, new Set(['enable'])).outputs.get('release'), true);
  assert.equal(evaluateCommissioningCircuit(circuit(), missed, new Set(['enable'])).outputs.get('release'), false);
  secondRoom.zones.ax = 0.1;
  assert.deepEqual(readCommissioningDetectors(analyzeRoom(secondRoom)), {});
  assert.deepEqual(readCommissioningDetectors(undefined), {});
});

test('three-zone room optics can drive a bound C signal', () => {
  const room = parseWorldFile(JSON.stringify(reference))[0];
  room.zones = { ...room.zones, count: '3', cx: 3, cy: 2.2 };
  const detectors = readCommissioningDetectors(analyzeRoom(room));
  assert.equal(detectors.C, true);
  const graph = circuit();
  graph.nodes = graph.nodes.map(node => node.kind === 'signal' ? { ...node, detector: 'C' } : node);
  assert.equal(evaluateCommissioningCircuit(graph, detectors, new Set(['enable'])).outputs.get('release'), true);
});

test('the graph schema round-trips configuration only and rejects stored switch state', () => {
  const graph = circuit();
  assert.deepEqual(commissioningCircuitSchema.parse(JSON.parse(JSON.stringify(graph))), graph);
  const withState = { ...graph, nodes: graph.nodes.map(node => node.kind === 'switch' ? { ...node, on: true } : node) };
  assert.equal(commissioningCircuitSchema.safeParse(withState).success, false);
});

test('invalid circuits are rejected on import and suppress even independently active outputs', () => {
  const valid = circuit();
  valid.nodes.push({ id: 'independent', kind: 'lock', label: 'Independent lock' });
  valid.edges.push({ from: 'enable', to: 'independent' });
  assert.equal(evaluateCommissioningCircuit(valid, {}, new Set(['enable'])).outputs.get('independent'), true);
  const secondRelay = { id: 'back', kind: 'relay', label: 'Feedback relay', mode: 'all' } as const;
  const failures: Array<[string, unknown]> = [
    ['cycle', { ...valid, nodes: [...valid.nodes, secondRelay], edges: [
      ...valid.edges, { from: 'interlock', to: 'back' }, { from: 'back', to: 'interlock' }
    ] }],
    ['cycle', { ...valid, edges: [...valid.edges, { from: 'interlock', to: 'interlock' }] }],
    ['duplicate-node', { ...valid, nodes: [...valid.nodes, valid.nodes[0]] }],
    ['duplicate-edge', { ...valid, edges: [...valid.edges, valid.edges[0]] }],
    ['unknown-node', { ...valid, edges: [...valid.edges, { from: 'missing', to: 'release' }] }],
    ['invalid-direction', { ...valid, edges: [...valid.edges, { from: 'release', to: 'interlock' }] }],
    ['invalid-direction', { ...valid, edges: [...valid.edges, { from: 'interlock', to: 'beam' }] }],
    ['invalid-structure', { ...valid, nodes: [...valid.nodes, { id: 'extra', kind: 'network-output', label: 'Remote output' }] }]
  ];
  for (const [expected, graph] of failures) {
    assert.equal(commissioningCircuitSchema.safeParse(graph).success, false, expected);
    const result = evaluateCommissioningCircuit(graph, { A: true }, new Set(['enable']));
    assert.equal(result.valid, false, expected);
    assert.equal(result.error, expected);
    assert.equal(result.outputs.size, 0);
  }
});
