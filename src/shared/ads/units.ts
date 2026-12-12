// 광고 단위 ID는 빌드할 때 넣는다. 없으면 광고를 그리지 않는다
export type Unit = { id: string; width: number; height: number }

export function units(): Unit[] {
  return [
    { id: import.meta.env.VITE_ADFIT_UNIT_DESKTOP as string | undefined, width: 728, height: 90 },
    { id: import.meta.env.VITE_ADFIT_UNIT_MOBILE as string | undefined, width: 320, height: 100 },
  ].filter((u): u is Unit => Boolean(u.id))
}

export const adsEnabled = () => units().length > 0
