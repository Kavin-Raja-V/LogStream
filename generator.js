// Local stand-in. The competition starter was not bundled with the brief.
let serial = 0
function nextLog() {
  const id = ++serial
  const service = ['gateway', 'billing', 'cache', 'auth', 'worker', 'search'][
    id % 6
  ]
  const level = [
    'INFO',
    'DEBUG',
    'INFO',
    'WARN',
    'INFO',
    'INFO',
    'ERROR',
    'DEBUG',
    'INFO',
    'WARN',
    'INFO',
  ][id % 11]
  return {
    id,
    level,
    time: new Date(Date.now() - Math.max(0, 50000 - id) * 40)
      .toISOString()
      .slice(11, 23),
    message:
      service +
      ' / ' +
      {
        INFO: 'Request completed',
        WARN: 'Retry scheduled',
        ERROR: 'Upstream timeout',
        DEBUG: 'Cache lookup',
      }[level] +
      ' · trace ' +
      id.toString(16) +
      ' · ' +
      ((id * 23) % 720) +
      ' ms',
  }
}
function initialLogs() {
  return Array.from({ length: 50000 }, nextLog)
}
function streamLogs(callback) {
  const timer = setInterval(() => callback(nextLog()), 40)
  return () => clearInterval(timer)
}
