import type { CurrentSlot } from '@/lib/radioSchedule'

/** The station link stays available even if the programme has not loaded. */
export function stationBadge(
  slot: CurrentSlot | null,
  pending: boolean,
  error: boolean,
  now = Date.now(),
) {
  if (pending || error) return { label: 'Radio schedule', onAir: false }
  if (!slot || !(slot.startedAtUtc.getTime() <= now && now < slot.endsAtUtc.getTime())) {
    return { label: 'Off air', onAir: false }
  }
  if (!slot.isLiveStream) return { label: 'Scheduled now', onAir: false }
  return { label: slot.item.streamUrl?.trim() ? 'Now live' : 'On air', onAir: true }
}
