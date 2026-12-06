export type NavItem = {
  to: string
  labelKey: string
  shortcut: string
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/',              labelKey: 'nav.dossier',       shortcut: '1' },
  { to: '/orbit',         labelKey: 'nav.orbit',         shortcut: '2' },
  { to: '/requests',      labelKey: 'nav.requests',      shortcut: '3' },
  { to: '/notifications', labelKey: 'nav.notifications', shortcut: '4' },
  { to: '/api-keys',      labelKey: 'nav.apiKeys',       shortcut: '5' },
  { to: '/profile',       labelKey: 'nav.profile',       shortcut: '6' },
]

export function navNumber(index: number): string {
  return String(index + 1).padStart(2, '0')
}
