import { useSyncExternalStore } from 'react'
import type { Lang } from '../shared/langs'

// What this device remembers, in localStorage. A device is the parent's listener,
// a family member's phone, or both. The circle key is the only secret.
export interface Device {
  key?: string
  role?: 'listener' | 'family'
  parentName?: string
  familyName?: string // the name of the family member who set it up, for "Call Amit"
  lang?: Lang
}

const KEY = 'kavach.device.v1'
const subs = new Set<() => void>()
let cache: Device | null = null

function read(): Device {
  if (cache) return cache
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Device
  } catch {
    cache = {}
  }
  return cache
}

export const device = {
  get: read,
  set(patch: Partial<Device>) {
    cache = { ...read(), ...patch }
    try {
      localStorage.setItem(KEY, JSON.stringify(cache))
    } catch {
      /* private mode: works for this visit only */
    }
    subs.forEach((f) => f())
  },
  clear() {
    cache = {}
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
    subs.forEach((f) => f())
  },
}

export const useDevice = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    read,
  )

// ---- Web Push ---------------------------------------------------------------

export type PushSupport = 'ok' | 'ios-install' | 'unsupported'

export function pushSupport(): PushSupport {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !standalone ? 'ios-install' : 'unsupported'
  if (ios && !standalone) return 'ios-install'
  return 'ok'
}

export async function registration() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js')
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null
  return (await registration()).pushManager.getSubscription()
}

const b64ToBytes = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Ask for permission and subscribe. Throws 'denied' if the person or browser says no. */
export async function subscribe(publicKey: string): Promise<PushSubscription> {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('denied')
  const reg = await registration()
  await navigator.serviceWorker.ready
  return (await reg.pushManager.getSubscription()) ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) })
}
