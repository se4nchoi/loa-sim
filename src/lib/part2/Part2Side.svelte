<!-- The part 2 side of a card: tinted, with a bold arrow on the edge it shares with the current side.
     `stack` puts it below the current side while the card is narrow (the parent needs `@container`). -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { label, stack = false, arrow = true, class: cls = '', children }: {
		label?: string; stack?: boolean; /** Off for a heading row, which only carries the color on. */ arrow?: boolean; class?: string; children: Snippet;
	} = $props();
</script>

<section aria-label={label} class="relative min-w-0 border-(--part2) bg-accent-500/8 [--part2:color-mix(in_oklab,var(--color-accent-500),var(--color-surface-900)_42%)] {stack ? 'border-t-3 px-3 pt-7 pb-3 @xl:border-t-0 @xl:border-l-3 @xl:pt-3 @xl:pl-7' : 'border-l-3 py-3 pr-3 pl-7 max-sm:pr-2 max-sm:pl-6'} {cls}">
	{#if arrow}
		<span aria-hidden="true" class="absolute z-10 flex size-9 items-center justify-center rounded-full bg-(--part2) text-white shadow-md shadow-black/60 max-sm:size-8 {stack ? 'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 @xl:top-1/2 @xl:left-0 @xl:rotate-0' : 'top-1/2 left-0 -translate-x-1/2 -translate-y-1/2'}">
			<svg class="size-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h13M10.5 4l6 6-6 6" /></svg>
		</span>
	{/if}
	{@render children()}
</section>
