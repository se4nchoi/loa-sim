<!-- How far a level is on its scale. -->
<script lang="ts">
	let { name, value, max }: { name: string; value: number; /** Left out when the level can't go up. */ max?: number; } = $props();
</script>

<div class="flex w-fit flex-col gap-1 text-xs whitespace-nowrap text-surface-300 tabular-nums">
	<span>{name} <b class="text-lg leading-tight text-surface-50">{value}</b>{#if max}<span class="text-surface-400">/{max}</span>{/if}</span>
	{#if max}
		<span class="flex gap-0.5" aria-hidden="true">
			{#each { length: max }, i (i)}<span class="h-1 flex-1 rounded-full {max > 6 ? 'min-w-1.5' : 'min-w-3'} {i < value ? 'bg-accent-400' : 'bg-surface-700'}"></span>{/each}
		</span>
	{/if}
</div>
