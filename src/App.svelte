<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Calculator,
		ChevronRight,
		Crosshair,
		Divide,
		Flag,
		Maximize2,
		Minimize2,
		MoveHorizontal,
		Play,
		RotateCcw,
		Settings2,
		Trophy,
		Users,
		Volume2,
		VolumeX,
		Zap
	} from '@lucide/svelte';
	import QuizRound from './QuizRound.svelte';
	import Snow from './Snow.svelte';
	import TapRound from './TapRound.svelte';
	import { playTone, setSoundEnabled } from './lib/sound';
	import {
		TEAM_THEMES,
		type GameSettings,
		type HalfFrequency,
		type RoundKind,
		type RoundResult,
		type TeamIdx
	} from './lib/types';

	type Phase = 'setup' | 'intro' | 'countdown' | 'playing' | 'roundEnd' | 'final';

	const ROUNDS: Array<{ kind: RoundKind; title: string; icon: typeof Zap; rules: string[] }> = [
		{
			kind: 'coord',
			title: 'Koordinaten tippen',
			icon: Crosshair,
			rules: ['Findet den gesuchten Punkt im Koordinatensystem und tippt ihn an.']
		},
		{
			kind: 'line',
			title: 'Zahlengerade',
			icon: MoveHorizontal,
			rules: [
				'Tippt die gesuchte Zahl auf der Zahlengeraden an.',
				'Achtung: Die Schritte werden größer – von 1er- bis zu 100er-Schritten!'
			]
		},
		{
			kind: 'arithmetic',
			title: 'Kopfrechnen',
			icon: Calculator,
			rules: [
				'Beide Teams bekommen dieselbe Aufgabe mit vier Antworten.',
				'Die erste richtige Antwort holt den Punkt.',
				'Wer falsch liegt, muss warten – das andere Team darf noch antworten. Keine Minuspunkte!'
			]
		},
		{
			kind: 'divisibility',
			title: 'Teilbarkeit',
			icon: Divide,
			rules: [
				'Findet die teilbare Zahl oder gebt selbst eine passende vierstellige Zahl ein.',
				'Die erste richtige Antwort holt den Punkt.',
				'Wer falsch liegt, muss warten – das andere Team darf noch antworten. Keine Minuspunkte!'
			]
		}
	];
	const TEAM_INDICES: TeamIdx[] = [0, 1];

	// Einstellungen
	let settings = $state<GameSettings>({
		targetScore: 20,
		gameMode: 'independent',
		halfFrequency: 'rare',
		penaltySeconds: 1,
		deductPointOnMiss: true
	});
	let selected = $state([true, true, true, true]);
	let soundEnabled = $state(true);
	let team1Name = $state('Team Blau');
	let team2Name = $state('Team Orange');

	// Wettkampfzustand
	let phase = $state<Phase>('setup');
	let roundPos = $state(0);
	let results = $state<RoundResult[]>([]);
	let countdownValue = $state(3);
	let activeRound = $state<{ endRound: () => void } | null>(null);
	let isFullscreen = $state(false);
	let containerEl = $state<HTMLDivElement | null>(null);
	let countdownTimer: ReturnType<typeof setInterval> | undefined;

	const playlist = $derived(ROUNDS.filter((_, i) => selected[i]));
	const round = $derived(playlist[roundPos]);
	const isLastRound = $derived(roundPos === playlist.length - 1);
	const teamNames = $derived<[string, string]>([
		team1Name.trim() || 'Team Blau',
		team2Name.trim() || 'Team Orange'
	]);
	const totals = $derived(TEAM_INDICES.map((i) => results.reduce((sum, r) => sum + r.scores[i], 0)));
	const roundActive = $derived(phase === 'countdown' || phase === 'playing');

	$effect(() => setSoundEnabled(soundEnabled));

	const leader = (scores: number[]): TeamIdx | null =>
		scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;

	function toggleRound(i: number) {
		// Mindestens eine Runde bleibt ausgewählt
		if (selected[i] && playlist.length === 1) return;
		selected[i] = !selected[i];
	}

	function startMatch() {
		results = [];
		roundPos = 0;
		phase = 'intro';
	}

	function startRound() {
		clearInterval(countdownTimer);
		phase = 'countdown';
		countdownValue = 3;
		playTone('tick');
		countdownTimer = setInterval(() => {
			if (countdownValue > 1) {
				countdownValue -= 1;
				playTone('tick');
			} else {
				clearInterval(countdownTimer);
				phase = 'playing';
				playTone('go');
			}
		}, 750);
	}

	function finishRound(result: RoundResult) {
		results = [...results, result];
		phase = 'roundEnd';
		playTone('win');
	}

	function nextStep() {
		if (isLastRound) {
			phase = 'final';
			playTone('win');
		} else {
			roundPos += 1;
			phase = 'intro';
		}
	}

	function backToSetup() {
		clearInterval(countdownTimer);
		phase = 'setup';
	}

	// Kopfzeilen-Knöpfe brauchen einen zweiten Tipp, damit niemand versehentlich den Wettkampf abbricht
	let armed = $state<string | null>(null);
	let armTimer: ReturnType<typeof setTimeout> | undefined;
	function confirmTap(id: string, action: () => void) {
		clearTimeout(armTimer);
		if (armed === id) {
			armed = null;
			action();
		} else {
			armed = id;
			armTimer = setTimeout(() => (armed = null), 3000);
		}
	}

	async function toggleFullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await containerEl?.requestFullscreen();
		} catch {
			// Vollbild ggf. vom Browser blockiert
		}
	}

	onMount(() => {
		const onFsChange = () => (isFullscreen = Boolean(document.fullscreenElement));
		document.addEventListener('fullscreenchange', onFsChange);
		return () => {
			clearInterval(countdownTimer);
			clearTimeout(armTimer);
			document.removeEventListener('fullscreenchange', onFsChange);
		};
	});

	const headerButton =
		'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition cursor-pointer';
	const primaryButton =
		'w-full h-14 inline-flex items-center justify-center gap-2.5 rounded-xl bg-slate-900 text-white text-lg font-bold shadow-md hover:bg-slate-800 active:scale-[0.99] transition cursor-pointer';
