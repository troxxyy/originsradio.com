'use client'

import { useRef, useState, type ReactNode } from 'react'
import { ArchiveContext, type CardVisit } from './archive-visit'

// Keep a search only for this visit to the events section. It never enters
// a shared event URL, browser storage or a request to the catalogue.
export default function EventsLayout({ children }: { children: ReactNode }) {
  const [search, setSearch] = useState('')
  const card = useRef<CardVisit | null>(null)

  return (
    <ArchiveContext.Provider value={{ search, setSearch, card }}>
      {children}
    </ArchiveContext.Provider>
  )
}
