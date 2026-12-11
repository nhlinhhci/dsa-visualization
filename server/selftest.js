// Tự kiểm tra server chạy code: chạy mọi code đáp án ở mọi ngôn ngữ có trên máy và,
// nếu sandbox đang bật, kiểm tra code sinh viên không ra được mạng và không có quyền root.
// Cách dùng: `npm run selftest` (thoát với mã 1 nếu có lỗi).
import { algorithms } from '../src/algorithms/index.js'
import { codeTemplates } from '../src/data/codeTemplates.js'
import { RECURSION_EXPECTED_OUTPUT } from '../src/data/recursionTemplates.js'
import { SANDBOX_TEMPLATES } from '../src/data/sandboxTemplates.js'
import { LANGUAGES, runCode, warmUp } from './runner.js'
import { runSandbox } from './sandbox.js'

// Đi theo một field con trỏ từ `start`, tối đa 10 node; dừng khi gặp lại node đã đi qua (danh sách vòng).
function walk(byId, start, field) {
  const values = []
  const seen = new Set()
  for (let ref = start; ref?.ref && !seen.has(ref.ref) && values.length < 10; ref = byId.get(ref.ref)?.fields[field]) {
    seen.add(ref.ref)
    values.push(byId.get(ref.ref)?.fields.val)
  }
  return values
}

// Kết quả mong đợi khi chạy code mẫu của từng sandbox cấu trúc dữ liệu, ở mọi biến thể con trỏ (chỉ head / chỉ
// tail / cả hai; main giống nhau nên danh sách giống nhau): giá trị đi từ node đầu theo next; có tail thì tail phải
// là node cuối (Doubly: đi ngược từ tail theo prev ra danh sách đảo ngược). Không có head thì node đầu là
// tail.next (Circular) hoặc node cuối cùng khi đi ngược từ tail (Doubly).
const SANDBOX_CHECKS = {
  singlyLinkedList: { values: [4, 1, 3] },
  doublyLinkedList: { values: [4, 3, 1], backward: true },
  circularLinkedList: { values: [3, 1, 4], circular: true },
}

function readList(list, byId, check, variant) {
  const hasTail = variant !== 'head'
  let head = list?.fields.head
  if (variant === 'tail') {
    const tail = byId.get(list?.fields.tail?.ref)
    if (check.circular) head = tail?.fields.next
    else {
      const backward = walk(byId, list?.fields.tail, 'prev')
      let node = tail
      for (let i = 1; i < backward.length; i++) node = byId.get(node?.fields.prev?.ref)
      head = node ? { ref: node.id } : null
    }
  }
  const values = walk(byId, head, 'next')
  const result = { values }
  let last = byId.get(head?.ref)
  for (let i = 1; i < values.length; i++) last = byId.get(last?.fields.next?.ref)
  if (check.circular) result.backToHead = Boolean(last) && last.fields.next?.ref === head.ref
  if (hasTail) {
    result.tailIsLast = Boolean(last) && list.fields.tail?.ref === last.id
    if (check.backward) result.backward = walk(byId, list.fields.tail, 'prev')
  }
  return result
}

function expectedList(check, variant) {
  const result = { values: check.values }
  if (check.circular) result.backToHead = true
  if (variant !== 'head') {
    result.tailIsLast = true
    if (check.backward) result.backward = [...check.values].reverse()
  }
  return result
}

// Số lời gọi hàm đệ quy mong đợi của từng ví dụ Recursion: factorial(4), fib(5), hanoi(3).
const RECURSION_CALLS = { factorial: ['factorial', 4], fibonacci: ['fib', 15], hanoi: ['hanoi', 15] }

// Đếm số lời gọi hàm `fn`: mỗi lần stack sâu thêm một frame tên `fn`.
function countCalls(steps, fn) {
  let calls = 0
  let previous = []
  for (const step of steps) {
    step.stack.forEach((frame, depth) => {
      if (frame.fn === fn && (depth >= previous.length || previous[depth] !== frame.fn)) calls++
    })
    // Frame vừa trả về (có `ret`) không còn ở step sau.
    previous = step.stack.map((frame) => frame.fn)
    if ('ret' in (step.stack.at(-1) ?? {})) previous.pop()
  }
  return calls
}

const UNSORTED = [38, 27, 43, 3, 9, 82, 10, 27]
const SORTED = [3, 9, 10, 27, 38, 43, 82, 90]

