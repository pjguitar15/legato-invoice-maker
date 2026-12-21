import { useOutletContext } from 'react-router'

export type ColorMode = 'light' | 'dark'
export type DashboardView = 'events' | 'calendar' | 'analytics' | 'clients' | 'venues'

export function getDashboardView(search: string): DashboardView {
  const value = new URLSearchParams(search).get('view')
  return value === 'calendar' || value === 'analytics' || value === 'clients' || value === 'venues'
    ? value : 'events'
}

export function dashboardUrl(view: DashboardView) {
  return view === 'events' ? '/' : `/?view=${view}`
}

export function useBusinessAppearance(): ColorMode {
  return useOutletContext<{ colorMode: ColorMode } | null>()?.colorMode ?? 'dark'
}
