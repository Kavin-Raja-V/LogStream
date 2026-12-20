const $ = (id) => document.getElementById(id)
$('app').innerHTML = `<style>
#view{overflow:auto;height:min(50vh,1440px);overflow-anchor:none;position:relative}
#space{position:relative}
.log-row{height:30px;line-height:30px;font-family:Consolas,monospace;font-size:13px;white-space:pre;padding:0 10px;overflow:hidden;text-overflow:ellipsis}
.log-row:hover,.chosen{background:#273040}
.INFO{color:#90e6b8}.DEBUG{color:#91bdff}.WARN{color:#ffd289}.ERROR{color:#ff918f}
mark{background:#f8d379;color:#191e26}
#pool{will-change:transform}
#query{width:min(270px,100%)}
#stats b{font-size:22px;display:block;color:white}
</style><section class="stack">
<div class="row" id="stats"><small>TOTAL LOGS<b id="total"></b></small><small>FILTERED<b id="count"></b></small><small>DOM ROWS<b id="nodes"></b></small><small>ERRORS / SECOND<canvas id="spark" width="140" height="36"></canvas></small><button id="pause">Pause stream</button></div>
<div class="tools"><select id="level" aria-label="Severity"><option value="">All levels</option><option>INFO</option><option>WARN</option><option>ERROR</option><option>DEBUG</option></select>
<input type="search" id="query" aria-label="Search logs" placeholder="Search messages…"><label><input type="checkbox" id="regex"> Regex</label>
<button id="prev">↑ Previous</button><button id="next">↓ Next</button><small id="hits" role="status"></small></div>
<div id="view" class="inset" style="padding:0" tabindex="0"><div id="space"><div id="pool"></div></div></div>
<div class="row"><small id="position"></small><button class="primary" id="jump">Jump to latest ↓</button></div></section>`
const logs = initialLogs(),
  view = $('view'),
  pool = $('pool'),
  height = 30
let rows = [],
  matches = [],
  selected = -1,
  worker = null,
  pinned = true,
  expected = 0,
  dirty = false,
  version = 0,
  cache = '',
  stopStream,
  errors = 0
const historyRates = []
function spark() {
  historyRates.push(errors)
  errors = 0
  if (historyRates.length > 35) historyRates.shift()
  const c = $('spark').getContext('2d')
  c.clearRect(0, 0, 140, 36)
  c.fillStyle = '#ff918f'
  historyRates.forEach((v, i) =>
    c.fillRect(
      137 - (historyRates.length - 1 - i) * 4,
      36,
      3,
      -Math.min(36, 1 + v * 7),
    ),
  )
}
setInterval(spark, 1000)
function append(log) {
  if (!$('level').value || log.level === $('level').value) {
    const i = rows.push(log) - 1
    if (worker) worker.postMessage({ start: i, lines: [log.message] })
  }
}
function receive(log) {
  logs.push(log)
  if (log.level === 'ERROR') errors++
  append(log)
  schedule()
}
function schedule() {
  if (!dirty) {
    dirty = true
    requestAnimationFrame(render)
  }
}
function goto(y) {
  view.scrollTop = y
  expected = view.scrollTop
}
function render() {
  dirty = false
  $('space').style.height = rows.length * height + 'px'
  if (pinned) goto(view.scrollHeight)
  const start = Math.max(0, Math.floor(view.scrollTop / height) - 4)
  const end = Math.min(
    rows.length,
    start + 60,
    start + Math.ceil(view.clientHeight / height) + 9,
  )
  const key = [version, start, end, selected, matches.length].join('/')
  if (key !== cache) {
    cache = key
    pool.style.transform = 'translateY(' + start * height + 'px)'
    const batch = document.createDocumentFragment()
    for (let i = start; i < end; i++) {
      const line = rows[i],
        el = document.createElement('div')
      el.className = 'log-row' + (matches[selected] === i ? ' chosen' : '')
      const tag = document.createElement('span')
      tag.className = line.level
      tag.textContent = line.level.padEnd(7)
      el.append(String(line.id).padStart(6) + '   ' + line.time + '   ', tag)
      let pos = 0
      for (const [a, b] of line.ranges || []) {
        const mark = document.createElement('mark')
        mark.textContent = line.message.slice(a, b)
        el.append(line.message.slice(pos, a), mark)
        pos = b
      }
      el.append(line.message.slice(pos))
      el.title = line.message
      batch.append(el)
    }
    pool.replaceChildren(batch)
  }
  $('total').textContent = logs.length.toLocaleString()
  $('count').textContent = rows.length.toLocaleString()
  $('nodes').textContent = pool.childElementCount + ' / 60'
  $('jump').hidden = pinned
  $('status').textContent =
    (stopStream ? '● Live' : 'Ⅱ Paused') +
    (pinned ? ' · Following' : ' · Reading')
  $('position').textContent = rows.length
    ? 'Row ' + (Math.floor(view.scrollTop / height) + 1) + ' of ' + rows.length
    : 'No matching rows'
  $('next').disabled = $('prev').disabled = !matches.length
  $('hits').textContent =
    errorText ||
    (selected >= 0 ? selected + 1 + ' / ' : '') +
      matches.length +
      ' matching lines'
}
let errorText = '',
  watchdog
