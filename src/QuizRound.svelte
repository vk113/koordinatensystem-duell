<script lang="ts">
	// Runden 3 und 4: beide Teams bekommen dieselbe Frage, die erste richtige Antwort holt den Punkt
	import { onDestroy } from 'svelte';
	import { Check, Delete, SkipForward, X } from '@lucide/svelte';
	import TeamHeader from './TeamHeader.svelte';
	import { playTone } from './lib/sound';
	import { describeInput, isInputCorrect, nextQuestion, type Question } from './lib/tasks';
	import { TEAM_THEMES, type GameSettings, type RoundResult, type TeamIdx } from './lib/types';

	interface Props {
		kind: 'arithmetic' | 'divisibility';
		teamNames: [string, string];
		settings: GameSettings;
		onfinish: (result: RoundResult) => void;
	}
	let { kind, teamNames, settings, onfinish }: Props = $props();

	interface TeamState {
		score: number;
		wrongTotal: number;
		status: 'open' | 'wrong' | 'right';
		picked: number | null;
		entry: string;
	}
	const newTeam = (): TeamState => ({ score: 0, wrongTotal: 0, status: 'open', picked: null, entry: '' });

	const TEAM_INDICES: TeamIdx[] = [0, 1];
	const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'del', '0', 'ok'];
	/** Direkt nach dem Fragenwechsel kurz nichts annehmen, damit ein später Tipp nicht zählt */
	const GRACE_MS = 350;

	let teams = $state<[TeamState, TeamState]>([newTeam(), newTeam()]);
	let index = $state(0);
	let recent: string[] = [];
	let question = $state<Question>(drawQuestion());
	let shownAt = Date.now();
	/** Auflösungstext; solange er sichtbar ist, sind Eingaben gesperrt */
	let solution = $state<string | null>(null);
	let done = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	function drawQuestion(): Question {
		const q = nextQuestion(kind, index, recent);
		recent = [...recent.slice(-7), q.prompt];
		return q;
	}

	const canAnswer = (idx: TeamIdx) =>
		!done && solution === null && teams[idx].status === 'open' && Date.now() - shownAt >= GRACE_MS;

	function answer(idx: TeamIdx, correct: boolean, solutionText: string) {
		const team = teams[idx];
		if (correct) {
			team.status = 'right';
			team.score += 1;
			playTone('hit');
			reveal(solutionText, 2200);
			return;
		}
		team.status = 'wrong';
		team.wrongTotal += 1;
		playTone('miss');
		if (teams.every((t) => t.status === 'wrong')) reveal(question.solution, 4500);
	}

	function choose(idx: TeamIdx, option: number) {
		if (question.kind !== 'choice' || !canAnswer(idx)) return;
		teams[idx].picked = option;
		answer(idx, option === question.correct, question.solution);
	}

	function pressKey(idx: TeamIdx, key: string) {
		if (question.kind !== 'input' || !canAnswer(idx)) return;
		const team = teams[idx];
		if (key === 'del') team.entry = team.entry.slice(0, -1);
		else if (key === 'ok') {
			if (team.entry.length !== 4) return;
			const n = Number(team.entry);
			answer(idx, isInputCorrect(n, question), describeInput(n, question));
		} else if (team.entry.length < 4 && !(key === '0' && team.entry === '')) team.entry += key;
	}

	function reveal(text: string, ms: number) {
		solution = text;
		timer = setTimeout(advance, ms);
	}

	function advance() {
		clearTimeout(timer);
		if (done) return;
		if (teams.some((t) => t.score >= settings.targetScore)) {
			endRound();
			return;
		}
		index += 1;
		question = drawQuestion();
		solution = null;
		for (const t of teams) {
			t.status = 'open';
			t.picked = null;
			t.entry = '';
		}
		shownAt = Date.now();
	}

	/** Mittlerer Knopf: erst auflösen, dann weiter */
	function skip() {
		if (solution === null) reveal(question.solution, 4500);
		else advance();
	}

	/** Runde mit dem aktuellen Stand beenden (auch von außen aufrufbar) */
	export function endRound() {
		if (done) return;
		done = true;
		clearTimeout(timer);
		const details = (t: TeamState) => [`Richtig: ${t.score}`, `Falsch: ${t.wrongTotal}`];
		onfinish({
			scores: [teams[0].score, teams[1].score],
			details: [details(teams[0]), details(teams[1])]
		});
	}

	function optionClass(idx: TeamIdx, option: number): string {
		if (question.kind !== 'choice') return '';
		if (solution !== null && option === question.correct) return 'border-green-600 bg-green-600 text-white';
		if (teams[idx].picked === option) return 'border-red-600 bg-red-600 text-white';
		if (solution !== null || teams[idx].status !== 'open') return 'border-slate-200 bg-slate-50 text-slate-400';
		return 'border-slate-300 bg-white text-slate-900 active:bg-slate-200';
	}

	// pointerdown statt click: Bei zwei Fingern gleichzeitig lösen Browser für den zweiten kein click aus.
	// click mit detail 0 kommt nur von der Tastatur.
	const press = (action: () => void) => ({
		onpointerdown: action,
		onclick: (e: MouseEvent) => {
			if (e.detail === 0) action();
		}
	});
