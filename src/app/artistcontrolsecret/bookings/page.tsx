'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import PageLayout from '@/components/layout/PageLayout'
import { getSupabaseClient } from '@/lib/supabase'

const statuses = { new: 'Yeni', contacted: 'Yanıtlandı', confirmed: 'Anlaşıldı', closed: 'Kapandı' } as const
type Status = keyof typeof statuses
type Row = {
  id: string; created_at: string; kind: 'night' | 'artist'; status: Status; artist_name: string | null
  city: string; event_date: string | null; venue: string | null; capacity: number | null; genre: string | null
  budget: string | null; notes: string | null; name: string; email: string; phone: string | null
}

const day = (value: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(new Date(value))

export default function AdminBookings() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [openOnly, setOpenOnly] = useState(true)

  const load = useCallback(async () => {
    const { data, error: failed } = await getSupabaseClient().from('booking_requests').select('*')
      .order('created_at', { ascending: false }).limit(300)
    if (failed) return setError('Talepler okunamadı. Hesabının veritabanı yönetici listesinde olduğunu kontrol et.')
    setError('')
    setRows(data as Row[])
  }, [])
  useEffect(() => { void load() }, [load])

  const change = async (id: string, status: Status) => {
    const { data, error: failed } = await getSupabaseClient().from('booking_requests').update({ status }).eq('id', id).select('id')
    if (failed || !data?.length) return setError('Durum kaydedilemedi.')
    setError('')
    setRows(current => current?.map(row => (row.id === id ? { ...row, status } : row)) ?? null)
  }

  const visible = rows?.filter(row => !openOnly || row.status !== 'closed')
  return (
    <PageLayout>
      <main lang="tr" className="mx-auto w-full max-w-4xl px-4 py-10 text-white">
        <Link href="/artistcontrolsecret/artists" className="text-sm text-cyan-300 underline">Sanatçı yönetimi</Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">Booking talepleri</h1>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={openOnly} onChange={event => setOpenOnly(event.target.checked)} /> Kapananları gizle</label>
        </div>
        {error && <p role="alert" className="mt-6 rounded-lg border border-red-400/50 p-4 text-red-200">{error}</p>}
        {!rows && !error && <p className="mt-6 text-gray-300">Yükleniyor…</p>}
        {visible && !visible.length && <p className="mt-6 text-gray-300">Açık talep yok.</p>}
        <ul className="mt-6 grid gap-4">
          {visible?.map(row => (
            <li key={row.id} className="rounded-xl border border-white/15 bg-black/50 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold">{row.kind === 'artist' ? row.artist_name : 'Geceye sanatçı arıyor'} · {row.city}</h2>
                  <p className="mt-1 text-sm text-gray-300">{row.event_date ? day(row.event_date) : 'Tarih açık'} · geldi: {day(row.created_at)}</p>
                </div>
                <select aria-label={`${row.name} talebinin durumu`} value={row.status} onChange={event => void change(row.id, event.target.value as Status)}
                  className="min-h-11 rounded-lg border border-white/30 bg-black px-3">
                  {Object.entries(statuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </div>
              <p className="mt-3 break-words text-sm text-gray-200">
                {[row.venue, row.capacity && `${row.capacity} kişi`, row.genre, row.budget && `Bütçe: ${row.budget}`].filter(Boolean).join(' · ')}
              </p>
              {row.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-200">{row.notes}</p>}
              <p className="mt-3 break-words text-sm">{row.name} · <a className="text-cyan-300 underline" href={`mailto:${row.email}`}>{row.email}</a>{row.phone && <> · <a className="text-cyan-300 underline" href={`tel:${row.phone.replace(/[^\d+]/g, '')}`}>{row.phone}</a></>}</p>
            </li>
          ))}
        </ul>
      </main>
    </PageLayout>
  )
}
