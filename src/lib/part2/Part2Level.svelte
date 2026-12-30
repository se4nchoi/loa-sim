<!-- How far a level is on its scale, and the CP it's worth. -->
<script lang="ts">
	let { name, value, max, cp, title }: { name: string; value: number; /** Left out when the level can't go up. */ max?: number; /** In %; null without an estimate. */ cp?: number | null; title?: string } = $props();
</script>

<div class="flex w-fit flex-col gap-1 text-xs whitespace-nowrap text-surface-300 tabular-nums" {title}>
	<span>{name} <b class="text-lg leading-tight text-surface-50">{value}</b>{#if max}<span class="text-surface-400">/{max}</span>{/if}</span>
	{#if max}
		<span class="flex gap-0.5" aria-hidden="true">
			{#each { length: max }, i (i)}<span class="h-1 flex-1 rounded-full {max > 6 ? 'min-w-1.5' : 'min-w-3'} {i < value ? 'bg-accent-400' : 'bg-surface-700'}"></span>{/each}
		</span>
	{/if}
	{#if typeof cp === 'number'}<span class="font-semibold text-green-400">+{Math.max(0, cp).toFixed(2)}% CP</span>{/if}
</div>
