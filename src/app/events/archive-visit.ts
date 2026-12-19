import { createContext, useContext, type MutableRefObject } from 'react'

export type CardVisit = { href: string; scrollY: number }
type ArchiveVisit = {
  search: string
  setSearch: (query: string) => void
  card: MutableRefObject<CardVisit | null>
}

export const ArchiveContext = createContext<ArchiveVisit | null>(null)

export function useArchiveVisit() {
  const visit = useContext(ArchiveContext)
  if (!visit) throw new Error('Expected the events layout')
  return visit
}
