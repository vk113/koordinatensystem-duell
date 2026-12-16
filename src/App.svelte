<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Maximize2,
		Minimize2,
		Play,
		RotateCcw,
		Settings2,
		Trophy,
		Volume2,
		VolumeX,
		Zap,
		Users,
		Check,
		X
	} from '@lucide/svelte';

	type GamePhase = 'setup' | 'countdown' | 'playing' | 'finished';
	type GameMode = 'independent' | 'shared';
	type HalfFrequency = 'rare' | 'never' | 'often';

	interface CoordPoint {
		x: number;
		y: number;
		label: string;
	}

	interface ClickFeedback {
		id: number;
		x: number;
		y: number;
		targetX: number;
		targetY: number;
		correct: boolean;
		deducted: boolean;
		snappedX: number;
		snappedY: number;
	}

	interface TeamState {
		name: string;
		score: number;
		attempts: number;
		hits: number;
		queueIndex: number;
		lockedUntil: number;
		feedback: ClickFeedback | null;
		recentHits: Array<{ x: number; y: number; id: number }>;
		lastPointTime: number;
		totalHitTimeMs: number;
	}

	// Einstellungen
	let targetScore = $state(10);
	let gameMode = $state<GameMode>('independent');
	let halfFrequency = $state<HalfFrequency>('rare');
	let penaltySeconds = $state(1.0);
	let deductPointOnMiss = $state(true);
	let soundEnabled = $state(true);
	let team1Name = $state('Team Blau');
	let team2Name = $state('Team Orange');

	// Spielzustand
	let phase = $state<GamePhase>('setup');
	let countdownValue = $state(3);
	let winner = $state<0 | 1 | null>(null);
	let sharedSequence = $state<CoordPoint[]>([]);
	let teamSequences = $state<[CoordPoint[], CoordPoint[]]>([[], []]);
	let sharedIndex = $state(0);
	let nowMs = $state(Date.now());
	let isFullscreen = $state(false);
	let containerEl = $state<HTMLDivElement | null>(null);

	let feedbackCounter = 0;

	let teams = $state<[TeamState, TeamState]>([
		createEmptyTeam('Team Blau'),
		createEmptyTeam('Team Orange')
	]);

	// SVG-Geometrie für Koordinatensystem -5 bis +5
	const MIN_COORD = -5;
	const MAX_COORD = 5;
	const SVG_SIZE = 560;
	const PAD = 44;
	const PLOT_SIZE = SVG_SIZE - 2 * PAD;
	const UNIT = PLOT_SIZE / (MAX_COORD - MIN_COORD);

	const INTEGER_TICKS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];
	const POINT_LABELS = 'ABCDEFGHKLMNPQRSTUVWXYZ';

	let audioCtx: AudioContext | null = null;

	function createEmptyTeam(name: string): TeamState {
		return {
			name,
			score: 0,
			attempts: 0,
			hits: 0,
			queueIndex: 0,
			lockedUntil: 0,
			feedback: null,
			recentHits: [],
			lastPointTime: 0,
			totalHitTimeMs: 0
		};
	}

	function coordToSvgX(x: number): number {
		return PAD + (x - MIN_COORD) * UNIT;
	}

	function coordToSvgY(y: number): number {
		return PAD + (MAX_COORD - y) * UNIT;
	}

	function formatCoord(val: number): string {
		const isNeg = val < 0;
		const absStr = Number.isInteger(val)
			? String(Math.abs(val))
			: Math.abs(val).toFixed(1).replace('.', ',');
		return isNeg ? `−${absStr}` : absStr;
	}

	function formatPoint(p: CoordPoint): string {
		return `${p.label}(${formatCoord(p.x)} | ${formatCoord(p.y)})`;
	}

	function getCurrentPoint(teamIdx: 0 | 1): CoordPoint | null {
		if (gameMode === 'shared') {
			if (sharedIndex >= sharedSequence.length) {
				extendSharedSequence(25);
			}
			return sharedSequence[sharedIndex] ?? null;
		}
		const idx = teams[teamIdx].queueIndex;
		if (idx >= teamSequences[teamIdx].length) {
			extendTeamSequences(25);
		}
		return teamSequences[teamIdx][idx] ?? null;
	}

	function generateRandomPoint(
		prev: CoordPoint | null,
		index: number,
		avoid: CoordPoint | null = null
	): CoordPoint {
		const halfProb = halfFrequency === 'never' ? 0 : halfFrequency === 'rare' ? 0.18 : 0.48;

		for (let tries = 0; tries < 60; tries++) {
			const useHalf = Math.random() < halfProb;
			let x: number;
			let y: number;

			if (!useHalf) {
				x = Math.floor(Math.random() * 11) - 5;
				y = Math.floor(Math.random() * 11) - 5;
			} else {
				const mode = Math.random();
				const randomHalf = () => Math.floor(Math.random() * 10) - 5 + 0.5;
				const randomInt = () => Math.floor(Math.random() * 11) - 5;

				if (mode < 0.42) {
					x = randomHalf();
					y = randomInt();
				} else if (mode < 0.84) {
					x = randomInt();
					y = randomHalf();
				} else {
					x = randomHalf();
					y = randomHalf();
				}
			}

			if (prev && prev.x === x && prev.y === y) continue;
			if (avoid && avoid.x === x && avoid.y === y) continue;
			if (x === 0 && y === 0 && Math.random() < 0.7) continue;

			const label = POINT_LABELS[index % POINT_LABELS.length];
			return { x, y, label };
		}

		return { x: 2, y: -3, label: POINT_LABELS[index % POINT_LABELS.length] };
	}

	function extendSharedSequence(count: number) {
		const next = [...sharedSequence];
		for (let i = 0; i < count; i++) {
			const prev = next.length > 0 ? next[next.length - 1] : null;
			next.push(generateRandomPoint(prev, next.length));
		}
		sharedSequence = next;
	}

	function extendTeamSequences(count: number) {
		const seq0 = [...teamSequences[0]];
		const seq1 = [...teamSequences[1]];
		for (let i = 0; i < count; i++) {
			const prev0 = seq0.length > 0 ? seq0[seq0.length - 1] : null;
			const p0 = generateRandomPoint(prev0, seq0.length);
			seq0.push(p0);

			const prev1 = seq1.length > 0 ? seq1[seq1.length - 1] : null;
			const p1 = generateRandomPoint(prev1, seq1.length, p0);
			seq1.push(p1);
		}
		teamSequences = [seq0, seq1];
	}

	function playTone(type: 'hit' | 'miss' | 'tick' | 'go' | 'win') {
		if (!soundEnabled || typeof window === 'undefined') return;
		try {
			if (!audioCtx) {
				const AudioContextCtor =
					window.AudioContext ||
					(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
				if (!AudioContextCtor) return;
				audioCtx = new AudioContextCtor();
			}
			if (audioCtx.state === 'suspended') {
				audioCtx.resume();
			}
			const t = audioCtx.currentTime;

			if (type === 'hit') {
				const osc = audioCtx.createOscillator();
				const gain = audioCtx.createGain();
				osc.type = 'triangle';
				osc.frequency.setValueAtTime(523.25, t);
				osc.frequency.exponentialRampToValueAtTime(783.99, t + 0.11);
				gain.gain.setValueAtTime(0.16, t);
				gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
				osc.connect(gain);
				gain.connect(audioCtx.destination);
				osc.start(t);
				osc.stop(t + 0.23);
			} else if (type === 'miss') {
				const osc = audioCtx.createOscillator();
				const gain = audioCtx.createGain();
				osc.type = 'sawtooth';
				osc.frequency.setValueAtTime(210, t);
				osc.frequency.exponentialRampToValueAtTime(140, t + 0.16);
				gain.gain.setValueAtTime(0.11, t);
				gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
				osc.connect(gain);
				gain.connect(audioCtx.destination);
				osc.start(t);
				osc.stop(t + 0.21);
			} else if (type === 'tick') {
				const osc = audioCtx.createOscillator();
				const gain = audioCtx.createGain();
				osc.type = 'sine';
				osc.frequency.setValueAtTime(440, t);
				gain.gain.setValueAtTime(0.1, t);
				gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
				osc.connect(gain);
				gain.connect(audioCtx.destination);
				osc.start(t);
				osc.stop(t + 0.13);
			} else if (type === 'go') {
				const osc = audioCtx.createOscillator();
				const gain = audioCtx.createGain();
				osc.type = 'triangle';
				osc.frequency.setValueAtTime(880, t);
				gain.gain.setValueAtTime(0.16, t);
				gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
				osc.connect(gain);
				gain.connect(audioCtx.destination);
				osc.start(t);
				osc.stop(t + 0.3);
			} else if (type === 'win') {
				const notes = [523.25, 659.25, 783.99, 1046.5];
				notes.forEach((freq, i) => {
					if (!audioCtx) return;
					const osc = audioCtx.createOscillator();
					const gain = audioCtx.createGain();
					osc.type = 'triangle';
					osc.frequency.setValueAtTime(freq, t + i * 0.1);
					gain.gain.setValueAtTime(0.15, t + i * 0.1);
					gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 0.35);
					osc.connect(gain);
					gain.connect(audioCtx.destination);
					osc.start(t + i * 0.1);
					osc.stop(t + i * 0.1 + 0.36);
				});
			}
		} catch {
			// Audio optional
		}
	}

	let countdownTimer: ReturnType<typeof setInterval> | null = null;

	function startGame() {
		if (countdownTimer) {
			clearInterval(countdownTimer);
			countdownTimer = null;
		}
		winner = null;
		sharedIndex = 0;
		sharedSequence = [];
		teamSequences = [[], []];
		const initialCount = Math.max(targetScore * 2 + 10, 40);
		extendSharedSequence(initialCount);
		extendTeamSequences(initialCount);

		teams = [
			createEmptyTeam(team1Name.trim() || 'Team Blau'),
			createEmptyTeam(team2Name.trim() || 'Team Orange')
		];

		phase = 'countdown';
		countdownValue = 3;
		playTone('tick');

		countdownTimer = setInterval(() => {
			if (countdownValue > 1) {
				countdownValue -= 1;
				playTone('tick');
			} else {
				if (countdownTimer) {
					clearInterval(countdownTimer);
					countdownTimer = null;
				}
				const startTime = Date.now();
				teams[0].lastPointTime = startTime;
				teams[1].lastPointTime = startTime;
				phase = 'playing';
				playTone('go');
			}
		}, 750);
	}

	function backToSetup() {
		if (countdownTimer) {
			clearInterval(countdownTimer);
			countdownTimer = null;
		}
		phase = 'setup';
		winner = null;
	}

	function handleBoardPointerDown(teamIdx: 0 | 1, event: PointerEvent) {
		if (phase !== 'playing') return;

		const team = teams[teamIdx];
		const now = Date.now();
		if (now < team.lockedUntil) return;

		const svg = event.currentTarget as SVGSVGElement;
		const rect = svg.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) return;

		const svgX = ((event.clientX - rect.left) / rect.width) * SVG_SIZE;
		const svgY = ((event.clientY - rect.top) / rect.height) * SVG_SIZE;

		const mathX = MIN_COORD + (svgX - PAD) / UNIT;
		const mathY = MAX_COORD - (svgY - PAD) / UNIT;

		if (
			mathX < MIN_COORD - 0.6 ||
			mathX > MAX_COORD + 0.6 ||
			mathY < MIN_COORD - 0.6 ||
			mathY > MAX_COORD + 0.6
		) {
			return;
		}

		const target = getCurrentPoint(teamIdx);
		if (!target) return;

		const snappedX = Math.max(MIN_COORD, Math.min(MAX_COORD, Math.round(mathX * 2) / 2));
		const snappedY = Math.max(MIN_COORD, Math.min(MAX_COORD, Math.round(mathY * 2) / 2));

		const dist = Math.hypot(mathX - target.x, mathY - target.y);
		const targetHasHalf = !Number.isInteger(target.x) || !Number.isInteger(target.y);
		const tolerance = targetHasHalf ? 0.36 : 0.42;
		const isCorrect =
			dist <= tolerance &&
			(targetHasHalf
				? snappedX === target.x && snappedY === target.y
				: Math.round(mathX) === target.x && Math.round(mathY) === target.y);

		team.attempts += 1;
		const fbId = ++feedbackCounter;

		if (isCorrect) {
			team.hits += 1;
			team.score += 1;
			team.totalHitTimeMs += Math.max(0, now - team.lastPointTime);
			team.lastPointTime = now;

			team.feedback = {
				id: fbId,
				x: target.x,
				y: target.y,
				targetX: target.x,
				targetY: target.y,
				correct: true,
				deducted: false,
				snappedX: target.x,
				snappedY: target.y
			};
			team.recentHits = [...team.recentHits.slice(-4), { x: target.x, y: target.y, id: fbId }];

			if (team.score >= targetScore) {
				winner = teamIdx;
				phase = 'finished';
				playTone('win');
				return;
			}

			playTone('hit');

			if (gameMode === 'shared') {
				sharedIndex += 1;
				teams[0].lastPointTime = now;
				teams[1].lastPointTime = now;
			} else {
				team.queueIndex += 1;
			}

			setTimeout(() => {
				if (teams[teamIdx].feedback?.id === fbId) {
					teams[teamIdx].feedback = null;
				}
			}, 750);
		} else {
			playTone('miss');
			const deducted = deductPointOnMiss && team.score > 0;
			if (deducted) {
				team.score -= 1;
			}
			const lockMs = Math.round(penaltySeconds * 1000);
			if (lockMs > 0) {
				team.lockedUntil = now + lockMs;
			}
			team.feedback = {
				id: fbId,
				x: Math.max(MIN_COORD, Math.min(MAX_COORD, mathX)),
				y: Math.max(MIN_COORD, Math.min(MAX_COORD, mathY)),
				targetX: target.x,
				targetY: target.y,
				correct: false,
				deducted,
				snappedX,
				snappedY
			};

			setTimeout(() => {
				if (teams[teamIdx].feedback?.id === fbId) {
					teams[teamIdx].feedback = null;
				}
			}, Math.max(850, lockMs));
		}
	}

	async function toggleFullscreen() {
		if (typeof document === 'undefined' || !containerEl) return;
		try {
			if (!document.fullscreenElement) {
				await containerEl.requestFullscreen();
			} else {
				await document.exitFullscreen();
			}
		} catch {
			// Fullscreen ggf. vom Browser blockiert
		}
	}

	function accuracy(team: TeamState): number {
		if (team.attempts === 0) return 100;
		return Math.round((team.hits / team.attempts) * 100);
	}

	function avgSeconds(team: TeamState): string {
		if (team.hits === 0) return '–';
		return (team.totalHitTimeMs / team.hits / 1000).toFixed(1).replace('.', ',') + ' s';
	}

	onMount(() => {
		const interval = setInterval(() => {
			nowMs = Date.now();
		}, 100);

		const onFsChange = () => {
			isFullscreen = Boolean(document.fullscreenElement);
		};
		document.addEventListener('fullscreenchange', onFsChange);

		return () => {
			clearInterval(interval);
			if (countdownTimer) clearInterval(countdownTimer);
			document.removeEventListener('fullscreenchange', onFsChange);
		};
	});

	const teamThemes = [
		{
			accent: '#2563eb',
			borderClass: 'border-blue-500/40',
			headerBg: 'bg-blue-600 text-white',
			badgeBg: 'bg-blue-50 border-blue-200',
			textAccent: 'text-blue-700',
			progressBg: 'bg-blue-600'
		},
		{
			accent: '#ea580c',
			borderClass: 'border-orange-500/40',
			headerBg: 'bg-orange-600 text-white',
			badgeBg: 'bg-orange-50 border-orange-200',
			textAccent: 'text-orange-700',
			progressBg: 'bg-orange-600'
		}
	] as const;
