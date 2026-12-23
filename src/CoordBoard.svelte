<script lang="ts">
	import { formatNumber, type CoordTask } from './lib/tasks';
	import { TEAM_THEMES, type Tap, type TapFeedback, type TeamIdx } from './lib/types';

	interface Props {
		teamIdx: TeamIdx;
		teamName: string;
		task: CoordTask;
		feedback: TapFeedback | null;
		recentHits: Array<{ x: number; y: number; id: number }>;
		ontap: (tap: Tap) => void;
	}
	let { teamIdx, teamName, task, feedback, recentHits, ontap }: Props = $props();

	const accent = $derived(TEAM_THEMES[teamIdx].accent);

	// SVG-Geometrie für Koordinatensystem -5 bis +5
	const MIN_COORD = -5;
	const MAX_COORD = 5;
	const SVG_SIZE = 560;
	const PAD = 44;
	const PLOT_SIZE = SVG_SIZE - 2 * PAD;
	const UNIT = PLOT_SIZE / (MAX_COORD - MIN_COORD);
	const INTEGER_TICKS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

	const coordToSvgX = (x: number) => PAD + (x - MIN_COORD) * UNIT;
	const coordToSvgY = (y: number) => PAD + (MAX_COORD - y) * UNIT;
	const clamp = (v: number) => Math.max(MIN_COORD, Math.min(MAX_COORD, v));

	function handlePointerDown(event: PointerEvent) {
		// Über die Bildschirmmatrix umrechnen: das SVG kann im Kasten Ränder haben
		const matrix = (event.currentTarget as SVGSVGElement).getScreenCTM();
		if (!matrix) return;
		const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const mathX = MIN_COORD + (p.x - PAD) / UNIT;
		const mathY = MAX_COORD - (p.y - PAD) / UNIT;
		if (Math.abs(mathX) > MAX_COORD + 0.6 || Math.abs(mathY) > MAX_COORD + 0.6) return;

		const snappedX = clamp(Math.round(mathX * 2) / 2);
		const snappedY = clamp(Math.round(mathY * 2) / 2);
		const hasHalf = !Number.isInteger(task.x) || !Number.isInteger(task.y);
		const correct =
			Math.hypot(mathX - task.x, mathY - task.y) <= (hasHalf ? 0.36 : 0.42) &&
			(hasHalf
				? snappedX === task.x && snappedY === task.y
				: Math.round(mathX) === task.x && Math.round(mathY) === task.y);

		ontap({
			x: correct ? task.x : clamp(mathX),
			y: correct ? task.y : clamp(mathY),
			correct,
			text: `(${formatNumber(snappedX)} | ${formatNumber(snappedY)})`
		});
	}
</script>

<svg
	viewBox="0 0 {SVG_SIZE} {SVG_SIZE}"
	class="w-full h-full max-w-[min(100%,66vh)] max-h-full aspect-square touch-none cursor-crosshair select-none"
	role="application"
	aria-label="Koordinatensystem für {teamName}"
	onpointerdown={handlePointerDown}
>
	<defs>
		<pattern
			id="grid-paper-{teamIdx}"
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
			id="arrow-x-{teamIdx}"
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
			id="arrow-y-{teamIdx}"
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
	<rect x="0" y="0" width={SVG_SIZE} height={SVG_SIZE} fill="url(#grid-paper-{teamIdx})" />

	<!-- x-Achse -->
	<line
		x1={PAD - 12}
		y1={coordToSvgY(0)}
		x2={PAD + PLOT_SIZE + 18}
		y2={coordToSvgY(0)}
		stroke="#1e293b"
		stroke-width="2.5"
		marker-end="url(#arrow-x-{teamIdx})"
	/>

	<!-- y-Achse -->
	<line
		x1={coordToSvgX(0)}
		y1={PAD + PLOT_SIZE + 12}
		x2={coordToSvgX(0)}
		y2={PAD - 18}
		stroke="#1e293b"
		stroke-width="2.5"
		marker-end="url(#arrow-y-{teamIdx})"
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
	{#each recentHits as hit (hit.id)}
		<circle
			cx={coordToSvgX(hit.x)}
			cy={coordToSvgY(hit.y)}
			r="5"
			fill={accent}
			opacity="0.22"
		/>
	{/each}

	<!-- Klick-Feedback -->
	{#if feedback}
		{@const fb = feedback}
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
					{fb.text}{fb.deducted ? ' −1' : ''}
				</text>
			</g>
		{/if}
	{/if}
</svg>
