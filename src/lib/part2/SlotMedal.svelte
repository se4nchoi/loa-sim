<!-- An engraving slot's level, as the game draws it: a violet gem in a plain ring, a gold ring once raised, bronze at the top level. -->
<script lang="ts">
	import { MAX_ENGRAVING_SLOT } from './sim';

	let { level, active = false, class: cls = '' }: { level: number; active?: boolean; class?: string } = $props();
	const look = $derived(level >= MAX_ENGRAVING_SLOT ? 'max' : level ? 'raised' : 'base');
</script>

<span class="medal {look} {cls}" class:active><span class="gem"><b>Lv.{level}</b></span></span>

<style>
	.medal { display: block; aspect-ratio: 1; flex-shrink: 0; border-radius: 50%; padding: 2.5px; transition: box-shadow .15s; }
	.gem { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; border-radius: 50%; box-shadow: inset 0 0 0 1px #000a, inset 0 0 7px 2px #000c; }
	b { font-size: 11px; line-height: 1; letter-spacing: -.02em; color: #f4f0ea; font-variant-numeric: tabular-nums; text-shadow: 0 0 2px #000, 0 0 3px #000, 0 1px 2px #000; }
	.base { background: conic-gradient(from 40deg, #a89d9c, #4e474b, #8d8283, #3d383d, #a89d9c); }
	.raised { background: conic-gradient(from 40deg, #ffe9a0, #d58a1c, #ffc54a, #a85f0f, #f6b93a, #ffe9a0); box-shadow: 0 0 7px #ffa62a80; }
	.max { background: conic-gradient(from 40deg, #ffd9a0, #7d4a22, #e0a05a, #5c3216, #c98546, #ffd9a0); box-shadow: 0 0 7px #e08a3a80; }
	.gem { background: radial-gradient(circle at 50% 50%, #0000 45%, #07040f 78%), conic-gradient(from 18deg, #8a68d8, #1c1238 14%, #3b2672 26%, #120b26 38%, #6f4fc0 50%, #1a1034 62%, #463083 76%, #140c2a 88%, #8a68d8); }
	.base .gem { filter: saturate(.55) brightness(.8); }
	.base b { color: #b9b1b4; }
	.max .gem { background: radial-gradient(circle at 50% 50%, #0000 40%, #1c0d04 82%), conic-gradient(from 18deg, #e59a4e, #5e3112 14%, #a8622c 26%, #431f0a 38%, #d08640 50%, #5a2d10 62%, #a3602b 76%, #452109 88%, #e59a4e); }
	.active { box-shadow: 0 0 0 2px #ffd24a, 0 0 14px 4px #ffb02ecc; }
</style>
