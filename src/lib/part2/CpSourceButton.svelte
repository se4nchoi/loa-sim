<!-- The (?) next to an estimated part 2 CP. -->
<script lang="ts">
	let { onclick }: { onclick: () => void } = $props();
</script>

<button type="button" {onclick} aria-haspopup="dialog" aria-label="Part 2 CP by source" title="Part 2 CP by source"
	class="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center self-center rounded-full border border-accent-500/70 bg-accent-700/30 text-xs leading-none font-bold text-accent-100 transition hover:bg-accent-700/60">?</button>
