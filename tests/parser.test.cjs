// SPDX-License-Identifier: MIT
const assert = require('node:assert/strict');
const { parseGCode } = require('../parser.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const end = data => data.segments.at(-1).b;

let data = parseGCode('G21 G90\nG1 X10 Y20 Z-3 F600\nX20');
assert.deepEqual(end(data), [20, 20, -3]);
assert.equal(data.segments.length, 2);
near(data.duration, data.length / 600 * 60);

data = parseGCode('G91\nG1 X10\nX5 Y2\nG90\nX1');
assert.deepEqual(end(data), [1, 2, 0]);

data = parseGCode('G20 G90\nG1 X1 F10');
near(end(data)[0], 25.4);
near(data.duration, 6);

data = parseGCode('G0 X10\nG3 X-10 I-10 J0 F100');
near(end(data)[0], -10);
assert.ok(data.bounds.max[1] > 9.99);
near(data.length - 10, Math.PI * 10, .01);

data = parseGCode('G0 X10\nG2 X-10 I-10');
assert.ok(data.bounds.min[1] < -9.99);

data = parseGCode('G0 X10\nG3 I-10 Z-4');
assert.deepEqual(end(data), [10, 0, -4]);
assert.ok(data.length > 72);

for (const code of ['G2', 'G3']) {
  const short = parseGCode(`G0 X10\n${code} X0 Y10 R10`);
  const long = parseGCode(`G0 X10\n${code} X0 Y10 R-10`);
  assert.ok(long.length > short.length * 1.5);
}

data = parseGCode('G0 X10\nG90.1\nG3 X-10 I0 J0');
assert.deepEqual(end(data), [-10, 0, 0]);
assert.ok(data.bounds.max[1] > 9.99);

data = parseGCode('G0 X10\nG91 G91.1\nG3 X-20 I-10');
assert.deepEqual(end(data), [-10, 0, 0]);

data = parseGCode('G1 X10\nM30\nX100');
assert.deepEqual(end(data), [10, 0, 0]);
data = parseGCode('(G1 X900)\nG1 X2 ; X100');
assert.deepEqual(end(data), [2, 0, 0]);

for (const code of ['G92 X100', 'G81 X100', 'G54 X100', 'G93 X100', '#1=100', 'M98 P100']) {
  data = parseGCode(`G1 X5\n${code}\nG1 X20`);
  assert.deepEqual(end(data), [5, 0, 0]);
  assert.ok(data.warnings.some(w => w.includes('dihentikan')));
}
data = parseGCode('G18\nG2 X10 Z10 I5');
assert.equal(data.segments.length, 0);
data = parseGCode('G2 X10 R2');
assert.equal(data.segments.length, 0);
data = parseGCode('G0 X10\nG3 X20 I-10');
assert.ok(data.warnings.some(w => w.includes('tidak cocok')));
data = parseGCode('G1 X1\nG80\nX10\nG1 X5');
assert.deepEqual(end(data), [5, 0, 0]);
assert.equal(data.segments.length, 2);
data = parseGCode('');
assert.equal(data.segments.length, 0);
assert.ok(data.warnings.length);

data = parseGCode(`G0 X5
M09
G1 X10
X15
M10
G1 X20
M07
G1 X30
M08
G0 X40
M07
G1 X50
M08`);
assert.deepEqual(data.segments.map(s => s.kind), ['rapid', 'mark', 'mark', 'idle', 'burn', 'rapid', 'burn']);
assert.deepEqual(data.segments.map(s => s.sequence), [null, 1, 1, null, 2, null, 3]);
assert.deepEqual(data.sequences.map(s => [s.id, s.kind, s.line, s.point[0], s.length]), [
  [1, 'mark', 2, 5, 10], [2, 'burn', 7, 20, 10], [3, 'burn', 11, 40, 10]
]);
assert.equal(data.sequences[0].start, data.segments[1].start);
assert.equal(data.sequences[0].end, data.segments[2].end);

// Rapid splits a run without changing the modal process.
data = parseGCode('M07\nG1 X10\nG0 X20\nG1 X30');
assert.deepEqual(data.segments.map(s => [s.kind, s.sequence]), [['burn', 1], ['rapid', null], ['burn', 2]]);
data = parseGCode('M07\nG1 X10\nG0 X10\nG1 X20');
assert.equal(data.sequences.length, 2);
// A fresh ON, including repeated ON, begins a new sequence.
data = parseGCode('M09\nG1 X10\nM09\nG1 X20\nM07\nG1 X30');
assert.deepEqual(data.sequences.map(s => s.kind), ['mark', 'mark', 'burn']);
// OFF for the other process must not stop the current run; no empty sequences.
data = parseGCode('M07\nM08\nM09\nM08\nG1 X10\nM10\nG1 X20');
assert.deepEqual(data.sequences.map(s => s.kind), ['mark']);
assert.deepEqual(data.segments.map(s => s.kind), ['mark', 'idle']);
// An arc is one sequence, not one sequence per interpolated segment.
data = parseGCode('G0 X10\nM07\nG3 I-10\nM08');
assert.equal(data.sequences.length, 1);
assert.ok(data.segments.slice(1).every(s => s.kind === 'burn' && s.sequence === 1));
// Same-block M commands take effect before motion.
data = parseGCode('M09 G1 X10\nM10 G1 X20');
assert.deepEqual(data.segments.map(s => s.kind), ['mark', 'idle']);
const custom = { markOn: 31, markOff: 32, burnOn: 3, burnOff: 5 };
data = parseGCode('M31 G1 X10\nM32\nM3 G1 X20\nM5\nG1 X30', custom);
assert.deepEqual(data.segments.map(s => s.kind), ['mark', 'burn', 'idle']);
data = parseGCode('M09 G1 X10', custom);
assert.equal(data.sequences.length, 0);
for (const invalid of [{ markOn: 7 }, { burnOff: 30 }, { markOn: -1 }, { markOn: 1.5 }, { markOn: 1000 }]) {
  assert.throws(() => parseGCode('', invalid), /empat kode M berbeda/);
}
assert.equal(parseGCode('G1 X10').sequences.length, 0);
assert.equal(parseGCode('M07\nM08').sequences.length, 0);
assert.equal(parseGCode('M09 G1 X10\nM30\nM07 G1 X20').sequences.length, 1);
console.log('Parser tests passed: motion, arcs, guards, mark/burn codes, and sequence boundaries.');