</script>

<div class="shrink-0 rounded-2xl border-2 border-slate-900/15 bg-white shadow-md px-4 py-3 flex items-center gap-4">
	<span class="w-24 text-sm font-semibold text-slate-500">Frage {index + 1}</span>
	<div class="flex-1 min-w-0 text-center">
		<div
			data-testid="prompt"
			class="font-black tracking-tight tabular-nums {kind === 'arithmetic'
				? 'text-4xl lg:text-6xl'
				: 'text-xl lg:text-3xl'}"
		>
			{question.prompt}
		</div>
		<div class="mt-1 min-h-7 text-base lg:text-xl font-bold text-green-700" aria-live="polite">
			{solution ?? ''}
		</div>
	</div>
	<button
		type="button"
		onclick={skip}
		class="w-28 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
	>
		<SkipForward class="h-4 w-4" />
		{solution === null ? 'Auflösen' : 'Weiter'}
	</button>
</div>

<div class="flex-1 grid grid-cols-2 gap-3 sm:gap-5 min-h-0">
	{#each TEAM_INDICES as idx (idx)}
		{@const team = teams[idx]}
		{@const theme = TEAM_THEMES[idx]}
		<div class="flex flex-col rounded-2xl border-2 {theme.borderClass} bg-white shadow-sm overflow-hidden min-h-0">
			<div class="shrink-0 p-3 sm:px-4 border-b border-slate-200 space-y-2">
				<TeamHeader teamIdx={idx} name={teamNames[idx]} score={team.score} target={settings.targetScore} />
			</div>

			<div class="flex-1 min-h-0 flex flex-col p-3 sm:p-4 gap-3 touch-none">
				{#if question.kind === 'choice'}
					<div class="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-3">
						{#each question.options as option, i}
							<button
								type="button"
								data-testid="option-{idx}-{i}"
								{...press(() => choose(idx, i))}
								class="rounded-2xl border-2 text-3xl lg:text-5xl font-black tabular-nums cursor-pointer {optionClass(idx, i)}"
							>
								{option}
							</button>
						{/each}
					</div>
				{:else}
					<div
						data-testid="entry-{idx}"
						class="shrink-0 mx-auto w-full max-w-md rounded-xl border-2 py-1.5 text-center text-4xl lg:text-5xl font-black tabular-nums tracking-[0.2em] {team.status ===
						'right'
							? 'border-green-600 bg-green-50 text-green-700'
							: team.status === 'wrong'
								? 'border-red-600 bg-red-50 text-red-700'
								: 'border-slate-300'}"
					>
						{team.entry.padEnd(4, '_')}
					</div>
					<div class="flex-1 min-h-0 w-full max-w-md mx-auto grid grid-cols-3 grid-rows-4 gap-2">
						{#each KEYS as key}
							<button
								type="button"
								aria-label={key === 'del' ? 'Letzte Ziffer löschen' : key === 'ok' ? 'Bestätigen' : key}
								data-testid="key-{idx}-{key}"
								disabled={team.status !== 'open' || solution !== null || (key === 'ok' && team.entry.length !== 4)}
								{...press(() => pressKey(idx, key))}
								class="inline-flex items-center justify-center rounded-xl border-2 text-2xl lg:text-4xl font-black cursor-pointer disabled:opacity-35 {key ===
								'ok'
									? 'border-green-600 bg-green-600 text-white active:bg-green-800'
									: 'border-slate-300 bg-white active:bg-slate-200'}"
							>
								{#if key === 'del'}<Delete class="h-8 w-8" />{:else if key === 'ok'}OK{:else}{key}{/if}
							</button>
						{/each}
					</div>
				{/if}

				<div class="shrink-0 h-7 flex items-center justify-center gap-1.5 text-base lg:text-lg font-bold">
					{#if team.status === 'right'}
						<Check class="h-5 w-5 text-green-700" /><span class="text-green-700">Richtig! +1</span>
					{:else if team.status === 'wrong'}
						<X class="h-5 w-5 text-red-700" />
						<span class="text-red-700">
							{solution === null ? 'Leider falsch. Das andere Team darf noch!' : 'Leider falsch'}
						</span>
					{/if}
				</div>
			</div>
		</div>
	{/each}
</div>
