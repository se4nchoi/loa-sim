<!-- − value + in the simulator's look (sim/Stepper.svelte), at any width. The value can be typed; the border turns accent once it's changed. -->
<script lang="ts">
	let {
		value = $bindable(),
		min,
		max,
		step = 1,
		prefix = '',
		color,
		changed = false,
		compact = false,
		label,
		class: cls = ''
	}: {
		value: number;
		min: number;
		max: number;
		step?: number;
		prefix?: string;
		color?: string;
		changed?: boolean;
		/** Buttons that scale with the width, for a grid of steppers. */
		compact?: boolean;
		label: string;
		class?: string;
	} = $props();

	const set = (v: number) => (value = Math.min(max, Math.max(min, v)));
	function commit(input: HTMLInputElement) {
		const typed = Math.round(Number(input.value));
		if (input.value.trim() && Number.isFinite(typed)) set(typed);
		input.value = String(value);
	}
	const btn = $derived(`${compact ? 'w-[30%]' : 'w-7'} flex h-full shrink-0 cursor-pointer items-center justify-center text-lg leading-none text-surface-200 transition hover:bg-surface-700 hover:text-surface-50 disabled:pointer-events-none disabled:opacity-30`);
</script>

<div role="group" aria-label={label} class="flex h-8 items-stretch overflow-hidden rounded-xs border bg-surface-950 max-sm:h-9 {changed ? 'border-accent-500 bg-accent-500/10' : 'border-surface-700'} {cls}">
	<button type="button" class={btn} aria-label={`${label}: decrease`} disabled={value <= min} onclick={() => set(value - step)}>−</button>
	<label class="flex min-w-0 flex-1 cursor-text items-center justify-center border-x border-surface-700 bg-surface-800/80 text-sm font-semibold text-surface-50 tabular-nums transition hover:bg-surface-700/80 focus-within:bg-surface-700" style:color>
		{prefix}<input
			inputmode="numeric"
			class="min-w-0 bg-transparent p-0 text-center focus:outline-none"
			style:width="{String(value).length + 0.3}ch"
			aria-label={label}
			{value}
			onfocus={(e) => e.currentTarget.select()}
			onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
			onchange={(e) => commit(e.currentTarget)}
		/>
	</label>
	<button type="button" class={btn} aria-label={`${label}: increase`} disabled={value >= max} onclick={() => set(value + step)}>+</button>
</div>
