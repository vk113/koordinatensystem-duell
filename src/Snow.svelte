<script lang="ts">
	// Dezenter Schneefall außerhalb der Spielphasen
	const flakes = Array.from({ length: 36 }, () => ({
		left: Math.random() * 100,
		size: 5 + Math.random() * 9,
		duration: 9 + Math.random() * 10,
		delay: -Math.random() * 19
	}));
</script>

<div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
	{#each flakes as f}
		<span
			style="left:{f.left}%; width:{f.size}px; height:{f.size}px; animation-duration:{f.duration}s; animation-delay:{f.delay}s"
		></span>
	{/each}
</div>

<style>
	span {
		position: absolute;
		top: -20px;
		border-radius: 50%;
		background: #bfdbfe;
		animation: fall linear infinite;
	}
	@keyframes fall {
		to {
			transform: translate(40px, 105vh);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		div {
			display: none;
		}
	}
</style>
