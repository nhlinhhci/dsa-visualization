// Sandbox: chạy cả một chương trình sinh viên tự viết (class Node, class danh sách, hàm main...) và ghi lại
// trạng thái sau từng dòng: dòng vừa chạy, call stack kèm biến, các object (node) trong heap, output.
// Mỗi ngôn ngữ có một tracer riêng trong server/harness (python_sandbox.py, SandboxTracer.java, cpp_sandbox.py),
// cùng ghi một định dạng trace (xem đầu python_sandbox.py).
import { chown, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  buildTracer,
  COMPILE_TIMEOUT,
  exec,
  GDB_ARGS,
  getJdi,
  HARNESS_DIR,
  IS_WINDOWS,
  LANGUAGES,
  MAX_OUTPUT_LENGTH,
  MISSING_TOOL,
  readTrace,
  RunError,
  SANDBOX,
  SANDBOX_MEMORY,
  SANDBOX_UID_BASE,
  TOOLS,
  withRunSlot,
} from './runner.js'

const MAX_STEPS = 2000
const MAX_CODE_LENGTH = 30000
const RUN_TIMEOUT = 15000

// Tên file sinh viên viết, theo ngôn ngữ.
export const SANDBOX_FILES = { python: 'main.py', cpp: 'main.cpp', java: 'Main.java' }

// Lỗi biên dịch đầu tiên trong file của sinh viên: `file:line[:col]: error: message`.
function compileError(stderr, file) {
  const pattern = /^(.*?):(\d+):(?:\d+:)?\s*(?:fatal )?error:\s*(.*)$/gm
  for (const [, name, line, message] of stderr.matchAll(pattern)) {
    if (path.basename(name) === file) return new RunError('compile', message.trim(), Number(line) - 1)
  }
  return new RunError('compile', stderr.trim().slice(0, 1500) || 'Lỗi biên dịch')
}

async function runPython({ dir, code, tracePath, sandbox }) {
  const python = await TOOLS.python()
  if (!python) throw new RunError('setup', MISSING_TOOL.python)
  const codePath = path.join(dir, 'main.py')
  await writeFile(codePath, code)
  const result = await exec(
    python.command,
    ['-X', 'utf8', path.join(HARNESS_DIR, 'python_sandbox.py'), codePath, tracePath, String(MAX_STEPS)],
    { cwd: dir, timeout: RUN_TIMEOUT, sandbox: sandbox && { ...sandbox, memory: SANDBOX_MEMORY } },
  )
  return { ...result, output: result.stdout, byteOffsets: false }
}

async function runCpp({ dir, code, tracePath, sandbox }) {
  const [compiler, debuggerTool] = await Promise.all([TOOLS.cpp(), TOOLS.gdb()])
  if (!compiler) throw new RunError('setup', MISSING_TOOL.cpp)
  if (!debuggerTool) {
    throw new RunError('setup', 'Server chưa cài gdb nên chưa theo dõi được chương trình C++ (Docker image đã có sẵn).')
  }
  await writeFile(path.join(dir, 'main.cpp'), code)
  await writeFile(path.join(dir, 'sandbox_io.cpp'), await readFile(path.join(HARNESS_DIR, 'sandbox_io.cpp')))
  const exe = path.join(dir, IS_WINDOWS ? 'main.exe' : 'main')
  const compiled = await exec(
    compiler.command,
    [
      '-std=c++17',
      '-O0',
      '-g',
      '-w',
      '-fmax-errors=5',
      ...(IS_WINDOWS ? ['-static'] : []),
      '-o',
      exe,
      'main.cpp',
      'sandbox_io.cpp',
    ],
    { cwd: dir, timeout: COMPILE_TIMEOUT, sandbox },
  )
  if (compiled.timedOut) throw new RunError('timeout', 'Biên dịch quá lâu.')
  if (compiled.code !== 0) throw compileError(compiled.stderr, 'main.cpp')
  const outputPath = path.join(dir, 'dsa_output.txt')
  const result = await exec(
    debuggerTool.command,
    [
      ...GDB_ARGS,
      '-ex',
      `python TRACE_PATH=r'${tracePath}'; OUTPUT_PATH=r'${outputPath}'; MAX_STEPS=${MAX_STEPS}`,
      '-x',
      path.join(HARNESS_DIR, 'cpp_sandbox.py'),
      '--args',
      exe,
    ],
    { cwd: dir, timeout: RUN_TIMEOUT, sandbox: sandbox && { ...sandbox, memory: SANDBOX_MEMORY * 2 } },
  )
  const output = await readFile(outputPath).catch(() => Buffer.alloc(0))
  return { ...result, output, byteOffsets: true }
}

