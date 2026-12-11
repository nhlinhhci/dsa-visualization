import { useEffect, useRef, useState } from 'react'

// Vẽ các object trong heap của một step sandbox (danh sách liên kết đơn / đôi / vòng):
//   - mỗi object là một hộp gồm các ô field ([val | next], [prev | val | next], [head | tail]...), tên class
//     nhỏ phía trên;
//   - field trỏ tới object khác vẽ chấm tròn + mũi tên; null vẽ gạch chéo;
//   - object không phải node (vd. SinglyLinkedList) nằm cột đầu, chuỗi node theo `next` nằm ngang bên phải;
//   - `next` tới node kế bên phải và `prev` về node kế bên trái là mũi tên thẳng; các mũi tên khác trên cùng
//     hàng (vd. `tail`, node cuối của danh sách vòng trỏ về head, node tự trỏ vào chính nó) đi vòng phía dưới;
//   - tên biến trỏ vào object hiện ngay dưới hộp (biến của hàm đang chạy màu xanh, hàm ngoài màu xám);
//   - node luôn vẽ đúng kích thước (không thu nhỏ theo khung): chuỗi dài hơn bề rộng khung thì xuống dòng,
//     `next` ở cuối dòng vòng xuống node đầu dòng dưới, `prev` vòng ngược lên.
// Tô màu so với step trước: object mới (xanh lá), field vừa đổi (đỏ), node được biến cục bộ trỏ tới (vàng).

const CELL_W = 46
const BOX_H = 42
const CLASS_LABEL_H = 16
const VAR_LABEL_H = 15
const COL_GAP = 40
const ROW_GAP = 30
const PAD = 16
// Khoảng cách giữa các mũi tên đi vòng phía dưới cùng một hàng.
const LANE_GAP = 9
// Chỗ trống bên phải dòng cho mũi tên vòng xuống dòng dưới.
const WRAP_MARGIN = 18
// Bề rộng khung dùng tạm trước khi đo được bề rộng thật.
const FALLBACK_WIDTH = 640

const isRef = (value) => value !== null && typeof value === 'object' && 'ref' in value

// Các ô của một object: field (tên, giá trị) hoặc phần tử mảng (chỉ số, giá trị).
// Node có cả prev và next vẽ theo kiểu sách: [prev | val ... | next].
function cellsOf(object) {
  if (object.items) {
    return object.items.map((value, index) => ({ name: String(index), value }))
  }
  const cells = Object.entries(object.fields ?? {}).map(([name, value]) => ({ name, value }))
  if (!cells.some((cell) => cell.name === 'prev') || !cells.some((cell) => cell.name === 'next')) return cells
  const rank = (cell) => (cell.name === 'prev' ? 0 : cell.name === 'next' ? 2 : 1)
  return cells.sort((a, b) => rank(a) - rank(b))
}

const boxWidth = (object) => Math.max(1, cellsOf(object).length) * CELL_W

// Node: object có field trỏ tới object cùng class, hoặc có field tên `next`.
function linkField(object, byId) {
  if (!object.fields) return null
  if ('next' in object.fields) return 'next'
  for (const [name, value] of Object.entries(object.fields)) {
    if (isRef(value) && byId.get(value.ref)?.cls === object.cls) return name
  }
  return null
}

function formatPrimitive(value, language) {
  if (value === null) return language === 'python' ? 'None' : 'null'
  if (typeof value === 'boolean') return language === 'python' ? (value ? 'True' : 'False') : String(value)
  return String(value)
}

