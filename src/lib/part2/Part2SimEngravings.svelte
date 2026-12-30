<!-- The five engraving slots. Drag an engraving onto another to swap the two: its relic level goes along, the slots keep
     their levels. Pickers as in the simulator's Engravings card. -->
<script lang="ts">
	import { track } from '../stats';
	import { engravingIcon } from '../upgrade-planner/icons';
	import { engravingName } from '../upgrade-planner/upgrades';
	import Glyph from '../upgrade-planner/sim/Glyph.svelte';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import MenuPicker from '../upgrade-planner/sim/MenuPicker.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn, btnAccent, range, RELIC_COLOR, STONE_COLOR, type MenuOption } from '../upgrade-planner/sim/ui';
	import { slotLevel, STONE_SLOTS, SUPPORT_ENGRAVINGS, type AccessoryRole } from './convert';
	import EngravingWheel from './EngravingWheel.svelte';
	import { DEALER_ENGRAVINGS } from './cp';
	import { grownEngravings, MAX_BOOKS, MAX_ENGRAVING_SLOT, type GrownEngraving, type Part2Build } from './sim';
	import { grow, type Part2Delta, resetSection, setBooks, setEngraving, swapEngravings } from './steps';

	let { build = $bindable(), base, role, delta, preview }: {
		build: Part2Build; base: Part2Build; role: AccessoryRole; delta: Part2Delta;
		preview: (mutate: (b: Part2Build) => void) => number;
	} = $props();

	const engravings = $derived(grownEngravings(build));
	const given = (slot: number) => slotLevel(STONE_SLOTS[build.stone], slot);
	const setSlot = (b: Part2Build, slot: number, level: number) => grow(b.growth.engravingSlots, slot, level - given(slot));

	const CHOICES = $derived(role === 'support' ? [...SUPPORT_ENGRAVINGS] : DEALER_ENGRAVINGS);
	const choices = (e: GrownEngraving): MenuOption<number>[] => {
		const taken = new Set(engravings.filter((x) => x.row !== e.row).map((x) => x.id));
		return [...new Set([...CHOICES, build.engravings[e.row].id, e.id])].filter((id) => !taken.has(id))
			.map((id) => ({ value: id, label: engravingName(id), iconUrl: engravingIcon(id) })).sort((a, b) => a.label.localeCompare(b.label));
	};
	const books = (e: GrownEngraving): MenuOption<number>[] => range(e.minBooks, MAX_BOOKS).map((lv) => ({ value: lv, label: `Relic Lv. ${lv}`, glyph: 'relic', color: lv ? RELIC_COLOR : undefined, muted: !lv }));
	const levels = (slot: number): MenuOption<number>[] => range(given(slot), MAX_ENGRAVING_SLOT).map((lv) => ({ value: lv, label: `Slot Lv. ${lv}`, color: lv ? STONE_COLOR : undefined, muted: !lv }));

	function max() {
		for (const [slot, e] of engravings.entries()) {
			setBooks(build, e.row, MAX_BOOKS);
			setSlot(build, slot, MAX_ENGRAVING_SLOT);
		}
		track({ event: 'part2_action', action: 'max' }, 'part2:max');
	}

	let drag = $state<{ slot: number; from: number; dy: number; over: number } | null>(null);
	let list = $state<HTMLUListElement>();
	let handles = $state<HTMLButtonElement[]>([]);
	function move(e: PointerEvent) {
		if (!drag || !list) return;
		drag.dy = e.clientY - drag.from;
		const at = [...list.children].findIndex((row) => { const r = row.getBoundingClientRect(); return e.clientY >= r.top && e.clientY < r.bottom; });
		drag.over = at < 0 ? drag.slot : at;
	}
	function drop() {
		if (drag && drag.over !== drag.slot) swapEngravings(build, drag.slot, drag.over);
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
	<EngravingWheel class="mb-4" slots={engravings.map((e) => ({ id: e.id, name: e.name, books: e.books, level: e.slot }))} />
	<ul bind:this={list} class="-mb-1.5 border-t border-neutral-950 divide-y divide-neutral-950 {drag ? 'select-none' : ''}">
		{#each engravings as e, slot (slot)}
			{@const lifted = drag?.slot === slot}
			{@const target = drag && !lifted && drag.over === slot}
			<li class="flex items-center gap-2 py-1.5 max-sm:gap-1">
				<div class="flex min-w-0 flex-1 items-center gap-2 rounded-xs outline-1 max-sm:gap-1 {lifted ? 'relative z-10 bg-surface-800 shadow-lg shadow-black/60 outline-surface-500' : target ? 'bg-accent-500/10 outline-accent-500 outline-dashed' : 'outline-transparent'}"
					style:transform={lifted ? `translateY(${drag!.dy}px)` : undefined}>
					<button type="button" bind:this={handles[slot]} aria-label="Move {e.name}" title="Drag onto another slot to swap · ↑ ↓"
						class="flex h-9 w-6 shrink-0 touch-none items-center justify-center rounded-xs text-surface-400 transition hover:bg-surface-700/40 hover:text-surface-100 {drag ? 'cursor-grabbing' : 'cursor-grab'}"
						onpointerdown={(ev) => { if (ev.button) return; ev.currentTarget.setPointerCapture(ev.pointerId); drag = { slot, from: ev.clientY, dy: 0, over: slot }; }}
						onpointermove={move} onpointerup={drop} onpointercancel={() => (drag = null)} onkeydown={(ev) => keys(ev, slot)}>
						<svg viewBox="0 0 12 20" class="h-4 w-3" fill="currentColor" aria-hidden="true"><circle cx="3" cy="4" r="1.3" /><circle cx="9" cy="4" r="1.3" /><circle cx="3" cy="10" r="1.3" /><circle cx="9" cy="10" r="1.3" /><circle cx="3" cy="16" r="1.3" /><circle cx="9" cy="16" r="1.3" /></svg>
					</button>
					<div class="min-w-0 flex-1">
						<MenuPicker full value={e.id} options={choices(e)} label="Change {e.name}" changed={e.id !== build.engravings[e.row].id}
							onpick={(id) => setEngraving(build, e.row, id)} preview={role === 'support' ? undefined : (id) => preview((b) => setEngraving(b, e.row, id))}>
							{#snippet trigger()}
								<span class="-ml-1 shrink-0"><ItemIcon src={engravingIcon(e.id)} grade={5} size="size-6" /></span>
								<span class="min-w-0 truncate text-sm font-semibold" title={e.name}>{e.name}</span>
							{/snippet}
						</MenuPicker>
					</div>
					<MenuPicker align="right" value={e.books} options={books(e)} label="{e.name} relic level" changed={e.books !== build.engravings[e.row].books}
						onpick={(lv) => setBooks(build, e.row, lv)} preview={(lv) => preview((b) => setBooks(b, e.row, lv))}>
						{#snippet trigger()}<Glyph kind="relic" dim={!e.books} /><span class="font-bold tabular-nums" style:color={e.books ? RELIC_COLOR : undefined}>{e.books}</span>{/snippet}
					</MenuPicker>
				</div>
				<MenuPicker align="right" value={e.slot} options={levels(slot)} label="Slot {slot + 1} level" changed={e.slot !== given(slot)}
					onpick={(lv) => setSlot(build, slot, lv)} preview={(lv) => preview((b) => setSlot(b, slot, lv))}>
					{#snippet trigger()}<span class="text-xs text-surface-400 max-sm:hidden">Slot</span><span class="sm:hidden"><Glyph kind="stone" dim={!e.slot} /></span><span class="font-bold tabular-nums" style:color={e.slot ? STONE_COLOR : undefined}>{e.slot}</span>{/snippet}
				</MenuPicker>
			</li>
		{/each}
	</ul>
</SimCard>