async function runJava({ dir, code, tracePath, sandbox }) {
  const [javac, java] = await Promise.all([TOOLS.javac(), TOOLS.java()])
  if (!javac || !java) throw new RunError('setup', MISSING_TOOL.java)
  const jdi = await getJdi()
  const tracerDir = await buildTracer(javac, jdi)
  await writeFile(path.join(dir, 'Main.java'), code)
  await writeFile(path.join(dir, 'SandboxBoot.java'), await readFile(path.join(HARNESS_DIR, 'SandboxBoot.java')))
  const compiled = await exec(
    javac.command,
    ['-g', '-nowarn', '-encoding', 'UTF-8', '-d', dir, 'Main.java', 'SandboxBoot.java'],
    { cwd: dir, timeout: COMPILE_TIMEOUT, sandbox },
  )
  if (compiled.timedOut) throw new RunError('timeout', 'Biên dịch quá lâu.')
  if (compiled.code !== 0) {
    if (!/Main\.java:\d+:/.test(compiled.stderr) && /SandboxBoot\.java/.test(compiled.stderr)) {
      throw new RunError('compile', 'Cần có `public class Main` với hàm `public static void main(String[] args)`.')
    }
    throw compileError(compiled.stderr, 'Main.java')
  }
  const outputPath = path.join(dir, 'output.txt')
  const args = ['-Xmx128m', '-XX:+UseSerialGC', '-cp', [tracerDir, ...jdi.classpath].join(path.delimiter)]
  if (jdi.version !== '1.8') args.unshift('--add-modules', 'jdk.jdi')
  const result = await exec(
    java.command,
    [...args, 'SandboxTracer', dir, tracePath, String(MAX_STEPS), outputPath],
    { cwd: dir, timeout: RUN_TIMEOUT, sandbox },
  )
  const output = await readFile(outputPath).catch(() => Buffer.alloc(0))
  return { ...result, output, byteOffsets: true }
}

const RUNNERS = { python: runPython, cpp: runCpp, java: runJava }

// Id object do tracer gửi (địa chỉ / id nội bộ, khác nhau mỗi lần chạy) -> o1, o2... theo thứ tự xuất hiện.
function normalizeIds(steps) {
  const ids = new Map()
  const rename = (raw) => {
    const key = String(raw)
    if (!ids.has(key)) ids.set(key, `o${ids.size + 1}`)
    return ids.get(key)
  }
  const value = (v) => (v && typeof v === 'object' && 'ref' in v ? { ref: rename(v.ref) } : v)
  const values = (object) => Object.fromEntries(Object.entries(object).map(([k, v]) => [k, value(v)]))
  for (const step of steps) {
    step.stack = step.stack.map((frame) => ({
      ...frame,
      vars: values(frame.vars),
      ...('ret' in frame && { ret: value(frame.ret) }),
    }))
    step.heap = step.heap.map((object) => ({
      ...object,
      id: rename(object.id),
      ...(object.fields && { fields: values(object.fields) }),
      ...(object.items && { items: object.items.map(value) }),
    }))
  }
}