// Xếp object theo hàng/cột: lần lượt theo các biến (hàm ngoài trước), object chưa có chỗ mở hàng mới.
// Object không phải node đứng cột 0, chuỗi node nó trỏ tới nối tiếp bên phải trên cùng hàng.
function layout(heap, stack) {
  const byId = new Map(heap.map((object) => [object.id, object]))
  const position = new Map()
  const rows = []
  const hasContainer = heap.some((object) => !object.items && !linkField(object, byId))

  const placeChain = (startId, row, startCol) => {
    let id = startId
    let col = startCol
    while (id && byId.has(id) && !position.has(id)) {
      position.set(id, { row, col })
      rows[row].push(id)
      const object = byId.get(id)
      const link = linkField(object, byId)
      const next = link ? object.fields[link] : null
      id = isRef(next) ? next.ref : null
      col++
    }
    return id
  }

  // Node đầu của chuỗi chứa `id`: đi ngược theo con trỏ link (`next`) của các node trỏ vào nó. Chuỗi vòng (danh
  // sách vòng chỉ có tail) thì dừng ở node ngay sau `id`, tức tail.next = node đầu.
  const predecessor = new Map()
  for (const object of heap) {
    const link = linkField(object, byId)
    const next = link ? object.fields[link] : null
    if (isRef(next) && next.ref !== object.id && !predecessor.has(next.ref)) predecessor.set(next.ref, object.id)
  }
  const chainStart = (id) => {
    const seen = new Set([id])
    let start = id
    while (predecessor.has(start) && !seen.has(predecessor.get(start))) {
      start = predecessor.get(start)
      seen.add(start)
    }
    return start
  }

  const place = (id) => {
    if (!byId.has(id) || position.has(id)) return
    const object = byId.get(id)
    const row = rows.length
    rows.push([])
    if (linkField(object, byId)) {
      // Chuỗi node lẻ (vd. new_node chưa được nối vào danh sách): thẳng cột với các node của danh sách.
      // Nếu cuối chuỗi trỏ vào một node đã có chỗ, dịch chuỗi để node cuối nằm ngay trước cột của node đó.
      const startCol = hasContainer ? 1 : 0
      const joined = placeChain(id, row, startCol)
      const target = joined && position.get(joined)
      if (target && target.row !== row) {
        const shift = target.col - 1 - (startCol + rows[row].length - 1)
        if (shift > 0) rows[row].forEach((nodeId) => (position.get(nodeId).col += shift))
      }
      return
    }
    position.set(id, { row, col: 0 })
    rows[row].push(id)
    // Container: chuỗi node của field đầu tiên trỏ tới node nằm cùng hàng, bên phải. Container không có field
    // `head` (vd. danh sách chỉ có tail) thì chuỗi bắt đầu từ node đầu danh sách chứ không phải node nó trỏ tới.
    let chained = false
    for (const cell of cellsOf(object)) {
      if (!isRef(cell.value) || position.has(cell.value.ref)) continue
      const target = byId.get(cell.value.ref)
      if (!chained && target && linkField(target, byId)) {
        chained = true
        placeChain('head' in (object.fields ?? {}) ? target.id : chainStart(target.id), row, 1)
      }
    }
  }

  for (const frame of stack) {
    for (const value of [...Object.values(frame.vars), frame.ret]) {
      if (isRef(value)) place(value.ref)
    }
  }
  // Object chỉ đi tới được qua field của object khác (không biến nào trỏ thẳng tới).
  for (const object of heap) place(object.id)

  // Bề rộng mỗi cột = hộp rộng nhất trong cột.
  const colCount = Math.max(0, ...[...position.values()].map((p) => p.col + 1))
  const colWidth = Array.from({ length: colCount }, () => CELL_W * 2)
  for (const [id, p] of position) colWidth[p.col] = Math.max(colWidth[p.col], boxWidth(byId.get(id)))
  return { byId, position, rowCount: rows.length, colWidth, wrapStart: hasContainer ? 1 : 0 }
}