</script>

{#snippet confirmButton(id: string, label: string, Icon: typeof Zap, action: () => void)}
	<button
		type="button"
		aria-label={label}
		onclick={() => confirmTap(id, action)}
		class="{headerButton} {armed === id
			? 'border-red-600 bg-red-600 text-white'
			: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}"
	>
		<Icon class="h-4 w-4" />
		<span class="hidden md:inline">{armed === id ? 'Nochmal tippen' : label}</span>
	</button>
{/snippet}

{#snippet scoreTable()}
	<table class="w-full text-base sm:text-lg tabular-nums">
		<thead>
			<tr class="border-b-2 border-slate-200">
				<th class="py-2 text-left text-sm font-semibold text-slate-500">Runde</th>
				{#each TEAM_INDICES as i}
					<th class="py-2 px-2 text-right font-bold {TEAM_THEMES[i].textAccent}">{teamNames[i]}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each playlist as r, n}
				<tr class="border-b border-slate-100 {results[n] ? '' : 'text-slate-400'}">
					<td class="py-1.5 text-left">{n + 1}. {r.title}</td>
					{#each TEAM_INDICES as i}
						<td class="py-1.5 px-2 text-right {results[n] && leader(results[n].scores) === i ? 'font-black' : ''}">
							{results[n]?.scores[i] ?? '–'}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
		<tfoot>
			<tr class="border-t-2 border-slate-300 text-2xl font-black">
				<td class="py-2 text-left">Gesamt</td>
				{#each TEAM_INDICES as i}
					<td data-testid="total-{i}" class="py-2 px-2 text-right {TEAM_THEMES[i].textAccent}">{totals[i]}</td>
				{/each}
			</tr>
		</tfoot>
	</table>
{/snippet}

<div
	bind:this={containerEl}
	class="relative flex flex-col w-full h-screen overflow-hidden bg-slate-50 text-slate-900 select-none p-3 sm:p-4"
>
	<!-- Obere Steuerungsleiste -->
	<header class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 shrink-0">
		<div class="flex items-center gap-3">
			<span class="font-extrabold text-lg sm:text-xl tracking-tight">Weihnachts-Duell</span>
			{#if phase !== 'setup' && phase !== 'final'}
				<span class="hidden md:inline text-sm font-semibold text-slate-600">
					Runde {roundPos + 1} von {playlist.length}: {round.title}
				</span>
			{/if}
		</div>

		{#if phase !== 'setup' && phase !== 'final'}
			<div class="flex items-center gap-2 text-sm sm:text-base font-bold tabular-nums" aria-label="Gesamtstand">
				<span class="text-slate-500 font-semibold">Gesamt</span>
				<span class="rounded-lg px-2.5 py-0.5 {TEAM_THEMES[0].headerBg}">{totals[0]}</span>
				<span>:</span>
				<span class="rounded-lg px-2.5 py-0.5 {TEAM_THEMES[1].headerBg}">{totals[1]}</span>
			</div>
		{/if}

		<div class="flex items-center gap-1.5 sm:gap-2">
			{#if phase === 'playing'}
				{@render confirmButton('end', 'Runde beenden', Flag, () => activeRound?.endRound())}
			{/if}
			{#if roundActive}
				{@render confirmButton('restart', 'Runde neu', RotateCcw, startRound)}
			{/if}
			{#if phase !== 'setup' && phase !== 'final'}
				{@render confirmButton('setup', 'Abbrechen', Settings2, backToSetup)}
			{/if}
			<button
				type="button"
				onclick={() => (soundEnabled = !soundEnabled)}
				class="{headerButton} border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
				title={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
			>
				{#if soundEnabled}<Volume2 class="h-5 w-4" />{:else}<VolumeX class="h-5 w-4 text-slate-400" />{/if}
			</button>
			<button
				type="button"
				onclick={toggleFullscreen}
				class="{headerButton} border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
				title={isFullscreen ? 'Vollbild beenden' : 'Whiteboard-Vollbild'}
			>
				{#if isFullscreen}<Minimize2 class="h-5 w-4" />{:else}<Maximize2 class="h-5 w-4" />{/if}
				<span class="hidden md:inline">{isFullscreen ? 'Beenden' : 'Vollbild'}</span>
			</button>
		</div>
	</header>

	{#if phase !== 'playing'}<Snow />{/if}

	{#if phase === 'setup'}
		<div class="relative flex-1 flex overflow-y-auto py-4">
			<div class="m-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-lg p-6 sm:p-8 space-y-6">
				<div class="text-center space-y-1.5">
					<h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Das große Weihnachts-Duell</h1>
					<p class="text-slate-500 text-sm sm:text-base">
						Zwei Teams, vier Mathe-Runden, ein Whiteboard. Am Ende gewinnt das Team mit den meisten Punkten.
					</p>
				</div>

				<!-- Teamnamen -->
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div class="rounded-xl border-2 border-blue-500/30 bg-blue-50/50 p-3.5 space-y-1.5">
						<label for="team1-input" class="text-xs font-semibold uppercase tracking-wider text-blue-700">
							Linkes Spielfeld
						</label>
						<input
							id="team1-input"
							type="text"
							bind:value={team1Name}
							maxlength={20}
							class="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
					</div>

					<div class="rounded-xl border-2 border-orange-500/30 bg-orange-50/50 p-3.5 space-y-1.5">
						<label for="team2-input" class="text-xs font-semibold uppercase tracking-wider text-orange-700">
							Rechtes Spielfeld
						</label>
						<input
							id="team2-input"
							type="text"
							bind:value={team2Name}
							maxlength={20}
							class="w-full rounded-lg border border-orange-200 bg-white px-3 py-2 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
						/>
					</div>
				</div>

				<!-- Rundenauswahl -->
				<div class="space-y-2">
					<span class="text-sm font-semibold text-slate-700 block">Runden</span>
					<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
						{#each ROUNDS as round, i}
							{@const on = selected[i]}
							{@const Icon = round.icon}
							<button
								type="button"
								aria-pressed={on}
								onclick={() => toggleRound(i)}
								class="rounded-xl border-2 p-3 text-left transition-all cursor-pointer {on
									? 'border-slate-900 bg-slate-900/5 text-slate-900'
									: 'border-slate-200 text-slate-400 hover:bg-slate-50'}"
							>
								<Icon class="h-5 w-5 mb-1" />
								<div class="text-sm font-semibold">{round.title}</div>
							</button>
						{/each}
					</div>
				</div>

				<!-- Zielpunktzahl -->
				<div class="space-y-2">
					<div class="flex items-center justify-between">
						<span class="text-sm font-semibold text-slate-700">Punkte pro Runde</span>
						<span class="text-sm font-bold text-slate-900">{settings.targetScore} Punkte</span>
					</div>
					<div class="grid grid-cols-5 gap-2">
						{#each [5, 10, 15, 20, 25] as preset}
							<button
								type="button"
								onclick={() => (settings.targetScore = preset)}
								class="rounded-xl border py-2.5 text-base font-bold transition-all cursor-pointer {settings.targetScore === preset
									? 'border-slate-900 bg-slate-900 text-white shadow-sm'
									: 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100'}"
							>
								{preset}
							</button>
						{/each}
					</div>
				</div>

				<details class="rounded-xl border border-slate-200 p-4">
					<summary class="cursor-pointer text-sm font-semibold text-slate-700">
						Weitere Einstellungen für die Tipp-Runden (1 und 2)
					</summary>
					<div class="pt-4 space-y-6">
				<!-- Spielmodus -->
				<div class="space-y-2">
					<span class="text-sm font-semibold text-slate-700 block">Spielmodus</span>
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
						<button
							type="button"
							onclick={() => (settings.gameMode = 'independent')}
							class="flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer {settings.gameMode === 'independent'
								? 'border-slate-900 bg-slate-900/5'
								: 'border-slate-200 hover:bg-slate-50'}"
						>
							<div class="mt-0.5 rounded-lg bg-slate-900/10 p-2 text-slate-900">
								<Zap class="h-5 w-5" />
							</div>
							<div>
								<div class="font-semibold text-sm text-slate-900">Eigenes Tempo (Multi-Touch)</div>
								<div class="text-xs text-slate-500 mt-0.5">
									Jedes Team bekommt eigene, unterschiedliche Aufgaben – kein Abgucken möglich!
								</div>
							</div>
						</button>

						<button
							type="button"
							onclick={() => (settings.gameMode = 'shared')}
							class="flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer {settings.gameMode === 'shared'
								? 'border-slate-900 bg-slate-900/5'
								: 'border-slate-200 hover:bg-slate-50'}"
						>
							<div class="mt-0.5 rounded-lg bg-slate-900/10 p-2 text-slate-900">
								<Users class="h-5 w-5" />
							</div>
							<div>
								<div class="font-semibold text-sm text-slate-900">Gemeinsame Aufgabe</div>
								<div class="text-xs text-slate-500 mt-0.5">
									Beide suchen dasselbe – wer zuerst richtig tippt, holt den Punkt!
								</div>
							</div>
						</button>
					</div>
				</div>

				<!-- Halbe Zahlen & Fehlklick-Sperre -->
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div class="space-y-2">
						<span class="text-sm font-semibold text-slate-700 block">Koordinaten mit ,5</span>
						<div class="grid grid-cols-3 gap-1.5">
							{#each [
								{ id: 'rare', label: 'Selten' },
								{ id: 'never', label: 'Aus' },
								{ id: 'often', label: 'Häufig' }
							] as opt}
								<button
									type="button"
									onclick={() => (settings.halfFrequency = opt.id as HalfFrequency)}
									class="rounded-lg border py-2 text-sm font-semibold transition-all cursor-pointer {settings.halfFrequency === opt.id
										? 'border-slate-900 bg-slate-900 text-white'
										: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'}"
								>
									{opt.label}
								</button>
							{/each}
						</div>
					</div>

					<div class="space-y-2">
						<span class="text-sm font-semibold text-slate-700 block">Sperre bei Fehlklick</span>
						<div class="grid grid-cols-3 gap-1.5">
							{#each [
								{ val: 0, label: 'Keine' },
								{ val: 1.0, label: '1 Sek.' },
								{ val: 2.0, label: '2 Sek.' }
							] as opt}
								<button
									type="button"
									onclick={() => (settings.penaltySeconds = opt.val)}
									class="rounded-lg border py-2 text-sm font-semibold transition-all cursor-pointer {settings.penaltySeconds === opt.val
										? 'border-slate-900 bg-slate-900 text-white'
										: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'}"
								>
									{opt.label}
								</button>
							{/each}
						</div>
					</div>
				</div>

				<!-- Punktabzug Option -->
				<label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 cursor-pointer hover:bg-slate-100/70 transition">
					<div>
						<div class="text-sm font-semibold text-slate-800">Punktabzug bei Fehlklick (−1 Punkt)</div>
						<div class="text-xs text-slate-500">Zieht bei einem falsch gesetzten Punkt 1 Punkt ab (mindestens 0).</div>
					</div>
					<input
						type="checkbox"
						bind:checked={settings.deductPointOnMiss}
						class="h-5 w-5 rounded border-slate-300 accent-slate-900 shrink-0"
					/>
				</label>
					</div>
				</details>

				<button type="button" onclick={startMatch} class={primaryButton}>
					<Play class="h-5 w-5 fill-current" />
					Wettkampf starten
				</button>
			</div>
		</div>
	{:else if phase === 'intro'}
		{@const Icon = round.icon}
		<div class="relative flex-1 flex overflow-y-auto py-4">
			<div class="m-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-lg p-6 sm:p-10 space-y-6">
				<div class="text-center space-y-3">
					<Icon class="h-14 w-14 mx-auto" />
					<div class="font-semibold text-slate-500">Runde {roundPos + 1} von {playlist.length}</div>
					<h1 class="text-4xl sm:text-5xl font-black tracking-tight">{round.title}</h1>
				</div>
				<ul class="list-disc pl-6 space-y-2 text-lg sm:text-xl text-slate-700">
					{#each round.rules as rule}<li>{rule}</li>{/each}
					{#if (round.kind === 'coord' || round.kind === 'line') && settings.deductPointOnMiss}
						<li>Vorsicht: Ein falscher Tipp kostet einen Punkt.</li>
					{/if}
					<li>
						Die Runde endet, sobald ein Team {settings.targetScore} Punkte hat. Das andere Team behält seine Punkte.
					</li>
				</ul>
				<button type="button" onclick={startRound} class={primaryButton}>
					<Play class="h-5 w-5 fill-current" />
					Runde {roundPos + 1} starten
				</button>
			</div>
		</div>
	{:else if phase === 'countdown'}
		<div class="relative flex-1 flex flex-col items-center justify-center gap-3">
			<div class="text-lg font-semibold text-slate-500">Macht euch bereit!</div>
			<div class="text-9xl font-black tabular-nums animate-pulse">{countdownValue}</div>
		</div>
	{:else if phase === 'playing'}
		<main class="flex-1 flex flex-col min-h-0 pt-3 gap-3">
			{#if round.kind === 'coord' || round.kind === 'line'}
				<TapRound bind:this={activeRound} kind={round.kind} {teamNames} {settings} onfinish={finishRound} />
			{:else}
				<QuizRound bind:this={activeRound} kind={round.kind} {teamNames} {settings} onfinish={finishRound} />
			{/if}
		</main>
	{:else}
		{@const final = phase === 'final'}
		{@const last = results[results.length - 1]}
		{@const win = leader(final ? totals : last.scores)}
		<div class="relative flex-1 flex overflow-y-auto py-4">
			<div class="m-auto w-full max-w-2xl rounded-3xl border-2 {win === null ? 'border-slate-300' : TEAM_THEMES[win].borderClass} bg-white shadow-xl p-6 sm:p-8 space-y-5">
				<div class="text-center space-y-2">
					<div class="inline-flex h-16 w-16 items-center justify-center rounded-2xl {win === null ? 'bg-slate-700 text-white' : TEAM_THEMES[win].headerBg}">
						<Trophy class="h-9 w-9" />
					</div>
					<div class="font-semibold text-slate-500">
						{final ? 'Endstand' : `Runde ${roundPos + 1}: ${round.title}`}
					</div>
					<h2 class="text-3xl sm:text-5xl font-black {win === null ? '' : TEAM_THEMES[win].textAccent}">
						{#if win === null}
							Unentschieden!
						{:else}
							{teamNames[win]} gewinnt{final ? ' das Weihnachts-Duell!' : ' die Runde!'}
						{/if}
					</h2>
				</div>

				{#if !final}
					<div class="grid grid-cols-2 gap-3">
						{#each TEAM_INDICES as i}
							<div class="rounded-2xl border p-4 {TEAM_THEMES[i].badgeBg}">
								<div class="font-bold text-sm truncate {TEAM_THEMES[i].textAccent}">{teamNames[i]}</div>
								<div class="text-3xl font-black tabular-nums">+{last.scores[i]}</div>
								{#each last.details[i] as line}<div class="text-sm text-slate-600">{line}</div>{/each}
							</div>
						{/each}
					</div>
				{/if}

				{@render scoreTable()}

				{#if final}
					<div class="flex flex-col sm:flex-row gap-3">
						<button type="button" onclick={startMatch} class={primaryButton}>
							<RotateCcw class="h-5 w-5" />
							Nochmal spielen
						</button>
						<button type="button" onclick={backToSetup} class="w-full h-14 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-lg font-semibold hover:bg-slate-100 transition cursor-pointer">
							<Settings2 class="h-5 w-5" />
							Einstellungen
						</button>
					</div>
				{:else}
					<button type="button" onclick={nextStep} class={primaryButton}>
						{isLastRound ? 'Zum Endstand' : `Weiter zu Runde ${roundPos + 2}`}
						<ChevronRight class="h-5 w-5" />
					</button>
				{/if}
			</div>
		</div>
	{/if}
</div>
