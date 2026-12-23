/** "1 device" / "5 devices" (a count not known yet reads as 0). */
export const devicesLabel = (n: number | null | undefined) => `${n ?? 0} device${n === 1 ? '' : 's'}`;