function searchWorker() {
  let re
  onmessage = ({ data: d }) => {
    if (d.source !== undefined) re = new RegExp(d.source, 'gi')
    const found = []
    d.lines.forEach((line, i) => {
      const ranges = []
      for (const m of line.matchAll(re))
        if (m[0]) ranges.push([m.index, m.index + m[0].length])
      if (ranges.length) found.push([d.start + i, ranges])
    })
    postMessage(found)
  }
}
function rebuild() {
  if (worker) worker.terminate()
  worker = null
  clearTimeout(watchdog)
  rows = logs.filter((l) => !$('level').value || l.level === $('level').value)
  for (const l of rows) l.ranges = null
  selected = -1
  matches = []
  version++
  errorText = ''
  const q = $('query').value
  if (q) {
    const source = $('regex').checked
      ? q
      : Array.from(q, (c) =>
          '\\^$.*+?()[]{}|'.includes(c) ? '\\' + c : c,
        ).join('')
    try {
      new RegExp(source)
    } catch {
      errorText = 'Invalid regular expression'
      schedule()
      return
    }
    const url = URL.createObjectURL(
      new Blob(['(' + searchWorker.toString() + ')()'], {
        type: 'text/javascript',
      }),
    )
    worker = new Worker(url)
    URL.revokeObjectURL(url)
    watchdog = setTimeout(() => {
      worker.terminate()
      worker = null
      errorText = 'Pattern timed out'
      schedule()
    }, 2500)
    worker.onmessage = ({ data }) => {
      clearTimeout(watchdog)
      for (const [i, ranges] of data) {
        rows[i].ranges = ranges
        matches.push(i)
      }
      schedule()
    }
    worker.postMessage({ source, start: 0, lines: rows.map((l) => l.message) })
  }
  schedule()
}
function jumpTo(delta) {
  if (!matches.length) return
  selected =
    selected < 0
      ? delta > 0
        ? 0
        : matches.length - 1
      : (selected + delta + matches.length) % matches.length
  pinned = false
  goto(matches[selected] * height)
  schedule()
}
$('next').onclick = () => jumpTo(1)
$('prev').onclick = () => jumpTo(-1)
$('level').onchange =
  $('query').oninput =
  $('regex').onchange =
    () => {
      goto(0)
      rebuild()
    }
$('jump').onclick = () => {
  pinned = true
  selected = -1
  schedule()
}
view.onwheel = (e) => {
  if (e.deltaY < 0) {
    pinned = false
    schedule()
  }
}
view.onscroll = () => {
  if (view.scrollTop !== expected) {
    pinned = view.scrollTop + view.clientHeight >= view.scrollHeight - 1
    expected = view.scrollTop
  }
  schedule()
}
window.onresize = schedule
$('pause').onclick = () => {
  if (stopStream) {
    stopStream()
    stopStream = null
  } else stopStream = streamLogs(receive)
  $('pause').textContent = stopStream ? 'Pause stream' : 'Resume stream'
  schedule()
}
rebuild()
$('pause').click()
