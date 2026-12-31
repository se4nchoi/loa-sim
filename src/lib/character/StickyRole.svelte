<!-- The DPS/Support switch on a sticky bar, next to the CP. It holds its place while the snapshot picker's own is in view. -->
<script lang="ts">
	import { roleSwitch } from './role-switch.svelte';
	let { class: cls = '' }: { /** Its height, and any other placing. */ class?: string } = $props();
	const ROLES = [{ support: false, label: 'DPS', name: 'DPS', color: 'text-red-400' }, { support: true, label: 'SUP', name: 'Support', color: 'text-green-400' }];
</script>

{#if roleSwitch.now}
	{@const s = roleSwitch.now}
	<div role="radiogroup" aria-label="Role" class="grid shrink-0 grid-cols-2 self-center rounded-xs border border-surface-600 bg-surface-800/80 text-[11px] leading-none font-semibold {cls}" class:invisible={!s.away}>
		{#each ROLES as r (r.name)}
			{@const on = s.support === r.support}
			<button type="button" role="radio" aria-checked={on} aria-label={r.name} title={s.title(r.support)} onclick={() => s.pick(r.support)}
				class="cursor-pointer px-1.5 transition hover:bg-surface-700/80 {on ? `bg-surface-700/60 ${r.color}` : 'text-surface-300 hover:text-surface-50'}">{r.label}</button>
		{/each}
	</div>
{/if}