// Khi hàm giữ danh sách (thường là main) return, các object không còn biến nào trỏ tới nên các step sau
// (vd. dòng `main()` ở cuối file Python) có heap rỗng. Giữ lại các object của step trước đó để vẫn xem được
// danh sách hoàn chỉnh; `retained` là tên hàm vừa kết thúc (giao diện ghi chú cho sinh viên).
function retainFinalObjects(steps) {
  let kept = null
  for (let i = 1; i < steps.length; i++) {
    const step = steps[i]
    const previous = steps[i - 1]
    if (step.heap.length > 0) {
      kept = null
      continue
    }
    if (!kept && previous.heap.length > 0 && step.stack.length < previous.stack.length) {
      kept = { heap: previous.heap, fn: previous.stack.at(-1)?.fn ?? 'main' }
    }
    if (kept) {
      step.heap = kept.heap
      step.retained = kept.fn
    }
  }
}

async function runInTempDir({ language, code, slot }) {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsa-sandbox-'))
  const tracePath = path.join(dir, 'trace.ndjson')
  const sandbox = SANDBOX ? { uid: SANDBOX_UID_BASE + slot } : null
  try {
    if (sandbox) await chown(dir, sandbox.uid, sandbox.uid)
    let result = null
    let error = null
    try {
      result = await RUNNERS[language]({ dir, code, tracePath, sandbox })
    } catch (e) {
      if (!(e instanceof RunError)) throw e
      error = e
    }

    const records = await readTrace(tracePath)
    const steps = records
      .filter((record) => record.t === 'step')
      .map(({ line, stack, heap, out }) => ({ line, stack, heap, out }))
    const traceError = records.find((record) => record.t === 'error')
    const done = records.some((record) => record.t === 'done')

    // Output: Java / C++ đếm theo byte (UTF-8), đổi sang số ký tự để giao diện cắt chuỗi cho đúng.
    // Bỏ \r của Windows (Python đếm ký tự trước khi \n được đổi thành \r\n).
    const text = (buffer) => buffer.toString('utf8').replace(/\r\n/g, '\n')
    let output = ''
    if (result) {
      const raw = result.output
      if (result.byteOffsets) {
        const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw)
        output = text(bytes)
        for (const step of steps) step.out = text(bytes.subarray(0, step.out)).length
      } else {
        output = String(raw).replace(/\r\n/g, '\n')
      }
    }
    for (const step of steps) step.out = Math.min(step.out, MAX_OUTPUT_LENGTH)
    normalizeIds(steps)
    retainFinalObjects(steps)

    if (!error && traceError) {
      const { kind, line, message } = traceError
      error = new RunError(
        kind,
        kind === 'limit'
          ? `Chương trình chạy quá ${MAX_STEPS} bước. Kiểm tra lại điều kiện dừng của vòng lặp (vd. quên cur = cur.next).`
          : message,
        Number.isInteger(line) && line >= 0 ? line : null,
      )
    } else if (!error && result?.timedOut) {
      error = new RunError(
        'timeout',
        `Chương trình chạy quá ${RUN_TIMEOUT / 1000} giây. Có thể có vòng lặp vô hạn.`,
        steps.at(-1)?.line ?? null,
      )
    } else if (!error && !done) {
      const stderr = result?.stderr?.trim() ?? ''
      error = new RunError(
        'runtime',
        `Chương trình dừng bất thường (mã thoát ${result?.code}).\n${stderr}`.trim(),
        steps.at(-1)?.line ?? null,
      )
    }

    return {
      steps,
      output: output.slice(0, MAX_OUTPUT_LENGTH),
      error: error && { type: error.type, line: error.line, message: error.message },
    }
  } finally {
    if (sandbox) {
      await exec('pkill', ['-KILL', '-u', String(sandbox.uid)], { timeout: 5000 }).catch(() => {})
    }
    rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

function failure(message) {
  return { steps: [], output: '', error: { type: 'setup', line: null, message } }
}

export async function runSandbox(request) {
  const { language, code } = request ?? {}
  if (!LANGUAGES.includes(language)) return failure('Ngôn ngữ không được hỗ trợ.')
  if (typeof code !== 'string' || !code.trim()) return failure('Chưa có code để chạy.')
  if (code.length > MAX_CODE_LENGTH) return failure(`Code dài quá ${MAX_CODE_LENGTH} ký tự.`)
  return withRunSlot(
    (slot) => runInTempDir({ language, code: code.replace(/\r\n/g, '\n'), slot }),
    failure,
  )
}