// Chia mỗi hàng (row) thành các dòng (line) vừa bề rộng khung. Dòng đầu: các cột trước `wrapStart`
// (container) rồi tới node; các dòng sau bắt đầu sát lề trái để chứa được nhiều node hơn. Mọi hàng dùng cùng
// cách chia nên node cùng cột vẫn thẳng hàng với nhau.
function wrapLines({ position, rowCount, colWidth, wrapStart }, availableWidth) {
  const leadX = []
  let lead = PAD
  for (let c = 0; c < wrapStart; c++) {
    leadX.push(lead)
    lead += colWidth[c] + COL_GAP
  }
  const nodeWidth = Math.max(CELL_W * 2, ...colWidth.slice(wrapStart))
  const pitch = nodeWidth + COL_GAP
  const usable = availableWidth - PAD - WRAP_MARGIN + COL_GAP
  const firstCapacity = Math.max(1, Math.floor((usable - lead) / pitch))
  // Dòng sau lùi vào một chút để chừa chỗ cho các mũi tên đi dọc lề trái (wrapBack, wrap, down).
  const wrapLeft = PAD + WRAP_MARGIN + 12
  const capacity = Math.max(1, Math.floor((usable - wrapLeft) / pitch))
  // Cột node thứ k -> (dòng thứ mấy trong hàng, vị trí x).
  const slot = (k) =>
    k < firstCapacity
      ? { offset: 0, x: lead + k * pitch }
      : {
          offset: 1 + Math.floor((k - firstCapacity) / capacity),
          x: wrapLeft + ((k - firstCapacity) % capacity) * pitch,
        }

  const lastCol = Array.from({ length: rowCount }, () => 0)
  for (const p of position.values()) lastCol[p.row] = Math.max(lastCol[p.row], p.col)
  const firstLine = []
  let lineCount = 0
  for (let r = 0; r < rowCount; r++) {
    firstLine.push(lineCount)
    lineCount += lastCol[r] < wrapStart ? 1 : slot(lastCol[r] - wrapStart).offset + 1
  }

  const visual = new Map()
  let width = lead
  for (const [id, p] of position) {
    if (p.col < wrapStart) {
      visual.set(id, { line: firstLine[p.row], x: leadX[p.col] })
      width = Math.max(width, leadX[p.col] + colWidth[p.col])
    } else {
      const { offset, x } = slot(p.col - wrapStart)
      visual.set(id, { line: firstLine[p.row] + offset, x })
      width = Math.max(width, x + nodeWidth)
    }
  }
  return { visual, lineCount, width: width + PAD + WRAP_MARGIN }
}

