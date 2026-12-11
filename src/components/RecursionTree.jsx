import { useEffect, useMemo, useRef } from 'react'

// Cây đệ quy: mỗi lời gọi hàm là một hộp `tên(đối số)`, lời gọi con nằm ở tầng dưới, nối bằng đường thẳng.
// Cây dựng từ call stack của các step sandbox (không cần tracer ghi thêm gì):
//   - stack sâu hơn step trước -> lời gọi mới, là con của hàm đang ở đỉnh stack;
//   - frame ở đỉnh có `ret` -> lời gọi đó trả về giá trị này ngay tại step đó;
//   - stack nông hơn (hoặc cùng độ sâu nhưng khác tên hàm) -> các lời gọi cũ đã kết thúc.
// Vị trí các hộp tính trên cây đầy đủ của cả lần chạy nên khi chuyển bước, hộp mới hiện ra đúng chỗ, các hộp
// cũ không bị dời đi. Màu: đang chạy (vàng), đang chờ lời gọi con trả về (viền xanh), đã trả về (xanh lá),
// vừa trả về ở bước này (xanh lá đậm, chữ đậm).

const LEVEL_H = 66
const BOX_H = 30
const GAP = 14
const PAD = 16
const CHAR_W = 7.2

function formatValue(value, language) {
  if (value === null) return language === 'python' ? 'None' : 'null'
  if (typeof value === 'boolean') return language === 'python' ? (value ? 'True' : 'False') : String(value)
  if (typeof value === 'object') return '…'
  return String(value)
}

// Frame `global` (code ở cấp module của Python) không phải một lời gọi hàm nên không vẽ.
const callFrames = (step) => step.stack.filter((frame) => frame.fn !== 'global')

function buildCallTree(steps) {
  const nodes = []
  const pathAt = []
  let path = []
  const end = (id, index) => {
    if (nodes[id].end === null) nodes[id].end = index
  }
  steps.forEach((step, index) => {
    const stack = callFrames(step)
    // Cùng độ sâu nhưng khác hàm: lời gọi cũ đã kết thúc, đây là lời gọi khác.
    const differ = path.findIndex((id, depth) => depth < stack.length && nodes[id].fn !== stack[depth].fn)
    const keep = Math.min(differ < 0 ? path.length : differ, stack.length)
    while (path.length > keep) end(path.pop(), index - 1)
    while (path.length < stack.length) {
      const frame = stack[path.length]
      const parent = path.at(-1) ?? null
      const node = {
        id: nodes.length,
        fn: frame.fn,
        args: frame.fn === 'main' ? [] : Object.values(frame.vars),
        parent,
        children: [],
        start: index,
        end: null,
        hasRet: false,
        ret: null,
      }
      if (parent !== null) nodes[parent].children.push(node.id)
      nodes.push(node)
      path.push(node.id)
    }
    pathAt.push([...path])
    const top = stack.at(-1)
    if (top && 'ret' in top) {
      const id = path.pop()
      nodes[id].hasRet = true
      nodes[id].ret = top.ret
      end(id, index)
    }
  })
  return { nodes, pathAt }
}

// Xếp cây: mỗi cây con chiếm bề rộng = max(hộp gốc, tổng bề rộng các cây con); gốc nằm giữa phần của nó.
function layoutTree(nodes, labelOf) {
  const width = new Map()
  const boxWidth = (node) => Math.max(56, labelOf(node).length * CHAR_W + 18)
  const measure = (id) => {
    const node = nodes[id]
    const childrenWidth =
      node.children.reduce((sum, child) => sum + measure(child), 0) + GAP * Math.max(0, node.children.length - 1)
    const w = Math.max(boxWidth(node), childrenWidth)
    width.set(id, w)
    return w
  }
  const position = new Map()
  let depthMax = 0
  const place = (id, left, depth) => {
    const node = nodes[id]
    const w = width.get(id)
    depthMax = Math.max(depthMax, depth)
    position.set(id, { cx: left + w / 2, y: PAD + depth * LEVEL_H, w: boxWidth(node) })
    const childrenWidth =
      node.children.reduce((sum, child) => sum + width.get(child), 0) + GAP * Math.max(0, node.children.length - 1)
    let x = left + (w - childrenWidth) / 2
    for (const child of node.children) {
      place(child, x, depth + 1)
      x += width.get(child) + GAP
    }
  }
  const roots = nodes.filter((node) => node.parent === null)
  let x = PAD
  for (const root of roots) {
    measure(root.id)
    place(root.id, x, 0)
    x += width.get(root.id) + GAP * 2
  }
  return { position, width: x - GAP * 2 + PAD, height: PAD * 2 + depthMax * LEVEL_H + BOX_H + 18 }
}

