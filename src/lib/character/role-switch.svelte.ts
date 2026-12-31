/** The snapshot picker's DPS/Support switch, for the sticky bars to repeat once it has scrolled away; null without one. */
export const roleSwitch = $state<{ now: { support: boolean; pick: (support: boolean) => void; title: (support: boolean) => string | undefined; away: boolean } | null }>({ now: null });
