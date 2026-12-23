import test from 'node:test';
import assert from 'node:assert/strict';
import {
	coordTask, lineTask, nextQuestion, isInputCorrect, INPUT_PAIRS, LINE_LEVELS
} from '../src/lib/tasks.ts';

const parse = (s: string) => Number(s.replace('−', '-'));
const N = 20000;

test('Koordinaten liegen im Raster', () => {
	for (let i = 0; i < N; i++) {
		const t = coordTask(i, 'often', [null]);
		assert.ok(Math.abs(t.x) <= 5 && Math.abs(t.y) <= 5 && Number.isInteger(t.x * 2) && Number.isInteger(t.y * 2));
		const w = coordTask(i, 'never', [t]);
		assert.ok(Number.isInteger(w.x) && Number.isInteger(w.y));
		assert.ok(w.x !== t.x || w.y !== t.y);
	}
});

test('Zahlengerade: Werte liegen auf Strichen, alle Stufen kommen vor', () => {
	const seen = new Set();
	for (let i = 0; i < N; i++) {
		const t = lineTask((i % 25) / 20, [null]);
		seen.add(t.scale);
		assert.ok(Math.abs(t.value) <= t.scale.max && t.value % t.scale.step === 0);
	}
	assert.equal(seen.size, LINE_LEVELS.length);
});

test('Kopfrechnen: vier verschiedene Antworten, genau eine richtig', () => {
	for (let i = 0; i < N; i++) {
		const q = nextQuestion('arithmetic', i % 40, []);
		assert.equal(q.kind, 'choice');
		if (q.kind !== 'choice') continue;
		assert.equal(new Set(q.options).size, 4, q.prompt);
		const expr = q.prompt.replace(' = ?', '').replaceAll('−', '-').replaceAll('·', '*').replaceAll('²', '**2');
		const value = Function(`return ${expr}`)();
		assert.deepEqual(q.options.map((o, k) => (parse(o) === value ? k : -1)).filter((k) => k >= 0), [q.correct], q.prompt);
	}
});

test('Teilbarkeit: genau eine Zahl passt, Eingabeaufgaben sind lösbar', () => {
	for (let i = 0; i < N; i++) {
		const q = nextQuestion('divisibility', i % 40, []);
		if (q.kind === 'choice') {
			const d = Number(q.prompt.match(/durch (\d)/)![1]);
			assert.equal(new Set(q.options).size, 4);
			assert.deepEqual(q.options.map((o, k) => (parse(o) % d === 0 ? k : -1)).filter((k) => k >= 0), [q.correct]);
		} else {
			const n = Number(q.solution.match(/\d{4}/)![0]);
			assert.ok(isInputCorrect(n, q), q.solution);
		}
	}
	for (const [a, b] of INPUT_PAIRS) assert.notEqual(a % b, 0);
	assert.equal(INPUT_PAIRS.length, 17);
	assert.ok(!isInputCorrect(999, { divisor: 3, notDivisor: 2 }));
});