</script>

<div
	bind:this={containerEl}
	class="flex flex-col w-full h-screen overflow-hidden bg-slate-50 text-slate-900 select-none p-3 sm:p-4"
>
	<!-- Obere Steuerungsleiste -->
	<header class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 shrink-0">
		<div class="flex items-center gap-2 sm:gap-3">
			<span class="font-extrabold text-lg sm:text-xl tracking-tight text-slate-900">
				Koordinatensystem-Duell
			</span>
			{#if phase === 'playing' || phase === 'countdown'}
				<span class="hidden md:inline-flex items-center rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
					Ziel: {targetScore} Punkte · {gameMode === 'independent' ? 'Eigenes Tempo' : 'Gemeinsamer Punkt'}
				</span>
			{/if}
		</div>

		<div class="flex items-center gap-1.5 sm:gap-2">
			{#if phase === 'playing' || phase === 'countdown' || phase === 'finished'}
				<button
					type="button"
					onclick={startGame}
					class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
				>
					<RotateCcw class="h-4 w-4" />
					<span class="hidden sm:inline">Neustart</span>
				</button>
				<button
					type="button"
					onclick={backToSetup}
					class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
				>
					<Settings2 class="h-4 w-4" />
					<span class="hidden sm:inline">Einstellungen</span>
				</button>
			{/if}

			<button
				type="button"
				onclick={() => (soundEnabled = !soundEnabled)}
				class="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition cursor-pointer"
				title={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
			>
				{#if soundEnabled}
					<Volume2 class="h-4 w-4" />
				{:else}
					<VolumeX class="h-4 w-4 text-slate-400" />
				{/if}
			</button>

			<button
				type="button"
				onclick={toggleFullscreen}
				class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
				title={isFullscreen ? 'Vollbild beenden' : 'Whiteboard-Vollbild'}
			>
				{#if isFullscreen}
					<Minimize2 class="h-4 w-4" />
					<span class="hidden sm:inline">Beenden</span>
				{:else}
					<Maximize2 class="h-4 w-4" />
					<span class="hidden sm:inline">Vollbild</span>
				{/if}
			</button>
		</div>
	</header>

	<!-- SETUP-ANSICHT -->
	{#if phase === 'setup'}
		<div class="flex-1 flex items-center justify-center overflow-y-auto py-4">
			<div class="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-lg p-6 sm:p-8 space-y-6">
				<div class="text-center space-y-1.5">
					<h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
						Wer findet die Punkte am schnellsten?
					</h1>
					<p class="text-slate-500 text-sm sm:text-base">
						Zwei Koordinatensysteme (−5 bis +5) nebeneinander für das interaktive Whiteboard. Beide Teams können gleichzeitig tippen!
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

				<!-- Zielpunktzahl -->
				<div class="space-y-2">
					<div class="flex items-center justify-between">
						<span class="text-sm font-semibold text-slate-700">Punkte bis zum Sieg</span>
						<span class="text-sm font-bold text-slate-900">{targetScore} Punkte</span>
					</div>
					<div class="grid grid-cols-5 gap-2">
						{#each [5, 10, 15, 20, 25] as preset}
							<button
								type="button"
								onclick={() => (targetScore = preset)}
								class="rounded-xl border py-2.5 text-base font-bold transition-all cursor-pointer {targetScore === preset
									? 'border-slate-900 bg-slate-900 text-white shadow-sm'
									: 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100'}"
							>
								{preset}
							</button>
						{/each}
					</div>
				</div>

				<!-- Spielmodus -->
				<div class="space-y-2">
					<span class="text-sm font-semibold text-slate-700 block">Spielmodus</span>
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
						<button
							type="button"
							onclick={() => (gameMode = 'independent')}
							class="flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer {gameMode === 'independent'
								? 'border-slate-900 bg-slate-900/5'
								: 'border-slate-200 hover:bg-slate-50'}"
						>
							<div class="mt-0.5 rounded-lg bg-slate-900/10 p-2 text-slate-900">
								<Zap class="h-5 w-5" />
							</div>
							<div>
								<div class="font-semibold text-sm text-slate-900">Eigenes Tempo (Multi-Touch)</div>
								<div class="text-xs text-slate-500 mt-0.5">
									Jedes Team bekommt eigene, unterschiedliche Punkte – kein Abgucken möglich!
								</div>
							</div>
						</button>

						<button
							type="button"
							onclick={() => (gameMode = 'shared')}
							class="flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer {gameMode === 'shared'
								? 'border-slate-900 bg-slate-900/5'
								: 'border-slate-200 hover:bg-slate-50'}"
						>
							<div class="mt-0.5 rounded-lg bg-slate-900/10 p-2 text-slate-900">
								<Users class="h-5 w-5" />
							</div>
							<div>
								<div class="font-semibold text-sm text-slate-900">Gemeinsamer Punkt</div>
								<div class="text-xs text-slate-500 mt-0.5">
									Beide suchen denselben Punkt – wer zuerst richtig tippt, holt den Punkt!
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
									onclick={() => (halfFrequency = opt.id as HalfFrequency)}
									class="rounded-lg border py-2 text-sm font-semibold transition-all cursor-pointer {halfFrequency === opt.id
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
									onclick={() => (penaltySeconds = opt.val)}
									class="rounded-lg border py-2 text-sm font-semibold transition-all cursor-pointer {penaltySeconds === opt.val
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
						bind:checked={deductPointOnMiss}
						class="h-5 w-5 rounded border-slate-300 accent-slate-900 shrink-0"
					/>
				</label>

				<!-- Start-Button -->
				<div class="pt-1">
					<button
						type="button"
						onclick={startGame}
						class="w-full h-14 inline-flex items-center justify-center gap-2.5 rounded-xl bg-slate-900 text-white text-lg font-bold shadow-md hover:bg-slate-800 active:scale-[0.99] transition cursor-pointer"
					>
						<Play class="h-5 w-5 fill-current" />
						Spiel starten
					</button>
				</div>
			</div>
		</div>

	<!-- SPIELFELD -->
	{:else}
		<div class="relative flex-1 flex flex-col min-h-0 pt-3 gap-3">
			{#if gameMode === 'shared'}
				{@const sharedPoint = getCurrentPoint(0)}
				<div class="flex items-center justify-center shrink-0">
					<div class="rounded-2xl border-2 border-slate-900/20 bg-white shadow-md px-6 py-2.5 flex items-center gap-4">
						<span class="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500">
							Gesuchter Punkt:
						</span>
						{#if sharedPoint}
							<span class="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-slate-900">
								{formatPoint(sharedPoint)}
							</span>
						{/if}
					</div>
				</div>
			{/if}

			<div class="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-5 min-h-0">
				{#each [0, 1] as teamIdx (teamIdx)}
					{@const idx = teamIdx as 0 | 1}
					{@const team = teams[idx]}
					{@const theme = teamThemes[idx]}
					{@const currentPoint = getCurrentPoint(idx)}
					{@const lockRemainingMs = Math.max(0, team.lockedUntil - nowMs)}
					{@const isLocked = lockRemainingMs > 0}
					{@const progressPct = Math.min(100, (team.score / targetScore) * 100)}

					<div class="flex flex-col rounded-2xl border-2 {theme.borderClass} bg-white shadow-sm overflow-hidden min-h-0">
						<!-- Team-Header -->
						<div class="shrink-0 p-3 sm:px-4 sm:py-3 border-b border-slate-200 space-y-2">
							<div class="flex items-center justify-between gap-3">
								<div class="flex items-center gap-2.5 min-w-0">
									<span class="inline-flex items-center justify-center rounded-xl px-3 py-1 text-sm sm:text-base font-bold truncate {theme.headerBg}">
										{team.name}
									</span>
									{#if team.attempts > 0}
										<span class="hidden sm:inline text-xs font-medium text-slate-500">
											{accuracy(team)}% Treffer
										</span>
									{/if}
								</div>

								<div class="flex items-baseline gap-1 shrink-0">
									<span class="text-3xl sm:text-4xl font-black tabular-nums {theme.textAccent}">
										{team.score}
									</span>
									<span class="text-base sm:text-lg font-semibold text-slate-400">
										/ {targetScore}
									</span>
								</div>
							</div>

							<!-- Fortschrittsbalken -->
							<div class="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
								<div
									class="h-full rounded-full transition-all duration-300 {theme.progressBg}"
									style="width: {progressPct}%"
								></div>
							</div>

							<!-- Zielpunkt pro Team -->
							{#if gameMode === 'independent'}
								<div class="flex items-center justify-between rounded-xl border px-4 py-2 {theme.badgeBg}">
									<span class="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500">
										Finde:
									</span>
									{#if currentPoint}
										<span class="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-slate-900">
											{formatPoint(currentPoint)}
										</span>
									{/if}
									<span class="w-12 text-right text-xs font-medium">
										{#if currentPoint && (!Number.isInteger(currentPoint.x) || !Number.isInteger(currentPoint.y))}
											<span class="rounded bg-amber-500/20 text-amber-800 px-1.5 py-0.5 font-bold">
												,5
											</span>
										{/if}
									</span>
								</div>
							{/if}
						</div>

						<!-- Koordinatensystem -->
						<div class="relative flex-1 flex items-center justify-center p-2 sm:p-3 min-h-0 bg-white">
							<svg
								viewBox="0 0 {SVG_SIZE} {SVG_SIZE}"
								class="w-full h-full max-w-[min(100%,66vh)] max-h-full aspect-square touch-none cursor-crosshair select-none"
								role="application"
								aria-label="Koordinatensystem für {team.name}"
								onpointerdown={(e) => handleBoardPointerDown(idx, e)}
							>
								<defs>
									<pattern
										id="grid-paper-{idx}"
										x={coordToSvgX(0)}
										y={coordToSvgY(0)}
										width={UNIT / 2}
										height={UNIT / 2}
										patternUnits="userSpaceOnUse"
									>
										<path
											d="M {UNIT / 2} 0 L 0 0 0 {UNIT / 2}"
											fill="none"
											stroke="#cbd5e1"
											stroke-width="1"
										/>
									</pattern>
									<marker
										id="arrow-x-{idx}"
										viewBox="0 0 10 10"
										refX="8"
										refY="5"
										markerWidth="7"
										markerHeight="7"
										orient="auto"
									>
										<path d="M 0 1 L 10 5 L 0 9 z" fill="#1e293b" />
									</marker>
									<marker
										id="arrow-y-{idx}"
										viewBox="0 0 10 10"
										refX="8"
										refY="5"
										markerWidth="7"
										markerHeight="7"
										orient="auto"
									>
										<path d="M 0 1 L 10 5 L 0 9 z" fill="#1e293b" />
									</marker>
								</defs>

								<!-- Echtes Kästchenpapier über die gesamte Fläche (1 Kästchen = 0,5 Einheiten) -->
								<rect x="0" y="0" width={SVG_SIZE} height={SVG_SIZE} fill="#ffffff" />
								<rect x="0" y="0" width={SVG_SIZE} height={SVG_SIZE} fill="url(#grid-paper-{idx})" />

								<!-- x-Achse -->
								<line
									x1={PAD - 12}
									y1={coordToSvgY(0)}
									x2={PAD + PLOT_SIZE + 18}
									y2={coordToSvgY(0)}
									stroke="#1e293b"
									stroke-width="2.5"
									marker-end="url(#arrow-x-{idx})"
								/>

								<!-- y-Achse -->
								<line
									x1={coordToSvgX(0)}
									y1={PAD + PLOT_SIZE + 12}
									x2={coordToSvgX(0)}
									y2={PAD - 18}
									stroke="#1e293b"
									stroke-width="2.5"
									marker-end="url(#arrow-y-{idx})"
								/>

								<!-- Achsenbeschriftungen -->
								<text
									x={PAD + PLOT_SIZE + 20}
									y={coordToSvgY(0) + 22}
									fill="#0f172a"
									font-size="18"
									font-weight="700"
									font-style="italic"
									text-anchor="end"
								>
									x
								</text>
								<text
									x={coordToSvgX(0) + 14}
									y={PAD - 12}
									fill="#0f172a"
									font-size="18"
									font-weight="700"
									font-style="italic"
									text-anchor="start"
								>
									y
								</text>

								<!-- Achsen-Ticks & Zahlen -->
								{#each INTEGER_TICKS as tick}
									{#if tick !== 0}
										<line
											x1={coordToSvgX(tick)}
											y1={coordToSvgY(0) - 5}
											x2={coordToSvgX(tick)}
											y2={coordToSvgY(0) + 5}
											stroke="#1e293b"
											stroke-width="2"
										/>
										<text
											x={coordToSvgX(tick)}
											y={coordToSvgY(0) + 21}
											fill="#334155"
											font-size="14"
											font-weight="600"
											text-anchor="middle"
										>
											{tick < 0 ? `−${Math.abs(tick)}` : tick}
										</text>

										<line
											x1={coordToSvgX(0) - 5}
											y1={coordToSvgY(tick)}
											x2={coordToSvgX(0) + 5}
											y2={coordToSvgY(tick)}
											stroke="#1e293b"
											stroke-width="2"
										/>
										<text
											x={coordToSvgX(0) - 11}
											y={coordToSvgY(tick) + 5}
											fill="#334155"
											font-size="14"
											font-weight="600"
											text-anchor="end"
										>
											{tick < 0 ? `−${Math.abs(tick)}` : tick}
										</text>
									{/if}
								{/each}

								<!-- Ursprung -->
								<text
									x={coordToSvgX(0) - 10}
									y={coordToSvgY(0) + 20}
									fill="#475569"
									font-size="13"
									font-weight="600"
									text-anchor="end"
								>
									0
								</text>

								<!-- Spuren letzter Treffer -->
								{#each team.recentHits as hit (hit.id)}
									<circle
										cx={coordToSvgX(hit.x)}
										cy={coordToSvgY(hit.y)}
										r="5"
										fill={theme.accent}
										opacity="0.22"
									/>
								{/each}

								<!-- Klick-Feedback -->
								{#if team.feedback}
									{@const fb = team.feedback}
									{#if fb.correct}
										<g class="pointer-events-none">
											<circle
												cx={coordToSvgX(fb.x)}
												cy={coordToSvgY(fb.y)}
												r="18"
												fill="#22c55e"
												opacity="0.22"
											/>
											<circle
												cx={coordToSvgX(fb.x)}
												cy={coordToSvgY(fb.y)}
												r="9"
												fill="#16a34a"
												stroke="#ffffff"
												stroke-width="2.5"
											/>
											<text
												x={coordToSvgX(fb.x)}
												y={coordToSvgY(fb.y) - 16}
												text-anchor="middle"
												fill="#16a34a"
												font-size="18"
												font-weight="900"
											>
												+1
											</text>
										</g>
									{:else}
										{@const fx = coordToSvgX(fb.x)}
										{@const fy = coordToSvgY(fb.y)}
										<g class="pointer-events-none">
											<circle cx={fx} cy={fy} r="14" fill="#ef4444" opacity="0.18" />
											<line
												x1={fx - 8}
												y1={fy - 8}
												x2={fx + 8}
												y2={fy + 8}
												stroke="#dc2626"
												stroke-width="3.5"
												stroke-linecap="round"
											/>
											<line
												x1={fx + 8}
												y1={fy - 8}
												x2={fx - 8}
												y2={fy + 8}
												stroke="#dc2626"
												stroke-width="3.5"
												stroke-linecap="round"
											/>
											<rect
												x={Math.min(SVG_SIZE - 130, Math.max(10, fx - 60))}
												y={fy > 70 ? fy - 42 : fy + 16}
												width={fb.deducted ? 124 : 100}
												height="24"
												rx="6"
												fill="#dc2626"
											/>
											<text
												x={Math.min(SVG_SIZE - 130, Math.max(10, fx - 60)) + (fb.deducted ? 62 : 50)}
												y={fy > 70 ? fy - 26 : fy + 32}
												text-anchor="middle"
												fill="#ffffff"
												font-size="13"
												font-weight="700"
											>
												({formatCoord(fb.snappedX)} | {formatCoord(fb.snappedY)}){fb.deducted ? ' −1' : ''}
											</text>
										</g>
									{/if}
								{/if}
							</svg>

							{#if isLocked}
								<div class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-red-600 text-white px-4 py-1.5 text-sm font-bold shadow-lg flex items-center gap-1.5">
									<X class="h-4 w-4" />
									<span>Kurz gesperrt ({(lockRemainingMs / 1000).toFixed(1).replace('.', ',')} s)</span>
								</div>
							{:else if team.feedback?.correct}
								<div class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-green-600 text-white px-4 py-1.5 text-sm font-bold shadow-lg flex items-center gap-1.5">
									<Check class="h-4 w-4" />
									<span>Richtig!</span>
								</div>
							{/if}
						</div>
					</div>
				{/each}
			</div>

			<!-- COUNTDOWN OVERLAY -->
			{#if phase === 'countdown'}
				<div class="absolute inset-0 z-20 flex items-center justify-center bg-slate-50/85 backdrop-blur-sm rounded-2xl">
					<div class="text-center space-y-3">
						<div class="text-sm sm:text-base font-semibold uppercase tracking-widest text-slate-500">
							Macht euch bereit!
						</div>
						<div class="text-8xl sm:text-9xl font-black text-slate-900 tabular-nums animate-pulse">
							{countdownValue}
						</div>
					</div>
				</div>
			{/if}

			<!-- SIEGES-OVERLAY -->
			{#if phase === 'finished' && winner !== null}
				{@const winTeam = teams[winner]}
				{@const winTheme = teamThemes[winner]}
				<div class="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/40 backdrop-blur-md rounded-2xl p-4">
					<div class="w-full max-w-xl rounded-3xl border-2 {winTheme.borderClass} bg-white shadow-2xl p-6 sm:p-8 text-center space-y-6">
						<div class="inline-flex h-16 w-16 items-center justify-center rounded-2xl {winTheme.headerBg} shadow-lg mx-auto">
							<Trophy class="h-9 w-9" />
						</div>

						<div class="space-y-1">
							<div class="text-sm font-bold uppercase tracking-widest text-slate-500">
								Gewinner
							</div>
							<h2 class="text-3xl sm:text-4xl font-black {winTheme.textAccent}">
								{winTeam.name} gewinnt!
							</h2>
						</div>

						<div class="grid grid-cols-2 gap-3 text-left">
							{#each [0, 1] as tIdx}
								{@const t = teams[tIdx]}
								{@const th = teamThemes[tIdx]}
								<div class="rounded-2xl border p-4 space-y-2 {winner === tIdx ? th.badgeBg : 'bg-slate-50 border-slate-200'}">
									<div class="font-bold text-sm truncate {th.textAccent}">{t.name}</div>
									<div class="text-3xl font-black tabular-nums text-slate-900">{t.score} Pkt.</div>
									<div class="text-xs text-slate-500 space-y-0.5">
										<div>Trefferquote: <span class="font-semibold text-slate-900">{accuracy(t)}%</span></div>
										<div>Ø Zeit/Punkt: <span class="font-semibold text-slate-900">{avgSeconds(t)}</span></div>
									</div>
								</div>
							{/each}
						</div>

						<div class="flex flex-col sm:flex-row gap-3 pt-1">
							<button
								type="button"
								onclick={startGame}
								class="flex-1 h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-base font-bold hover:bg-slate-800 transition cursor-pointer"
							>
								<RotateCcw class="h-5 w-5" />
								Nochmal spielen
							</button>
							<button
								type="button"
								onclick={backToSetup}
								class="flex-1 h-12 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-base font-semibold hover:bg-slate-100 transition cursor-pointer"
							>
								<Settings2 class="h-5 w-5" />
								Einstellungen
							</button>
						</div>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>
