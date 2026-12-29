<!-- "Refine −1 +1": one group of a card's set-all row. -->
<script lang="ts">
	import { btn } from '../upgrade-planner/sim/ui';

	let { name, actions }: { name: string; actions: { label: string; title: string; color?: string; run: () => void }[] } = $props();
</script>

<div role="group" aria-label="All {name}" class="flex shrink-0 items-center gap-1">
	<span class="mr-0.5 text-xs whitespace-nowrap text-surface-400">{name}</span>
	{#each actions as a (a.label)}
		<button type="button" class="{btn} cursor-pointer px-2! {a.color ? 'border-b-2' : ''}" style:border-bottom-color={a.color} title={a.title} aria-label={a.title} onclick={a.run}>{a.label}</button>
	{/each}
</div>
