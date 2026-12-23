<script lang="ts">
	import { TEAM_THEMES, type TeamIdx } from './lib/types';

	interface Props {
		teamIdx: TeamIdx;
		name: string;
		score: number;
		target: number;
		note?: string;
	}
	let { teamIdx, name, score, target, note = '' }: Props = $props();
	const theme = $derived(TEAM_THEMES[teamIdx]);
</script>

<div class="flex items-center justify-between gap-3">
	<div class="flex items-center gap-2.5 min-w-0">
		<span class="rounded-xl px-3 py-1 text-sm sm:text-base font-bold truncate {theme.headerBg}">{name}</span>
		{#if note}
			<span class="hidden sm:inline text-xs font-medium text-slate-500 shrink-0">{note}</span>
		{/if}
	</div>
	<div class="flex items-baseline gap-1 shrink-0">
		<span class="text-3xl sm:text-4xl font-black tabular-nums {theme.textAccent}">{score}</span>
		<span class="text-base sm:text-lg font-semibold text-slate-400">/ {target}</span>
	</div>
</div>
<div class="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
	<div
		class="h-full rounded-full transition-all duration-300 {theme.progressBg}"
		style="width: {Math.min(100, (score / target) * 100)}%"
	></div>
</div>