function RecursionTree({ steps, stepIndex, language }) {
  const scrollRef = useRef(null)
  const labelOf = (node) => `${node.fn}(${node.args.map((value) => formatValue(value, language)).join(', ')})`
  const { nodes, pathAt } = useMemo(() => buildCallTree(steps), [steps])
  const tree = useMemo(
    () => layoutTree(nodes, (node) => `${node.fn}(${node.args.map((v) => formatValue(v, language)).join(', ')})`),
    [nodes, language],
  )

  const path = pathAt[stepIndex] ?? []
  const activeId = path.at(-1)
  const active = activeId === undefined ? null : tree.position.get(activeId)

  // Lời gọi đang chạy luôn nằm trong khung nhìn (cuộn bên trong khung, không cuộn cả trang).
  useEffect(() => {
    const container = scrollRef.current
    if (!container || !active) return
    const margin = 24
    const left = active.cx - active.w / 2 - margin
    const right = active.cx + active.w / 2 + margin
    const top = active.y - margin
    const bottom = active.y + BOX_H + margin + 16
    let { scrollLeft, scrollTop } = container
    if (left < scrollLeft) scrollLeft = left
    else if (right > scrollLeft + container.clientWidth) scrollLeft = right - container.clientWidth
    if (top < scrollTop) scrollTop = top
    else if (bottom > scrollTop + container.clientHeight) scrollTop = bottom - container.clientHeight
    container.scrollTo({ left: scrollLeft, top: scrollTop })
  }, [active])

  const visible = nodes.filter((node) => node.start <= stepIndex)
  if (visible.length === 0) {
    return (
      <p className="flex min-h-40 items-center justify-center px-4 text-center font-mono text-sm text-slate-400">
        {steps.length
          ? 'Chưa có lời gọi hàm nào.'
          : 'Bấm Run để xem cây các lời gọi hàm (đệ quy) của chương trình.'}
      </p>
    )
  }

  const onStack = new Set(path)
  const stateOf = (node) => {
    if (node.id === activeId && node.end !== stepIndex) return 'running'
    if (node.end === stepIndex) return 'returning'
    if (onStack.has(node.id)) return 'waiting'
    return 'done'
  }
  const STYLE = {
    running: { fill: '#eab308', stroke: '#facc15', text: '#0f172a' },
    waiting: { fill: '#0f172a', stroke: '#34d399', text: '#e2e8f0' },
    returning: { fill: '#16a34a', stroke: '#4ade80', text: '#f0fdf4' },
    done: { fill: '#14532d', stroke: '#166534', text: '#bbf7d0' },
  }

  return (
    <div ref={scrollRef} className="max-h-[28rem] overflow-auto">
      <svg
        width={tree.width}
        height={tree.height}
        viewBox={`0 0 ${tree.width} ${tree.height}`}
        className="mx-auto block"
        role="img"
        aria-label="Cây các lời gọi hàm"
      >
        {visible.map((node) => {
          if (node.parent === null) return null
          const from = tree.position.get(node.parent)
          const to = tree.position.get(node.id)
          return (
            <line
              key={`edge-${node.id}`}
              x1={from.cx}
              y1={from.y + BOX_H}
              x2={to.cx}
              y2={to.y}
              stroke={onStack.has(node.id) ? '#34d399' : '#475569'}
              strokeWidth={onStack.has(node.id) ? 2 : 1.5}
            />
          )
        })}
        {visible.map((node) => {
          const p = tree.position.get(node.id)
          const state = stateOf(node)
          const style = STYLE[state]
          const finished = state === 'returning' || state === 'done'
          return (
            <g key={node.id} data-state={state}>
              <rect
                x={p.cx - p.w / 2}
                y={p.y}
                width={p.w}
                height={BOX_H}
                rx="7"
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth={state === 'running' || state === 'returning' ? 2.5 : 1.5}
              />
              <text
                x={p.cx}
                y={p.y + BOX_H / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fill={style.text}
                className="font-mono"
                fontSize="12"
                fontWeight={state === 'running' || state === 'returning' ? 700 : 500}
              >
                {labelOf(node)}
              </text>
              {finished && (
                <text
                  x={p.cx}
                  y={p.y + BOX_H + 13}
                  textAnchor="middle"
                  className={`font-mono ${state === 'returning' ? 'fill-green-300' : 'fill-green-500'}`}
                  fontSize="11"
                  fontWeight={state === 'returning' ? 700 : 400}
                >
                  {node.hasRet && node.ret !== null ? `↩\uFE0E ${formatValue(node.ret, language)}` : '✓ xong'}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default RecursionTree
