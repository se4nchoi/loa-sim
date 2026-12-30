<!-- The five engraving slots. The slots and their levels stay on the left; an engraving, with its relic level, is dragged
     into another slot and trades places with the one there. -->
<script lang="ts">
	import { track } from '../stats';
	import { engravingIcon } from '../upgrade-planner/icons';
	import { engravingName } from '../upgrade-planner/upgrades';
	import Glyph from '../upgrade-planner/sim/Glyph.svelte';
	import MenuPicker from '../upgrade-planner/sim/MenuPicker.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn, btnAccent, range, RELIC_COLOR, STONE_COLOR, type MenuOption } from '../upgrade-planner/sim/ui';
	import { slotLevel, STONE_SLOTS, SUPPORT_ENGRAVINGS, type AccessoryRole } from './convert';
	import EngravingWheel from './EngravingWheel.svelte';
	import { DEALER_ENGRAVINGS } from './cp';
	import { grownEngravings, MAX_BOOKS, MAX_ENGRAVING_SLOT, type GrownEngraving, type Part2Build } from './sim';
	import SlotMedal from './SlotMedal.svelte';
	import { type Part2Delta, resetSection, setBooks, setEngraving, setSlotLevel, swapEngravings } from './steps';

	let { build = $bindable(), base, role, delta, preview }: {
		build: Part2Build; base: Part2Build; role: AccessoryRole; delta: Part2Delta;
		preview: (mutate: (b: Part2Build) => void) => number;
	} = $props();

	const engravings = $derived(grownEngravings(build));
	const given = (slot: number) => slotLevel(STONE_SLOTS[build.stone], slot);

	const CHOICES = $derived(role === 'support' ? [...SUPPORT_ENGRAVINGS] : DEALER_ENGRAVINGS);
	const choices = (e: GrownEngraving): MenuOption<number>[] => {
		const taken = new Set(engravings.filter((x) => x.row !== e.row).map((x) => x.id));
		return [...new Set([...CHOICES, build.engravings[e.row].id, e.id])].filter((id) => !taken.has(id))
			.map((id) => ({ value: id, label: engravingName(id), iconUrl: engravingIcon(id) })).sort((a, b) => a.label.localeCompare(b.label));
	};
	const books = (e: GrownEngraving): MenuOption<number>[] => range(e.minBooks, MAX_BOOKS).map((lv) => ({ value: lv, label: `Relic Lv. ${lv}`, glyph: 'relic', color: lv ? RELIC_COLOR : undefined, muted: !lv }));
	const LEVELS: MenuOption<number>[] = range(0, MAX_ENGRAVING_SLOT).map((lv) => ({ value: lv, label: `Slot Lv. ${lv}`, color: lv ? STONE_COLOR : undefined, muted: !lv }));

	function max() {
		for (const [slot, e] of engravings.entries()) {
			setBooks(build, e.row, MAX_BOOKS);
			setSlotLevel(build, slot, MAX_ENGRAVING_SLOT);
		}
		track({ event: 'part2_action', action: 'max' }, 'part2:max');
	}

	let drag = $state<{ pointer: number; slot: number; from: number; dy: number; over: number } | null>(null);
	let hover = $state<number | null>(null);
	let list = $state<HTMLUListElement>();
	let handles = $state<HTMLButtonElement[]>([]);
	function move(e: PointerEvent) {
		if (drag?.pointer !== e.pointerId || !list) return;
		// Stays over the list.
		const step = list.clientHeight / engravings.length;
		drag.dy = Math.max(-drag.slot * step, Math.min((engravings.length - 1 - drag.slot) * step, e.clientY - drag.from));
		const at = [...list.children].findIndex((row) => { const r = row.getBoundingClientRect(); return e.clientY >= r.top && e.clientY < r.bottom; });
		drag.over = at < 0 ? drag.slot : at;
	}
	function drop(e: PointerEvent) {
		if (drag?.pointer !== e.pointerId) return;
		if (drag.over !== drag.slot) swapEngravings(build, drag.slot, drag.over);
		drag = null;
	}
	function keys(e: KeyboardEvent, slot: number) {
		if (e.key === 'Escape') { drag = null; return; }
		const to = slot + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
		if (to === slot || !engravings[to]) return;
		e.preventDefault();
		swapEngravings(build, slot, to);
		handles[to]?.focus();
	}
</script>

