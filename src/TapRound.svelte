<script lang="ts">
	// Runden 1 und 2: beide Teams tippen gleichzeitig auf ihrem eigenen Feld
	import { onDestroy } from 'svelte';
	import { Check, X } from '@lucide/svelte';
	import CoordBoard from './CoordBoard.svelte';
	import LineBoard from './LineBoard.svelte';
	import TeamHeader from './TeamHeader.svelte';
	import { playTone } from './lib/sound';
	import { coordTask, lineTask, type CoordTask, type LineTask } from './lib/tasks';
	import {
		TEAM_THEMES,
		type GameSettings,
		type RoundResult,
		type Tap,
		type TapFeedback,
		type TeamIdx
	} from './lib/types';

	interface Props {
		kind: 'coord' | 'line';
		teamNames: [string, string];
		settings: GameSettings;
		onfinish: (result: RoundResult) => void;
	}
	let { kind, teamNames, settings, onfinish }: Props = $props();

	type Task = CoordTask | LineTask;

	interface TeamState {
		score: number;
		attempts: number;
		hits: number;
		lockedUntil: number;
		feedback: TapFeedback | null;
		recentHits: Array<{ x: number; y: number; id: number }>;
		lastPointTime: number;
		totalHitTimeMs: number;
	}

	const newTeam = (): TeamState => ({
		score: 0,
		attempts: 0,
		hits: 0,
		lockedUntil: 0,
		feedback: null,
		recentHits: [],
		lastPointTime: Date.now(),
		totalHitTimeMs: 0
	});

	const TEAM_INDICES: TeamIdx[] = [0, 1];
	let teams = $state<[TeamState, TeamState]>([newTeam(), newTeam()]);
	let nowMs = $state(Date.now());
	let done = false;
	let feedbackCounter = 0;
	const shared = $derived(settings.gameMode === 'shared');

	function makeTask(teamIdx: TeamIdx, avoid: Array<Task | null>): Task {
		const hits = settings.gameMode === 'shared' ? teams[0].hits + teams[1].hits : teams[teamIdx].hits;
		if (kind === 'coord') {
			return coordTask(hits, settings.halfFrequency, avoid as Array<CoordTask | null>);
		}
		// Schwierigkeit richtet sich nach dem führenden bzw. dem eigenen Trefferstand
		const best =
			settings.gameMode === 'shared' ? Math.max(teams[0].hits, teams[1].hits) : teams[teamIdx].hits;
		return lineTask(best / settings.targetScore, avoid as Array<LineTask | null>);
	}

	function firstTasks(): [Task, Task] {
		const first = makeTask(0, []);
		return [first, settings.gameMode === 'shared' ? first : makeTask(1, [first])];
	}
	let tasks = $state<[Task, Task]>(firstTasks());

	const ticker = setInterval(() => (nowMs = Date.now()), 100);
	onDestroy(() => clearInterval(ticker));

	function clearFeedbackLater(teamIdx: TeamIdx, id: number, ms: number) {
		setTimeout(() => {
			if (teams[teamIdx].feedback?.id === id) teams[teamIdx].feedback = null;
		}, ms);
	}

	function handleTap(teamIdx: TeamIdx, tap: Tap) {
		const team = teams[teamIdx];
		const now = Date.now();
		if (done || now < team.lockedUntil) return;

		team.attempts += 1;
		const id = ++feedbackCounter;

		if (!tap.correct) {
			playTone('miss');
			const deducted = settings.deductPointOnMiss && team.score > 0;
			if (deducted) team.score -= 1;
			const lockMs = Math.round(settings.penaltySeconds * 1000);
			team.lockedUntil = now + lockMs;
			nowMs = now;
			team.feedback = { id, ...tap, deducted };
			clearFeedbackLater(teamIdx, id, Math.max(850, lockMs));
			return;
		}

		team.hits += 1;
		team.score += 1;
		team.totalHitTimeMs += now - team.lastPointTime;
		team.lastPointTime = now;
		team.feedback = { id, ...tap, deducted: false };
		team.recentHits = [...team.recentHits.slice(-4), { x: tap.x, y: tap.y, id }];

		if (team.score >= settings.targetScore) {
			endRound();
			return;
		}
		playTone('hit');
		clearFeedbackLater(teamIdx, id, 750);

		const other: TeamIdx = teamIdx === 0 ? 1 : 0;
		if (shared) {
			const next = makeTask(teamIdx, [tasks[teamIdx]]);
			tasks = [next, next];
			teams[other].lastPointTime = now;
			teams[other].feedback = null;
		} else {
			tasks[teamIdx] = makeTask(teamIdx, [tasks[teamIdx], tasks[other]]);
		}
	}

	const accuracy = (t: TeamState) =>
		t.attempts === 0 ? '–' : `${Math.round((t.hits / t.attempts) * 100)} %`;
	const avgTime = (t: TeamState) =>
		t.hits === 0 ? '–' : `${(t.totalHitTimeMs / t.hits / 1000).toFixed(1).replace('.', ',')} s`;

	/** Runde mit dem aktuellen Stand beenden (auch von außen aufrufbar) */
	export function endRound() {
		if (done) return;
		done = true;
		const details = (t: TeamState) => [`Trefferquote: ${accuracy(t)}`, `Ø Zeit pro Treffer: ${avgTime(t)}`];
		onfinish({
			scores: [teams[0].score, teams[1].score],
			details: [details(teams[0]), details(teams[1])]
		});
	}