let failures = 0
function report(ok, name, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const status = await warmUp()
console.log('Code runner:', JSON.stringify(status))

for (const language of LANGUAGES) {
  if (!status.languages[language]) {
    report(false, language, 'chưa cài trên máy này')
    continue
  }
  for (const algorithm of algorithms.filter((item) => !item.sandbox)) {
    const array = algorithm.requiresSortedInput ? SORTED : UNSORTED
    const code = codeTemplates[algorithm.id][language].join('\n')
    const targets = algorithm.category === 'search' ? [43, 5] : [undefined]
    for (const target of targets) {
      const started = Date.now()
      const run = await runCode({ algorithm: algorithm.id, language, code, array, target })
      const expected =
        algorithm.category === 'search' ? array.indexOf(target) : JSON.stringify([...array].sort((a, b) => a - b))
      const actual = algorithm.category === 'search' ? run.result : JSON.stringify(run.finalArray)
      report(
        // Mỗi step phải kèm biến cục bộ (C++ cần gdb trên máy).
        !run.error && actual === expected && run.steps.length > 0 && run.steps.some((step) => step.vars),
        `${algorithm.id}/${language}${target === undefined ? '' : ` target=${target}`}`,
        `${Date.now() - started}ms steps=${run.steps.length}${run.error ? ` ${JSON.stringify(run.error)}` : ''}`,
      )
    }
  }

  // Sandbox cấu trúc dữ liệu: chạy code mẫu của từng cấu trúc, đọc danh sách ở bước cuối còn object
  // (Python: sau khi main() return thì danh sách không còn biến nào giữ).
  for (const [structure, check] of Object.entries(SANDBOX_CHECKS)) {
    const example = SANDBOX_TEMPLATES[structure].find((template) => template.id === 'example')
    for (const [variant, code] of Object.entries(example.variants)) {
      const started = Date.now()
      const sandboxRun = await runSandbox({ language, code: code[language] })
      const last = sandboxRun.steps.findLast((step) => step.heap.length > 0)
      const byId = new Map((last?.heap ?? []).map((object) => [object.id, object]))
      const list = [...byId.values()].find(
        (object) => object.fields && ('head' in object.fields || 'tail' in object.fields),
      )
      const actual = readList(list, byId, check, variant)
      report(
        !sandboxRun.error && JSON.stringify(actual) === JSON.stringify(expectedList(check, variant)),
        `sandbox ${structure}[${variant}]/${language}`,
        `${Date.now() - started}ms steps=${sandboxRun.steps.length} list=${JSON.stringify(actual)}${
          sandboxRun.error ? ` ${JSON.stringify(sandboxRun.error)}` : ''
        }`,
      )
    }
    // Khung trống (mọi biến thể) phải chạy được ngay, không lỗi.
    const blank = SANDBOX_TEMPLATES[structure].find((template) => template.id === 'blank')
    for (const [variant, code] of Object.entries(blank.variants)) {
      const blankRun = await runSandbox({ language, code: code[language] })
      report(
        !blankRun.error,
        `sandbox ${structure}[${variant}] blank/${language}`,
        blankRun.error ? JSON.stringify(blankRun.error) : '',
      )
    }
  }
}

for (const language of LANGUAGES.filter((item) => status.languages[item])) {
  for (const [example, [fn, expectedCalls]] of Object.entries(RECURSION_CALLS)) {
    const started = Date.now()
    const template = SANDBOX_TEMPLATES.recursion.find((item) => item.id === example)
    const recursionRun = await runSandbox({ language, code: template.code[language] })
    const calls = countCalls(recursionRun.steps, fn)
    const printed = recursionRun.output.includes(RECURSION_EXPECTED_OUTPUT[example])
    report(
      !recursionRun.error && calls === expectedCalls && printed,
      `recursion ${example}/${language}`,
      `${Date.now() - started}ms steps=${recursionRun.steps.length} calls=${calls} output=${JSON.stringify(
        recursionRun.output.split('\n')[0],
      )}${recursionRun.error ? ` ${JSON.stringify(recursionRun.error)}` : ''}`,
    )
  }
}

// Nhiều lượt chạy cùng lúc phải ra kết quả độc lập và đúng.
const parallel = await Promise.all(
  LANGUAGES.filter((language) => status.languages[language]).flatMap((language) =>
    [0, 1, 2].map((offset) => {
      const array = UNSORTED.map((value) => value + offset)
      return runCode({
        algorithm: 'quickSort',
        language,
        code: codeTemplates.quickSort[language].join('\n'),
        array,
      }).then((run) =>
        JSON.stringify(run.finalArray) === JSON.stringify([...array].sort((a, b) => a - b))
          ? null
          : `${language}+${offset} ${JSON.stringify(run.error ?? run.finalArray)}`,
      )
    }),
  ),
)
const parallelFailures = parallel.filter(Boolean)
report(
  parallelFailures.length === 0,
  'parallel runs',
  `${parallel.length - parallelFailures.length}/${parallel.length}${parallelFailures.map((failure) => `
     ${failure}`).join('')}`,
)

if (status.sandbox && status.languages.python) {
  const probe = (body) =>
    runCode({
      algorithm: 'bubbleSort',
      language: 'python',
      code: `def bubble_sort(arr):\n${body}`,
      array: [2, 1],
    })

  const uid = await probe('    import os\n    print(os.getuid())')
  report(/^\d+$/.test(uid.output.trim()) && uid.output.trim() !== '0', 'sandbox: không chạy bằng root', `uid=${uid.output.trim()}`)

  const network = await probe(
    '    import socket\n    socket.create_connection(("1.1.1.1", 53), timeout=3)\n    print("connected")',
  )
  report(!network.output.includes('connected') && network.error?.type === 'runtime', 'sandbox: không có mạng', network.error?.message ?? '')

  const write = await probe('    open("/etc/dsa-selftest", "w").write("x")\n    print("written")')
  report(!write.output.includes('written') && write.error?.type === 'runtime', 'sandbox: không ghi được file hệ thống', write.error?.message ?? '')

  const fork = await probe('    import os\n    while True:\n        os.fork()')
  report(Boolean(fork.error), 'sandbox: chặn fork bomb', fork.error?.type ?? '')

  const after = await probe('    arr.sort()')
  report(!after.error && JSON.stringify(after.finalArray) === '[1,2]', 'sandbox: vẫn chạy được sau fork bomb')
} else {
  console.log('(Bỏ qua kiểm tra sandbox: sandbox đang tắt hoặc thiếu Python.)')
}

console.log(failures === 0 ? '\nTất cả đều đạt.' : `\n${failures} mục lỗi.`)
process.exit(failures === 0 ? 0 : 1)
