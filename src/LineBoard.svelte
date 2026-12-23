<script lang="ts">
	import { formatNumber, type LineTask } from './lib/tasks';
	import type { Tap, TapFeedback } from './lib/types';

	interface Props {
		teamName: string;
		task: LineTask;
		feedback: TapFeedback | null;
		ontap: (tap: Tap) => void;
	}
	let { teamName, task, feedback, ontap }: Props = $props();

	const WIDTH = 760;
	const HEIGHT = 340;
	const PAD = 46;
	const LINE_Y = 180;
	/** So weit ober- und unterhalb der Geraden zählt ein Tipp noch */
	const TAP_BAND = 85;

	const scale = $derived(task.scale);
	const unit = $derived((WIDTH - 2 * PAD) / (2 * scale.max));
	const toSvg = (v: number) => PAD + (v + scale.max) * unit;
	const ticks = $derived(
		Array.from({ length: (2 * scale.max) / scale.step + 1 }, (_, i) => -scale.max + i * scale.step)
	);

	function handlePointerDown(event: PointerEvent) {
		// Über die Bildschirmmatrix umrechnen: das SVG kann im Kasten Ränder haben
		const matrix = (event.currentTarget as SVGSVGElement).getScreenCTM();
		if (!matrix) return;
		const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		if (Math.abs(p.y - LINE_Y) > TAP_BAND) return;

		const raw = (p.x - PAD) / unit - scale.max;
		if (Math.abs(raw) > scale.max + scale.step * 0.6) return;
		const snapped = Math.max(
			-scale.max,
			Math.min(scale.max, Math.round(raw / scale.step) * scale.step)
		);
		const correct = snapped === task.value;
		ontap({ x: snapped, y: 0, correct, text: formatNumber(snapped) });
	}
</script>

<svg
	viewBox="0 0 {WIDTH} {HEIGHT}"
	class="w-full h-full touch-none cursor-crosshair select-none"
	role="application"
	aria-label="Zahlengerade für {teamName}"
	onpointerdown={handlePointerDown}
>
	<rect
		x="4"
		y={LINE_Y - TAP_BAND}
		width={WIDTH - 8}
		height={2 * TAP_BAND}
		rx="16"
		fill="#f8fafc"
		stroke="#e2e8f0"
		stroke-width="2"
	/>
	<line x1="14" y1={LINE_Y} x2={WIDTH - 24} y2={LINE_Y} stroke="#1e293b" stroke-width="4" />
	<path d="M {WIDTH - 28} {LINE_Y - 9} L {WIDTH - 10} {LINE_Y} L {WIDTH - 28} {LINE_Y + 9} z" fill="#1e293b" />

	{#each ticks as tick (tick)}
		{@const labelled = tick % scale.labelStep === 0}
		<line
			x1={toSvg(tick)}
			y1={LINE_Y - (labelled ? 20 : 13)}
			x2={toSvg(tick)}
			y2={LINE_Y + (labelled ? 20 : 13)}
			stroke={labelled ? '#1e293b' : '#64748b'}
			stroke-width={labelled ? 4 : 2.5}
		/>
		{#if labelled}
			<text x={toSvg(tick)} y={LINE_Y + 52} text-anchor="middle" fill="#0f172a" font-size="26" font-weight="700">
				{formatNumber(tick)}
			</text>
		{/if}
	{/each}

	<text x={WIDTH / 2} y="316" text-anchor="middle" fill="#475569" font-size="22" font-weight="600">
		Ein Strich = {scale.step === 1 ? '1er-Schritt' : `${scale.step}er-Schritt`}
	</text>

	<!-- Treffer erscheint ohne Markierung, da die Gerade danach schon die nächste Stufe zeigen kann -->
	{#if feedback && !feedback.correct}
		{@const fx = toSvg(feedback.x)}
		<g class="pointer-events-none">
			<path
				d="M {fx - 11} {LINE_Y - 11} l 22 22 M {fx + 11} {LINE_Y - 11} l -22 22"
				stroke="#dc2626"
				stroke-width="6"
				stroke-linecap="round"
			/>
			<rect x={Math.min(WIDTH - 134, Math.max(4, fx - 65))} y="38" width="130" height="42" rx="10" fill="#dc2626" />
			<text
				x={Math.min(WIDTH - 69, Math.max(69, fx))}
				y="67"
				text-anchor="middle"
				fill="#ffffff"
				font-size="24"
				font-weight="700"
			>
				{feedback.text}
			</text>
			{#if feedback.deducted}
				<text
					x={Math.min(WIDTH - 69, Math.max(69, fx))}
					y="27"
					text-anchor="middle"
					fill="#dc2626"
					font-size="22"
					font-weight="700"
				>
					−1 Punkt
				</text>
			{/if}
		</g>
	{/if}
</svg>
