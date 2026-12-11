const DAY_OFFSETS = {
  yesterday: -1,
  today: 0,
  tomorrow: 1,
  'the day after tomorrow': 2
}

const UK_CLOCK_CHANGE_MONTHS = {
  'the next UK spring clock change': 3,
  'the next UK autumn clock change': 10
}

const ONE_YEAR_LIMIT_OFFSETS = {
  'the day before the one-year arrival limit': -1,
  'the day after the one-year arrival limit': 1
}

// The service works to UK time, so dates and times are the UK ones, whatever timezone the tests run in
function ukParts(instant) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23'
  }).formatToParts(instant)
  const part = (type) => Number(parts.find((p) => p.type === type).value)

  return {
    day: part('day'),
    month: part('month'),
    year: part('year'),
    hour: part('hour'),
    minute: part('minute')
  }
}

// UK date and time a number of minutes from now, so the date rolls over correctly near midnight
export function arrivalDateTimeFromNow(minutes) {
  const parts = ukParts(new Date(Date.now() + minutes * 60 * 1000))

  return Object.fromEntries(
    Object.entries(parts).map(([name, value]) => [name, String(value)])
  )
}

// The UTC instant for a UK date and time, as the backend stores expectedArrivalAt.
// UK time is UTC or UTC+1. A time repeated when the clocks go back gives the first occurrence.
export function ukTimeToUtc({ day, month, year }, time) {
  const [hour, minute] = time.split(':').map(Number)
  const local = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    hour,
    minute
  )
  return [local - 60 * 60 * 1000, local]
    .map((utc) => new Date(utc))
    .find((instant) => {
      const uk = ukParts(instant)
      return (
        uk.day === Number(day) &&
        uk.month === Number(month) &&
        uk.year === Number(year) &&
        uk.hour === hour &&
        uk.minute === minute
      )
    })
}

export function arrivalDate(when) {
  const offset = DAY_OFFSETS[when]
  const clockChangeMonth = UK_CLOCK_CHANGE_MONTHS[when]
  const yearLimitOffset = ONE_YEAR_LIMIT_OFFSETS[when]
  const today = ukParts(new Date())

  // UTC arithmetic keeps clock changes from moving the date
  let date
  if (offset !== undefined) {
    date = new Date(Date.UTC(today.year, today.month - 1, today.day + offset))
  } else if (
    when === 'the next arrival date with a single-digit day and month'
  ) {
    const earliest = new Date(
      Date.UTC(today.year, today.month - 1, today.day + 2)
    )
    const month = earliest.getUTCMonth() + (earliest.getUTCDate() === 1 ? 0 : 1)
    date = new Date(
      Date.UTC(earliest.getUTCFullYear(), month < 9 ? month : 12, 1)
    )
  } else if (clockChangeMonth !== undefined) {
    date = nextUkClockChange(today, clockChangeMonth)
  } else if (yearLimitOffset !== undefined) {
    date = oneYearFrom(today, yearLimitOffset)
  } else {
    throw new Error(`Unknown arrival date "${when}"`)
  }

  if (!date) {
    return null
  }

  return {
    day: String(date.getUTCDate()),
    month: String(date.getUTCMonth() + 1),
    year: String(date.getUTCFullYear())
  }
}

function oneYearFrom({ year, month, day }, offset) {
  const lastDay = new Date(Date.UTC(year + 1, month, 0)).getUTCDate()
  return new Date(
    Date.UTC(year + 1, month - 1, Math.min(day, lastDay) + offset)
  )
}

function nextUkClockChange(today, month) {
  // Leave calendar-day buffers around both time-of-day cutoffs.
  const earliest = new Date(
    Date.UTC(today.year, today.month - 1, today.day + 2)
  )
  const latest = oneYearFrom(today, -1)
  const thisYear = lastSundayOfMonth(today.year, month)
  const next =
    thisYear < earliest ? lastSundayOfMonth(today.year + 1, month) : thisYear
  return next <= latest ? next : null
}

function lastSundayOfMonth(year, month) {
  const date = new Date(Date.UTC(year, month, 0))
  date.setUTCDate(date.getUTCDate() - date.getUTCDay())
  return date
}