</script>

{#if shared}
	<div class="flex justify-center shrink-0">
		<div class="rounded-2xl border-2 border-slate-900/20 bg-white shadow-md px-6 py-2.5 flex items-center gap-4">
			<span class="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500">
				{kind === 'coord' ? 'Gesuchter Punkt:' : 'Gesuchte Zahl:'}
			</span>
			<span class="text-3xl sm:text-4xl font-black tracking-tight tabular-nums">{tasks[0].text}</span>
		</div>
	</div>
{/if}

<div class="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5 min-h-0">
	{#each TEAM_INDICES as idx (idx)}
		{@const team = teams[idx]}
		{@const theme = TEAM_THEMES[idx]}
		{@const task = tasks[idx]}
		{@const lockRemainingMs = Math.max(0, team.lockedUntil - nowMs)}
		<div class="flex flex-col rounded-2xl border-2 {theme.borderClass} bg-white shadow-sm overflow-hidden min-h-0">
			<div class="shrink-0 p-3 sm:px-4 border-b border-slate-200 space-y-2">
				<TeamHeader
					teamIdx={idx}
					name={teamNames[idx]}
					score={team.score}
					target={settings.targetScore}
					note={team.attempts > 0 ? `${accuracy(team)} Treffer` : ''}
				/>
				{#if !shared}
					<div class="flex items-center justify-between rounded-xl border px-4 py-2 {theme.badgeBg}">
						<span class="w-14 text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500">
							Finde:
						</span>
						<span data-testid="task-{idx}" class="text-3xl sm:text-4xl font-black tracking-tight tabular-nums">
							{task.text}
						</span>
						<span class="w-14 text-right text-xs">
							{#if task.kind === 'coord' && (!Number.isInteger(task.x) || !Number.isInteger(task.y))}
								<span class="rounded bg-amber-500/20 text-amber-800 px-1.5 py-0.5 font-bold">,5</span>
							{/if}
						</span>
					</div>
				{/if}
			</div>

			<div class="relative flex-1 flex items-center justify-center p-2 sm:p-3 min-h-0">
				{#if task.kind === 'coord'}
					<CoordBoard
						teamIdx={idx}
						teamName={teamNames[idx]}
						{task}
						feedback={team.feedback}
						recentHits={team.recentHits}
						ontap={(tap) => handleTap(idx, tap)}
					/>
				{:else}
					<LineBoard
						teamName={teamNames[idx]}
						{task}
						feedback={team.feedback}
						ontap={(tap) => handleTap(idx, tap)}
					/>
				{/if}

				{#if lockRemainingMs > 0}
					<div class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-red-600 text-white px-4 py-1.5 text-sm font-bold shadow-lg flex items-center gap-1.5 whitespace-nowrap">
						<X class="h-4 w-4" />
						Kurz gesperrt ({(lockRemainingMs / 1000).toFixed(1).replace('.', ',')} s)
					</div>
				{:else if team.feedback?.correct}
					<div class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-green-600 text-white px-4 py-1.5 text-sm font-bold shadow-lg flex items-center gap-1.5">
						<Check class="h-4 w-4" />
						Richtig!
					</div>
				{/if}
			</div>
		</div>
	{/each}
</div>