<SimCard title="Engravings" {delta}>
	{#snippet actions()}
		<button type="button" class="{btnAccent} cursor-pointer" onclick={max}>Max</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!delta.changed} onclick={() => resetSection(build, base, 'engravings')}>Reset</button>
	{/snippet}
	<EngravingWheel active={drag?.over ?? hover} slots={engravings.map((e) => ({ id: e.id, name: e.name, books: e.books, level: e.slot }))} />
	<div class="mt-2 grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2 pb-1 text-center text-xs text-surface-400"><span>Slot</span><span class="pl-2 text-left">Engraving</span></div>
	<ul bind:this={list} class={drag ? 'select-none' : ''}>
		{#each engravings as e, slot (slot)}
			{@const lifted = drag?.slot === slot}
			{@const target = drag?.over === slot}
			<li class="grid h-13 grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2" onpointerenter={(ev) => { if (ev.pointerType === 'mouse') hover = slot; }} onpointerleave={() => (hover = null)}>
				<!-- The slot stays put; its level is the slot's own. -->
				<div class="relative flex items-center justify-center border-x border-[#5b4a39]/50 bg-[#120f10] {slot ? '' : 'rounded-t-sm border-t'} {slot === engravings.length - 1 ? 'rounded-b-sm border-b' : ''}">
					<MenuPicker iconOnly round value={e.slot} options={LEVELS} label="Slot {slot + 1} level: {e.slot}" changed={e.slot !== given(slot)}
						onpick={(lv) => setSlotLevel(build, slot, lv)} preview={(lv) => preview((b) => setSlotLevel(b, slot, lv))}>
						{#snippet trigger()}<SlotMedal level={e.slot} active={target} class="w-10" /><span class="absolute -right-0.5 -bottom-0.5 flex size-3.5 items-center justify-center rounded-full border border-surface-600 bg-surface-900 text-surface-300"><svg class="size-2" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 4l4 4 4-4z" /></svg></span>{/snippet}
					</MenuPicker>
					<span class="absolute top-1/2 left-full h-1 w-2.5 -translate-y-1/2 {target ? 'bg-[#ffd24a] shadow-[0_0_8px_#ffb02e]' : e.slot ? 'bg-[#b9721f]' : 'bg-[#3a3230]'}" aria-hidden="true"></span>
				</div>
				<!-- The place an engraving goes into; seen while its engraving is lifted. -->
				<div class="my-1 min-w-0 rounded-sm border border-dashed {drag ? (target ? 'border-[#ffd24a] bg-[#ffb02e]/10' : 'border-surface-600') : 'border-transparent'}">
					<div class="flex h-full items-center gap-1.5 rounded-sm border bg-linear-to-r from-[#2b2524] to-surface-900 pr-1.5 {lifted ? 'relative z-10 border-[#ffd24a] shadow-xl shadow-black/80' : 'border-[#4b3f38]'} {drag && !lifted ? 'transition-transform duration-150' : ''}"
						style:transform={lifted ? `translateY(${drag!.dy}px)` : target ? `translateY(calc(${drag!.slot - slot} * var(--spacing) * 13))` : undefined}>
						<button type="button" bind:this={handles[slot]} aria-label="Move {e.name}" title="Drag to another slot · ↑ ↓"
							class="flex h-full shrink-0 touch-none items-center gap-1.5 rounded-l-sm pr-1 pl-1.5 text-surface-500 transition hover:bg-white/5 hover:text-surface-100 {drag ? 'cursor-grabbing' : 'cursor-grab'}"
							onpointerdown={(ev) => { if (ev.button || drag) return; ev.currentTarget.setPointerCapture(ev.pointerId); drag = { pointer: ev.pointerId, slot, from: ev.clientY, dy: 0, over: slot }; }}
							onpointermove={move} onpointerup={drop} onpointercancel={(ev) => { if (drag?.pointer === ev.pointerId) drag = null; }} onkeydown={(ev) => keys(ev, slot)}>
							<svg viewBox="0 0 12 20" class="h-4 w-2.5" fill="currentColor" aria-hidden="true"><circle cx="3" cy="4" r="1.3" /><circle cx="9" cy="4" r="1.3" /><circle cx="3" cy="10" r="1.3" /><circle cx="9" cy="10" r="1.3" /><circle cx="3" cy="16" r="1.3" /><circle cx="9" cy="16" r="1.3" /></svg>
							<img src={engravingIcon(e.id)} alt="" draggable="false" class="size-8 rounded-full border-2 border-[#6b5844] object-cover" />
						</button>
						<div class="min-w-0 flex-1">
							<MenuPicker full value={e.id} options={choices(e)} label="Change {e.name}" changed={e.id !== build.engravings[e.row].id}
								onpick={(id) => setEngraving(build, e.row, id)} preview={role === 'support' ? undefined : (id) => preview((b) => setEngraving(b, e.row, id))}>
								{#snippet trigger()}<span class="min-w-0 truncate text-sm font-semibold" title={e.name}>{e.name}</span>{/snippet}
							</MenuPicker>
						</div>
						<MenuPicker align="right" value={e.books} options={books(e)} label="{e.name} relic level" changed={e.books !== build.engravings[e.row].books}
							onpick={(lv) => setBooks(build, e.row, lv)} preview={(lv) => preview((b) => setBooks(b, e.row, lv))}>
							{#snippet trigger()}<Glyph kind="relic" dim={!e.books} /><span class="font-bold tabular-nums" style:color={e.books ? RELIC_COLOR : undefined}>{e.books}</span>{/snippet}
						</MenuPicker>
					</div>
				</div>
			</li>
		{/each}
	</ul>
</SimCard>
