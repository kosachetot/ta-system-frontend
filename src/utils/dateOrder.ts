// Checks that something did not happen before the request (same rules as the server).
// Dates are "YYYY-MM-DD" and times "HH:mm", as given by the date and time inputs.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// True when (date, time) a is earlier than b. Times are compared only when both are filled in.
export function isEarlier(aDate: string, aTime: string, bDate: string, bTime: string): boolean {
  if (!aDate || !bDate)
    return false

  if (aTime && bTime)
    return `${aDate} ${aTime}` < `${bDate} ${bTime}` // same fixed format, so text order is time order

  return aDate < bDate
}

// "Nov 18, 2026 4:15 PM"
export function formatStamp(date: string, time: string): string {
  if (!date)
    return ''

  const [y, m, d] = date.split('-').map(Number)
  let text = `${MONTHS[m - 1]} ${d}, ${y}`

  if (time) {
    const [h, min] = time.split(':').map(Number)
    text += ` ${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  }

  return text
}
