<!-- A card that folds from its own header, open until the player closes it. -->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';

	let { id, title, note = false, class: cls = '', aside, children }: {
		/** Remembers in this browser that it was closed. */ id: string; title: string; /** Amber, for what to know about the numbers. */ note?: boolean; class?: string;
		/** Next to the title, also while closed. */ aside?: Snippet; children: Snippet;
	} = $props();

	const key = untrack(() => `loa-sim:part2-closed:${id}`);
	function wasClosed() {
		try { return localStorage.getItem(key) !== null; } catch { return false; }
	}
	let open = $state(!wasClosed());
	$effect(() => {
		try {
			if (open) localStorage.removeItem(key);
			else localStorage.setItem(key, '1');
		} catch {
			// Storage blocked: opens again next time.
		}
	});
</script>

<details bind:open class="group min-w-0 rounded-xs bg-surface-900 shadow-sm shadow-neutral-800 {note ? 'border border-amber-400/40' : ''} {cls}">
	<summary class="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 rounded-xs bg-[color-mix(in_oklab,var(--color-surface-900),black_18%)] px-4 py-1.5 transition select-none hover:bg-surface-800 max-sm:px-3 [&::-webkit-details-marker]:hidden">
		<span class="font-bold {note ? 'text-amber-300' : ''}">{title}</span>
		{#if aside}<span class="min-w-0 text-xs text-surface-200 tabular-nums">{@render aside()}</span>{/if}
		<svg class="ml-auto size-3.5 shrink-0 text-surface-400 transition-transform group-open:rotate-180" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 4l4 4 4-4z" /></svg>
	</summary>
	<div class="border-t border-neutral-950 px-4 py-3 max-sm:px-3">{@render children()}</div>
</details>
