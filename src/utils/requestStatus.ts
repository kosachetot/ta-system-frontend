// One set of statuses for ICT and employees, so both see the same word for the same request.
//   pending -> accepted -> in_progress (Start) -> for_confirmation (Complete) -> completed (employee or auto)
// The server decides the status; the app only shows it.

export type RequestStatus = 'pending' | 'accepted' | 'in_progress' | 'for_confirmation' | 'completed' | 'cancelled' | 'reclassified'

export const statusStyle: Record<RequestStatus, { text: string; color: string; icon: string; hint: string }> = {
  pending: { text: 'Pending', color: 'warning', icon: 'mdi-clock-outline', hint: 'Waiting for ICT to accept your request.' },
  accepted: { text: 'Accepted', color: 'deep-purple', icon: 'mdi-account-check-outline', hint: 'ICT has accepted your request. A technician will start on it soon.' },
  in_progress: { text: 'In progress', color: 'info', icon: 'mdi-progress-wrench', hint: 'ICT is working on your request.' },
  for_confirmation: { text: 'For confirmation', color: 'orange-darken-2', icon: 'mdi-help-circle-outline', hint: 'ICT says it is done. Please check and tell us if it is fixed.' },
  completed: { text: 'Completed', color: 'success', icon: 'mdi-check-circle-outline', hint: 'Your request is done.' },
  cancelled: { text: 'Cancelled', color: 'secondary', icon: 'mdi-close-circle-outline', hint: 'You cancelled this request.' },
  reclassified: { text: 'Reclassified', color: 'secondary', icon: 'mdi-swap-horizontal', hint: '' },
}

// "Dec 7, 2026 10:39 AM" from an ISO time sent by the server
export function isoStamp(iso: string | null | undefined) {
  if (!iso)
    return ''

  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}
