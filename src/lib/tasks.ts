// Aufgabengeneratoren für alle Runden (ohne UI, siehe tests/tasks.test.ts)
import type { HalfFrequency } from './types';

const randInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[randInt(0, items.length - 1)];

function shuffle<T>(items: readonly T[]): T[] {
	const a = [...items];
	for (let i = a.length - 1; i > 0; i--) {
		const j = randInt(0, i);
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

/** Zufallszahl aus [min, max], die die Bedingung erfüllt */
function pickWhere(min: number, max: number, ok: (n: number) => boolean): number {
	for (;;) {
		const n = randInt(min, max);
		if (ok(n)) return n;
	}
}

/** Deutsche Schreibweise mit echtem Minuszeichen und Dezimalkomma */
export function formatNumber(n: number): string {
	const abs = String(Math.abs(n)).replace('.', ',');
	return n < 0 ? `−${abs}` : abs;
}

// ---------- Runde 1: Koordinaten ----------

export interface CoordTask {
	kind: 'coord';
	x: number;
	y: number;
	text: string;
}

const POINT_LABELS = 'ABCDEFGHKLMNPQRSTUVWXYZ';

export function coordTask(
	index: number,
	halfFrequency: HalfFrequency,
	avoid: Array<CoordTask | null>
): CoordTask {
	const halfProb = { never: 0, rare: 0.18, often: 0.48 }[halfFrequency];
	const whole = () => randInt(-5, 5);
	const half = () => randInt(-5, 4) + 0.5;
	for (;;) {
		let x = whole();
		let y = whole();
		if (Math.random() < halfProb) {
			const mode = Math.random();
			if (mode < 0.42 || mode >= 0.84) x = half();
			if (mode >= 0.42) y = half();
		}
		if (avoid.some((p) => p && p.x === x && p.y === y)) continue;
		if (x === 0 && y === 0 && Math.random() < 0.7) continue;
		const label = POINT_LABELS[index % POINT_LABELS.length];
		return { kind: 'coord', x, y, text: `${label}(${formatNumber(x)} | ${formatNumber(y)})` };
	}
}

// ---------- Runde 2: Zahlengerade ----------

export interface LineScale {
	max: number;
	step: number;
	/** Abstand der beschrifteten Striche */
	labelStep: number;
}

export interface LineTask {
	kind: 'line';
	value: number;
	scale: LineScale;
	text: string;
}

export const LINE_LEVELS: readonly LineScale[] = [
	{ max: 5, step: 1, labelStep: 1 },
	{ max: 10, step: 1, labelStep: 5 },
	{ max: 100, step: 10, labelStep: 50 },
	{ max: 200, step: 25, labelStep: 100 },
	{ max: 1000, step: 100, labelStep: 500 }
];

/** progress 0…1 bestimmt die Schwierigkeit */
export function lineTask(progress: number, avoid: Array<LineTask | null>): LineTask {
	const level = Math.max(0, Math.min(LINE_LEVELS.length - 1, Math.floor(progress * LINE_LEVELS.length)));
	const scale = LINE_LEVELS[level];
	const n = scale.max / scale.step;
	const value =
		scale.step *
		pickWhere(-n, n, (k) => {
			const v = k * scale.step;
			// Beschriftete Striche nur auf der ersten Stufe abfragen, sonst wäre es bloßes Ablesen
			if (scale.labelStep !== scale.step && v % scale.labelStep === 0) return false;
			return !avoid.some((t) => t && t.value === v);
		});
	return { kind: 'line', value, scale, text: formatNumber(value) };
}

// ---------- Runden 3 und 4: Fragen ----------

export interface ChoiceQuestion {
	kind: 'choice';
	prompt: string;
	options: string[];
	correct: number;
	solution: string;
}

export interface InputQuestion {
	kind: 'input';
	prompt: string;
	divisor: number;
	notDivisor: number;
	solution: string;
}

export type Question = ChoiceQuestion | InputQuestion;

function choice(prompt: string, right: number, wrong: number[], solution: string): ChoiceQuestion {
	const options = shuffle([right, ...wrong]);
	return {
		kind: 'choice',
		prompt,
		options: options.map(formatNumber),
		correct: options.indexOf(right),
		solution
	};
}

/** Drei verschiedene falsche Antworten; typische Fehler zuerst, dann Nachbarzahlen */
function wrongAnswers(right: number, typical: number[], minimum = -Infinity): number[] {
	const near = shuffle([right - 1, right + 1, right - 2, right + 2, right - 10, right + 10]);
	const all = [...shuffle(typical).slice(0, 2), ...near, right + 3, right + 4];
	return [...new Set(all)].filter((n) => n !== right && n >= minimum).slice(0, 3);
}

function arithmetic(index: number): ChoiceQuestion {
	const type = Math.random();

	if (type < 0.35) {
		const a = randInt(2, 10);
		const b = randInt(2, 10);
		const r = a * b;
		const text = `${a} · ${b}`;
		return choice(`${text} = ?`, r, wrongAnswers(r, [r - a, r + a, r - b, r + b], 1), `${text} = ${r}`);
	}

	if (type < 0.6) {
		const n = Math.random() < 0.3 ? randInt(2, 10) : randInt(11, 20);
		const r = n * n;
		const typical = [(n - 1) ** 2, (n + 1) ** 2, r - 20, r + 20];
		return choice(`${n}² = ?`, r, wrongAnswers(r, typical, 1), `${n}² = ${n} · ${n} = ${r}`);
	}

	const range = index < 6 ? 12 : index < 15 ? 25 : 50;
	for (;;) {
		const a = pickWhere(-range, range, (n) => n !== 0);
		const b = pickWhere(-range, range, (n) => n !== 0);
		const plus = Math.random() < 0.5;
		const r = plus ? a + b : a - b;
		// Meist mit negativen Zahlen, gelegentlich auch rein positiv
		if (a > 0 && b > 0 && r >= 0 && Math.random() < 0.7) continue;
		const other = plus ? a - b : a + b;
		const text = `${formatNumber(a)} ${plus ? '+' : '−'} ${b < 0 ? `(${formatNumber(b)})` : b}`;
		return choice(`${text} = ?`, r, wrongAnswers(r, [-r, other, -other]), `${text} = ${formatNumber(r)}`);
	}
}

const digitSum = (n: number) => [...String(n)].reduce((s, d) => s + Number(d), 0);

/** Begründung mit der passenden Teilbarkeitsregel */
export function divisibilityReason(n: number, d: number): string {
	if (d === 2) return `endet auf ${n % 10}`;
	if (d === 5) return `endet auf ${n % 10}`;
	if (d === 6) return `${n % 2 === 0 ? 'gerade' : 'ungerade'}, Quersumme ${digitSum(n)}`;
	return `Quersumme ${digitSum(n)}`;
}

function divisibilityChoice(index: number): ChoiceQuestion {
	const d = pick([2, 3, 3, 5, 6, 6, 9, 9]);
	const [min, max] = index < 6 ? [100, 999] : [1000, 9999];
	const right = pickWhere(min, max, (n) => n % d === 0);

	// Falsche Zahlen so wählen, dass man die Regel wirklich braucht
	const traps: Array<(n: number) => boolean> = {
		2: [() => true, () => true, () => true],
		3: [(n: number) => n % 10 === 3, (n: number) => n % 10 === 6, (n: number) => n % 10 === 9],
		5: [(n: number) => String(n).startsWith('5'), () => true, () => true],
		6: [(n: number) => n % 2 === 0, (n: number) => n % 3 === 0, (n: number) => n % 2 === 0],
		9: [(n: number) => n % 3 === 0, (n: number) => n % 3 === 0, (n: number) => n % 10 === 9]
	}[d]!;
	const wrong: number[] = [];
	for (const trap of traps) {
		wrong.push(pickWhere(min, max, (n) => n % d !== 0 && trap(n) && !wrong.includes(n)));
	}
	return choice(
		`Welche Zahl ist durch ${d} teilbar?`,
		right,
		wrong,
		`${right} ist durch ${d} teilbar (${divisibilityReason(right, d)})`
	);
}

const RULES = [2, 3, 5, 6, 9];
/** Alle lösbaren Paare: „durch 6, aber nicht durch 3“ gibt es zum Beispiel nicht */
export const INPUT_PAIRS = RULES.flatMap((a) =>
	RULES.filter((b) => a % b !== 0).map((b) => [a, b] as const)
);

export function describeInput(n: number, q: { divisor: number; notDivisor: number }): string {
	const part = (d: number) =>
		`${n % d === 0 ? 'durch' : 'nicht durch'} ${d} teilbar (${divisibilityReason(n, d)})`;
	return `${n} ist ${part(q.divisor)} und ${part(q.notDivisor)}`;
}

export function isInputCorrect(n: number, q: { divisor: number; notDivisor: number }): boolean {
	return n >= 1000 && n <= 9999 && n % q.divisor === 0 && n % q.notDivisor !== 0;
}

function divisibilityInput(): InputQuestion {
	const [divisor, notDivisor] = pick(INPUT_PAIRS);
	const pair = { divisor, notDivisor };
	const example = pickWhere(1000, 9999, (n) => isInputCorrect(n, pair));
	return {
		kind: 'input',
		prompt: `Gebt eine vierstellige Zahl ein, die durch ${divisor} teilbar ist, aber nicht durch ${notDivisor}.`,
		divisor,
		notDivisor,
		solution: `Zum Beispiel: ${describeInput(example, pair)}`
	};
}

/** Nächste Frage; `recent` enthält die zuletzt gestellten Fragetexte */
export function nextQuestion(
	round: 'arithmetic' | 'divisibility',
	index: number,
	recent: string[]
): Question {
	for (;;) {
		if (round === 'arithmetic') {
			const q = arithmetic(index);
			if (!recent.includes(q.prompt)) return q;
		} else if (index % 5 === 2 || index % 5 === 4) {
			// Zwei von fünf Fragen sind Eingabeaufgaben
			const q = divisibilityInput();
			if (!recent.includes(q.prompt)) return q;
		} else {
			return divisibilityChoice(index);
		}
	}
}
