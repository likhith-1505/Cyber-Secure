const IST_FORMAT_OPTIONS = {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
}

export function formatToIST(timestamp) {
  if (!timestamp) {
    return 'N/A'
  }

  const parsed = timestamp instanceof Date ? timestamp : new Date(timestamp)
  if (Number.isNaN(parsed.getTime())) {
    return 'N/A'
  }

  return `${parsed.toLocaleString('en-IN', IST_FORMAT_OPTIONS)} IST`
}