function HeapView({ step, previousStep, language }) {
  const heap = step?.heap ?? []
  const stack = step?.stack ?? []
  // Bề rộng khung chứa, để biết chuỗi node cần xuống dòng ở đâu.
  const isEmpty = heap.length === 0
  const containerRef = useRef(null)
  const [availableWidth, setAvailableWidth] = useState(null)
  useEffect(() => {
    const element = containerRef.current
    if (!element) return undefined
    const observer = new ResizeObserver(() => setAvailableWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [isEmpty])

  if (isEmpty) {
    return (
      <p className="flex min-h-40 items-center justify-center font-mono text-sm text-slate-400">
        {step ? 'Chưa có object nào (chưa tạo node / danh sách).' : 'Bấm Run để xem danh sách của bạn được tạo ra.'}
      </p>
    )
  }

  const grid = layout(heap, stack)
  const { byId, position, wrapStart } = grid
  const { visual, lineCount, width } = wrapLines(grid, availableWidth ?? FALLBACK_WIDTH)
  const previousById = new Map((previousStep?.heap ?? []).map((object) => [object.id, object]))
  const topFrame = stack.at(-1)

  // Tên biến trỏ vào từng object: hàm đang chạy trước (màu nổi), rồi tới các hàm ngoài.
  const labels = new Map()
  const addLabel = (id, name, current) => labels.set(id, [...(labels.get(id) ?? []), { name, current }])
  ;[...stack].reverse().forEach((frame, index) => {
    for (const [name, value] of Object.entries(frame.vars)) {
      if (isRef(value)) addLabel(value.ref, name, index === 0)
    }
  })
  // Node được biến cục bộ (không tính this/self) của hàm đang chạy trỏ tới.
  const focused = new Set(
    Object.entries(topFrame?.vars ?? {})
      .filter(([name, value]) => isRef(value) && name !== 'this' && name !== 'self')
      .map(([, value]) => value.ref),
  )

  // Mọi con trỏ cần vẽ, phân loại theo vị trí hai đầu trên hình (sau khi xuống dòng):
  //   forward: tới object ngay bên phải cùng dòng (next) — mũi tên thẳng;
  //   back: field không phải `next` trỏ về object ngay bên trái (prev) — mũi tên thẳng phía dưới;
  //   wrap / wrapBack: next / prev nối node cuối dòng với node đầu dòng dưới (chuỗi bị xuống dòng);
  //   down: container trỏ tới node ở dòng dưới của chính chuỗi đó (vd. `tail`) — đi dọc lề trái;
  //   up: node trỏ ngược về node ở dòng trên của chính chuỗi đó (vd. node cuối danh sách vòng về head) — đi
  //     dọc lề trái;
  //   below: các trường hợp khác trên cùng dòng (tail, node cuối vòng về head, tự trỏ) — đi vòng phía dưới;
  //   cross: tới object ở dòng khác — đường cong.
  const links = []
  const lanes = Array.from({ length: lineCount }, () => 0)
  for (const object of heap) {
    const p = visual.get(object.id)
    if (!p) continue
    const link = linkField(object, byId)
    // Kề nhau hay không xét theo cột logic (xuống dòng không đổi thứ tự).
    const from = position.get(object.id)
    cellsOf(object).forEach((cell, index) => {
      if (!isRef(cell.value) || !visual.has(cell.value.ref)) return
      const q = visual.get(cell.value.ref)
      const to = position.get(cell.value.ref)
      const sameChainRow = to.row === from.row && from.col >= wrapStart && to.col >= wrapStart
      let kind = 'cross'
      if (cell.value.ref === object.id) kind = 'below'
      else if (q.line === p.line) {
        if (to.row === from.row && to.col === from.col + 1) kind = 'forward'
        else if (to.row === from.row && to.col === from.col - 1 && cell.name !== link) kind = 'back'
        else kind = 'below'
      } else if (sameChainRow && to.col === from.col + 1 && q.line === p.line + 1) kind = 'wrap'
      else if (from.col < wrapStart && to.row === from.row && q.line > p.line) kind = 'down'
      else if (sameChainRow && cell.name === link && q.line < p.line) kind = 'up'
      else if (sameChainRow && to.col === from.col - 1 && q.line === p.line - 1 && cell.name !== link) {
        kind = 'wrapBack'
      }
      links.push({ object, cell, index, target: cell.value.ref, kind, lane: kind === 'below' ? lanes[p.line]++ : 0 })
    })
  }

  // Chiều cao mỗi dòng: tên class + hộp + nhãn biến (hộp có nhiều nhãn nhất) + các mũi tên vòng phía dưới.
  const lineLabelCount = Array.from({ length: lineCount }, () => 0)
  for (const [id, v] of visual) {
    lineLabelCount[v.line] = Math.max(lineLabelCount[v.line], labels.get(id)?.length ?? 0)
  }
  const lineY = []
  const lineBottom = []
  let y = PAD
  for (let l = 0; l < lineCount; l++) {
    lineY.push(y + CLASS_LABEL_H)
    const laneSpace = lanes[l] > 0 ? lanes[l] * LANE_GAP + 8 : 0
    y += CLASS_LABEL_H + BOX_H + lineLabelCount[l] * VAR_LABEL_H + 6 + laneSpace
    lineBottom.push(y)
    y += ROW_GAP
  }
  // Chừa thêm chỗ dưới dòng cuối cho mũi tên down / up chạy ngang.
  const height = y - ROW_GAP + PAD + (links.some((l) => l.kind === 'down' || l.kind === 'up') ? 12 : 0)
  // y của đoạn chạy ngang ngay dưới một dòng: dòng cuối thì sát dưới; dòng khác thì ngay trên dòng sau
  // (khoảng giữa dành cho wrap / wrapBack).
  const gapBelow = (line, extra = 0) => lineBottom[line] + (line === lineCount - 1 ? 8 + extra : 26)

  const boxOf = (id) => {
    const v = visual.get(id)
    return { x: v.x, y: lineY[v.line], w: boxWidth(byId.get(id)), row: v.line }
  }

  const isChanged = (object, cell) => {
    const before = previousById.get(object.id)
    if (!before) return false
    const old = object.items ? before.items?.[Number(cell.name)] : before.fields?.[cell.name]
    return JSON.stringify(old) !== JSON.stringify(cell.value)
  }

  // Đường mũi tên từ chấm của ô (sx, sy) tới hộp đích.
  const arrowPath = ({ kind, lane }, sx, sy, from, to) => {
    if (kind === 'forward') return `M ${sx} ${sy} L ${to.x - 3} ${to.y + BOX_H / 2}`
    if (kind === 'back') return `M ${sx} ${sy} L ${to.x + to.w + 3} ${to.y + BOX_H / 2 + 12}`
    if (kind === 'wrap') {
      // Ra bên phải node cuối dòng, xuống khoảng trống giữa hai dòng, chạy ngang về trái rồi vào cạnh trái
      // node đầu dòng dưới.
      const gy = lineBottom[from.row] + 8
      const rx = from.x + from.w + 8
      const lx = to.x - 8
      const ty = to.y + BOX_H / 2
      return `M ${sx} ${sy} L ${rx} ${sy} L ${rx} ${gy} L ${lx} ${gy} L ${lx} ${ty} L ${to.x - 3} ${ty}`
    }
    if (kind === 'wrapBack') {
      // Ngược lại của wrap (prev): ra bên trái node đầu dòng, lên khoảng trống, chạy ngang sang phải rồi vào
      // cạnh phải node cuối dòng trên.
      const gy = lineBottom[to.row] + 18
      const lx = from.x - 16
      const rx = to.x + to.w + 16
      const ty = to.y + BOX_H / 2 + 12
      return `M ${sx} ${sy} L ${lx} ${sy} L ${lx} ${gy} L ${rx} ${gy} L ${rx} ${ty} L ${to.x + to.w + 3} ${ty}`
    }
    if (kind === 'down') {
      // Ra cạnh trái container (đoạn nằm dưới hộp bị che), đi dọc lề trái xuống dưới dòng của node đích, chạy
      // ngang rồi đi lên vào đáy ô cuối của node đích.
      const gy = gapBelow(to.row, 12)
      const tx = to.x + to.w - CELL_W / 2
      return `M ${sx} ${sy} L 6 ${sy} L 6 ${gy} L ${tx} ${gy} L ${tx} ${to.y + BOX_H + 3}`
    }
    if (kind === 'up') {
      // Xuống dưới dòng của node nguồn, chạy ngang ra lề trái, đi lên tới dưới dòng của node đích, chạy ngang
      // rồi đi lên vào đáy ô cuối của node đích.
      const fy = gapBelow(from.row)
      const gy = gapBelow(to.row)
      const tx = to.x + to.w - CELL_W / 2
      return `M ${sx} ${sy} L ${sx} ${fy} L 14 ${fy} L 14 ${gy} L ${tx} ${gy} L ${tx} ${to.y + BOX_H + 3}`
    }
    if (kind === 'below') {
      // Xuống dưới dòng (dưới cả nhãn biến), chạy ngang rồi đi lên vào đáy hộp đích (ô cuối của hộp).
      const by = lineY[from.row] + BOX_H + lineLabelCount[from.row] * VAR_LABEL_H + 10 + lane * LANE_GAP
      const tx = to === from ? sx + 13 : to.x + to.w - CELL_W / 2 + (lane % 2 ? -8 : 0)
      return `M ${sx} ${sy} L ${sx} ${by} L ${tx} ${by} L ${tx} ${to.y + BOX_H + 3}`
    }
    const above = to.row < from.row
    const tx = to.x + Math.min(to.w, CELL_W) / 2
    const ty = above ? to.y + BOX_H + 3 : to.y - CLASS_LABEL_H + 6
    const pull = above ? 40 : -40
    return `M ${sx} ${sy} C ${sx + 30} ${sy}, ${tx} ${ty + pull}, ${tx} ${ty}`
  }

  const arrows = links.map((link) => {
    const from = boxOf(link.object.id)
    const to = link.target === link.object.id ? from : boxOf(link.target)
    const sx = from.x + link.index * CELL_W + CELL_W / 2
    const sy = from.y + BOX_H / 2 + 6
    return {
      key: `${link.object.id}.${link.cell.name}`,
      d: arrowPath(link, sx, sy, from, to),
      changed: isChanged(link.object, link.cell),
    }
  })

  const fillOf = (object) => {
    if (!previousById.has(object.id) && previousStep) return '#6ee7b7'
    if (focused.has(object.id)) return '#eab308'
    if (object.items || !linkField(object, byId)) return '#93c5fd'
    return '#cbd5e1'
  }

  return (
    <div ref={containerRef} className="overflow-x-auto">
      {/* Vẽ đúng kích thước (1 đơn vị = 1px), không co theo khung. */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className="mx-auto block"
        role="img"
        aria-label="Các object trong bộ nhớ"
      >
        <defs>
          {[
            ['heap-arrow', '#94a3b8'],
            ['heap-arrow-changed', '#ef4444'],
          ].map(([id, color]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
            </marker>
          ))}
        </defs>

        {arrows.map((arrow) => (
          <path
            key={arrow.key}
            d={arrow.d}
            fill="none"
            stroke={arrow.changed ? '#ef4444' : '#94a3b8'}
            strokeWidth={arrow.changed ? 2.5 : 1.75}
            strokeLinejoin="round"
            markerEnd={`url(#${arrow.changed ? 'heap-arrow-changed' : 'heap-arrow'})`}
          />
        ))}

        {heap.map((object) => {
          if (!position.has(object.id)) return null
          const box = boxOf(object.id)
          const cells = cellsOf(object)
          const names = labels.get(object.id) ?? []
          return (
            <g
              key={object.id}
              style={{ transform: `translate(${box.x}px, ${box.y}px)`, transition: 'transform 300ms ease' }}
            >
              <text x={0} y={-5} className="fill-slate-400 font-mono" fontSize="10">
                {object.cls}
                {object.length > cells.length ? ` (${object.length} phần tử)` : ''}
              </text>
              <rect width={box.w} height={BOX_H} rx="6" fill={fillOf(object)} />
              {cells.map((cell, index) => {
                const changed = isChanged(object, cell)
                const cx = index * CELL_W
                return (
                  <g key={cell.name}>
                    {changed && <rect x={cx} width={CELL_W} height={BOX_H} rx="6" fill="#fca5a5" />}
                    {index > 0 && <line x1={cx} y1={0} x2={cx} y2={BOX_H} stroke="#0f172a" strokeOpacity="0.35" />}
                    <text
                      x={cx + CELL_W / 2}
                      y={11}
                      textAnchor="middle"
                      className="fill-slate-600 font-mono"
                      fontSize="9"
                    >
                      {cell.name.length > 7 ? `${cell.name.slice(0, 6)}…` : cell.name}
                    </text>
                    {isRef(cell.value) ? (
                      <circle cx={cx + CELL_W / 2} cy={BOX_H / 2 + 6} r="3.5" fill="#0f172a" />
                    ) : cell.value === null ? (
                      <line
                        x1={cx + 10}
                        y1={BOX_H - 6}
                        x2={cx + CELL_W - 10}
                        y2={16}
                        stroke="#475569"
                        strokeWidth="2"
                      />
                    ) : (
                      <text
                        x={cx + CELL_W / 2}
                        y={BOX_H / 2 + 7}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-slate-900 font-mono font-semibold"
                        fontSize="13"
                      >
                        {String(formatPrimitive(cell.value, language)).slice(0, 6)}
                      </text>
                    )}
                  </g>
                )
              })}
              <rect width={box.w} height={BOX_H} rx="6" fill="none" stroke="#0f172a" strokeOpacity="0.5" />
              {names.map(({ name, current }, index) => (
                <text
                  key={`${name}-${index}`}
                  x={Math.min(box.w, CELL_W) / 2}
                  y={BOX_H + 13 + index * VAR_LABEL_H}
                  textAnchor="middle"
                  className={`font-mono ${current ? 'fill-emerald-300' : 'fill-slate-500'}`}
                  fontSize="11"
                >
                  {index === 0 ? '↑ ' : ''}
                  {name}
                </text>
              ))}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default HeapView
