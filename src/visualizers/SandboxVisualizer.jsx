import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  GitBranch,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Terminal,
  TextCursorInput,
} from 'lucide-react'
import { runSandbox } from '../api/runSandbox.js'
import CallStackPanel from '../components/CallStackPanel.jsx'
import HeapView from '../components/HeapView.jsx'
import RecursionTree from '../components/RecursionTree.jsx'
import IDEPanel from '../components/IDEPanel.jsx'
import { AUTO_RUN_DELAY, lastStepAtLine, notRunYetNotice, stepForSelection } from '../components/liveRun.js'
import ToggleChip from '../components/ToggleChip.jsx'
import { pointerKey, SANDBOX_FILE_NAMES, templateCode, templateLabel } from '../data/sandboxTemplates.js'

const MIN_DELAY = 100
const MAX_DELAY = 1500

const ERROR_TITLES = {
  compile: 'Lỗi cú pháp / biên dịch',
  runtime: 'Lỗi khi chạy',
  timeout: 'Quá thời gian',
  limit: 'Quá số bước cho phép',
  setup: 'Không chạy được',
}

const buttonClass =
  'flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40'

const EMPTY_RESULT = { steps: [], output: '' }

// Sandbox cấu trúc dữ liệu: sinh viên tự viết cả chương trình (Node, class danh sách, các hàm, main),
// bấm Run (hoặc bật Auto: tự chạy lại mỗi khi xuống dòng) để xem từng bước chương trình tạo / nối node.
// `view`: 'heap' (mặc định — vẽ bộ nhớ: node, danh sách) hoặc 'recursion' (vẽ cây các lời gọi hàm; bộ nhớ chỉ
// hiện khi chương trình có tạo object / mảng).
// `pointerDefault`: { head, tail } — danh sách liên kết bật sẵn con trỏ nào (chỉ dùng khi mẫu có biến thể).
function SandboxVisualizer({
  title,
  view = 'heap',
  templates,
  pointerDefault = { head: true, tail: false },
  language,
  setLanguage,
  code,
  onCodeChange,
}) {
  // Kết quả đang hiển thị (lần chạy gần nhất có step) và lỗi / output của lần chạy gần nhất.
  const [result, setResult] = useState(EMPTY_RESULT)
  const [error, setError] = useState(null)
  const [status, setStatus] = useState('idle')
  const [stepIndex, setStepIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [delay, setDelay] = useState(500)
  const [autoMode, setAutoMode] = useState(true)
  const [isStale, setIsStale] = useState(false)
  // Chiều cao thanh điều khiển (dính ở đầu màn hình); khung visualize dính ngay bên dưới nó.
  const headerRef = useRef(null)
  const [headerHeight, setHeaderHeight] = useState(0)
  useEffect(() => {
    const element = headerRef.current
    if (!element) return undefined
    const observer = new ResizeObserver(() => setHeaderHeight(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  // Thông báo khi dòng đang viết chưa được chạy tới (vd. hàm chưa được gọi trong main).
  const [notice, setNotice] = useState(null)
  const runIdRef = useRef(0)
  const cursorRef = useRef({ line: 0, doc: null, selection: { from: 0, to: 0 } })
  const autoTimerRef = useRef(null)

  const { steps, output } = result
  const lastStepIndex = Math.max(steps.length - 1, 0)
  const shownIndex = Math.min(stepIndex, lastStepIndex)
  const step = steps[shownIndex] ?? null
  const previousStep = shownIndex > 0 ? steps[shownIndex - 1] : null
  const isAtEnd = shownIndex >= lastStepIndex
  const isAutoPlaying = isPlaying && !isAtEnd
  const isRunning = status === 'running'
  const topFrame = step?.stack.at(-1)

  useEffect(() => {
    if (!isAutoPlaying) return
    const id = setInterval(() => setStepIndex((index) => Math.min(index + 1, lastStepIndex)), delay)
    return () => clearInterval(id)
  }, [isAutoPlaying, delay, lastStepIndex])

  useEffect(() => () => clearTimeout(autoTimerRef.current), [])

  // Chọn step ứng với dòng con trỏ đang đứng (chế độ Auto).
  // Hiện bước của dòng con trỏ / vùng đang chọn (Auto và Ctrl+Enter).
  const focusCursorLine = (nextSteps) => {
    const { doc, selection } = cursorRef.current
    const { index, label } = stepForSelection(nextSteps, selection, doc)
    if (index >= 0) {
      setStepIndex(index)
      setNotice(null)
    } else {
      setStepIndex(Math.max(nextSteps.length - 1, 0))
      setNotice(nextSteps.length ? notRunYetNotice(label, 'hàm chứa nó đã được gọi trong main chưa?') : null)
    }
  }

  const run = async (source, codeToRun = code, runLanguage = language) => {
    clearTimeout(autoTimerRef.current)
    const runId = ++runIdRef.current
    setStatus('running')
    setIsPlaying(false)
    const response = await runSandbox({ language: runLanguage, code: codeToRun })
    if (runId !== runIdRef.current) return
    setStatus('done')
    setError(response.error)
    setIsStale(false)
    // Lỗi trước khi chạy được dòng nào (vd. đang gõ dở, lỗi cú pháp): giữ hình của lần chạy trước.
    if (response.steps.length === 0 && response.error) return
    setResult({ steps: response.steps, output: response.output })
    if (source === 'auto' || source === 'cursor') {
      focusCursorLine(response.steps)
    } else {
      setNotice(null)
      setStepIndex(0)
      setIsPlaying(true)
    }
  }

  const scheduleAutoRun = (nextCode) => {
    clearTimeout(autoTimerRef.current)
    autoTimerRef.current = setTimeout(() => run('auto', nextCode), AUTO_RUN_DELAY)
  }

  const handleCodeChange = (value) => {
    const lineCountChanged = value.split('\n').length !== code.split('\n').length
    onCodeChange(language, value)
    if (status !== 'idle') setIsStale(true)
    // Auto: chạy lại mỗi khi số dòng thay đổi (nhấn Enter, xóa dòng, dán nhiều dòng).
    if (autoMode && lineCountChanged) scheduleAutoRun(value)
  }

  const handleCursorLineChange = (line, { docChanged, doc, selection }) => {
    cursorRef.current = { line, doc, selection }
    // Auto: bấm chuột vào một dòng đã chạy thì hiện lại thời điểm dòng đó chạy xong (lần cuối).
    if (!docChanged && selection.from === selection.to && autoMode && !isPlaying && steps.length && !isStale) {
      const index = lastStepAtLine(steps, line)
      if (index >= 0) {
        setStepIndex(index)
        setNotice(null)
      }
    }
  }

  // Ctrl+Enter / nút "Tới con trỏ": hiện ngay bước của dòng con trỏ / vùng đang chọn. Code chưa đổi từ lần chạy
  // trước thì chỉ nhảy tới bước đó; đã đổi thì chạy lại trước.
  const handleRunAtCursor = (selection, doc) => {
    if (selection) cursorRef.current = { ...cursorRef.current, selection, doc }
    setIsPlaying(false)
    if (status === 'done' && !isStale && steps.length) focusCursorLine(steps)
    else if (code.trim()) run('cursor')
  }

  const handleChangeLanguage = (nextLanguage) => {
    runIdRef.current++
    clearTimeout(autoTimerRef.current)
    setLanguage(nextLanguage)
    setResult(EMPTY_RESULT)
    setError(null)
    setStatus('idle')
    setStepIndex(0)
    setNotice(null)
  }

  // Con trỏ head / tail (danh sách liên kết): mỗi mẫu có các biến thể theo con trỏ. Mẫu đang dùng và con trỏ đang
  // chọn đoán từ code hiện tại (code là một mẫu nguyên vẹn), nếu không thì lấy mặc định.
  const hasVariants = templates.some((item) => item.variants)
  const matchTemplate = (source) => {
    for (const item of templates) {
      if (item.code?.[language] === source) return { id: item.id, pointers: null }
      for (const [key, variant] of Object.entries(item.variants ?? {})) {
        if (variant[language] === source) return { id: item.id, pointers: { head: key !== 'tail', tail: key !== 'head' } }
      }
    }
    return null
  }
  const [pointers, setPointers] = useState(() => matchTemplate(code)?.pointers ?? pointerDefault)
  const [templateId, setTemplateId] = useState(() => matchTemplate(code)?.id ?? templates[0].id)
  // Cấu trúc có cho phép tổ hợp con trỏ này không (vd. Singly không thể chỉ có tail; phải còn ít nhất một con trỏ).
  const allows = (next) => (next.head || next.tail) && templates.every((item) => item.variants?.[pointerKey(next)])

  const loadCode = (next) => {
    runIdRef.current++
    clearTimeout(autoTimerRef.current)
    onCodeChange(language, next)
    setResult(EMPTY_RESULT)
    setError(null)
    setStatus('idle')
    setStepIndex(0)
    setNotice(null)
  }

  // Chỉ hỏi lại khi sinh viên đã tự sửa code (code hiện tại không phải một mẫu nguyên vẹn).
  const confirmReplace = (message) => matchTemplate(code) !== null || window.confirm(message)

  const handleLoadTemplate = (nextId) => {
    const template = templates.find((item) => item.id === nextId)
    if (!template) return
    const next = templateCode(template, pointers)[language]
    setTemplateId(nextId)
    if (next === code) return
    if (!confirmReplace('Thay code hiện tại bằng code mẫu? Code bạn đang viết sẽ mất.')) return
    loadCode(next)
  }

  // Bật / tắt head hoặc tail: đổi sang biến thể tương ứng của mẫu đang dùng.
  const handleTogglePointer = (name, value) => {
    const nextPointers = { ...pointers, [name]: value }
    if (!allows(nextPointers)) return
    const template = templates.find((item) => item.id === templateId) ?? templates[0]
    const next = templateCode(template, nextPointers)[language]
    if (
      next !== code &&
      !confirmReplace(
        `${value ? 'Thêm' : 'Bỏ'} con trỏ ${name} sẽ thay code hiện tại bằng code mẫu tương ứng. Code bạn đang viết sẽ mất.`,
      )
    ) {
      return
    }
    setPointers(nextPointers)
    if (next !== code) loadCode(next)
  }

  // Lý do không bấm được một ô con trỏ (hiện khi rê chuột).
  const pointerTitle = (name) => {
    const nextPointers = { ...pointers, [name]: !pointers[name] }
    if (allows(nextPointers)) return `${pointers[name] ? 'Bỏ' : 'Thêm'} con trỏ ${name} (code mẫu đổi theo)`
    if (!nextPointers.head && !nextPointers.tail) return 'Danh sách phải có ít nhất một con trỏ (head hoặc tail)'
    return `Cấu trúc này không thể chỉ có ${nextPointers.head ? 'head' : 'tail'}: từ ${
      nextPointers.head ? 'head' : 'tail'
    } không đi tới được mọi node`
  }

  const handleTogglePlay = () => {
    if (isAutoPlaying) {
      setIsPlaying(false)
      return
    }
    if (isAtEnd) setStepIndex(0)
    setIsPlaying(true)
  }

  return (
    <div className="flex flex-1 flex-col gap-4" style={{ '--sticky-top': `${headerHeight}px` }}>
      {/* Thanh điều khiển (Prev / Next / chọn bước) dính ở đầu màn hình khi cuộn trang. Lớp nền phía trên
          che phần trang cuộn qua phía sau. */}
      <div ref={headerRef} className="sticky top-0 z-20 -mx-1 -mt-2 bg-slate-950 px-1 pt-2 pb-2">
        <header className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 p-3">
          <h1 className="mr-auto text-lg font-bold">
            {title} <span className="text-sm font-normal text-slate-400">· Sandbox</span>
          </h1>

          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              setIsPlaying(false)
              setStepIndex((index) => Math.max(index - 1, 0))
            }}
            disabled={shownIndex === 0}
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </button>
          <button type="button" className={buttonClass} onClick={handleTogglePlay} disabled={steps.length < 2}>
            {isAutoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {isAutoPlaying ? 'Pause' : 'Auto Play'}
          </button>
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              setIsPlaying(false)
              setStepIndex((index) => Math.min(index + 1, lastStepIndex))
            }}
            disabled={isAtEnd}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>

          <input
            type="range"
            aria-label="Chọn bước"
            min={0}
            max={lastStepIndex}
            value={shownIndex}
            disabled={steps.length < 2}
            onChange={(e) => {
              setIsPlaying(false)
              setStepIndex(Number(e.target.value))
            }}
            className="w-40 accent-emerald-400"
          />

          <label className="flex items-center gap-2 text-sm text-slate-300">
            Delay
            <input
              type="range"
              min={MIN_DELAY}
              max={MAX_DELAY}
              step={50}
              value={delay}
              onChange={(e) => setDelay(Number(e.target.value))}
              className="w-24 accent-emerald-400"
            />
            <span className="w-14 font-mono text-slate-100">{delay}ms</span>
          </label>

          <span className="font-mono text-sm text-slate-400">
            Bước {steps.length ? shownIndex + 1 : 0}/{steps.length}
          </span>
        </header>
      </div>

      <main className="grid flex-1 grid-cols-1 content-start items-start gap-4 lg:grid-cols-2">
        {/* Khung visualize luôn nằm trong tầm nhìn khi cuộn trang để viết code, ngay dưới thanh điều khiển:
            màn hình rộng thì dính bên trái cạnh editor; màn hình hẹp (xếp dọc) thì dính ở đầu trang, editor
            cuộn bên dưới. Nội dung dài hơn khung thì cuộn bên trong khung. Màn hình hẹp: chiều cao cố định
            (không co giãn theo hình vẽ) để editor bên dưới không bị đẩy lên xuống mỗi lần chạy lại. */}
        <div className="sticky top-(--sticky-top) z-10 -mx-1 flex h-[38vh] min-w-0 flex-col gap-4 overflow-y-auto bg-slate-950 px-1 pb-2 lg:mx-0 lg:h-auto lg:max-h-[calc(100vh-var(--sticky-top)-1rem)] lg:px-0 lg:pb-0">
          {view === 'recursion' && (
            <section className="flex flex-col gap-3 rounded-xl border border-slate-700 bg-slate-900 p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <GitBranch className="h-4 w-4 text-emerald-400" />
                <span className="font-semibold">Cây đệ quy</span>
                {step && (
                  <span className="font-mono text-xs text-slate-400">
                    vừa chạy xong <span className="text-emerald-300">dòng {step.line}</span>
                    {topFrame && (
                      <>
                        {' '}
                        trong <span className="text-emerald-300">{topFrame.fn}()</span>
                      </>
                    )}
                  </span>
                )}
              </div>
              {notice && <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-300">{notice}</p>}
              <RecursionTree steps={steps} stepIndex={shownIndex} language={language} />
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#eab308]" />
                  lời gọi đang chạy
                </span>
                <span>
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-[#34d399]" />
                  đang chờ lời gọi con trả về
                </span>
                <span>
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#16a34a]" />
                  đã trả về ({'↩\uFE0E'} giá trị trả về)
                </span>
              </p>
            </section>
          )}

          {(view !== 'recursion' || step?.heap.length > 0) && (
          <section className="flex flex-col gap-3 rounded-xl border border-slate-700 bg-slate-900 p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Cpu className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold">Bộ nhớ</span>
              {step && view !== 'recursion' && (
                <span className="font-mono text-xs text-slate-400">
                  vừa chạy xong <span className="text-emerald-300">dòng {step.line}</span>
                  {topFrame && (
                    <>
                      {' '}
                      trong <span className="text-emerald-300">{topFrame.fn}()</span>
                    </>
                  )}
                </span>
              )}
            </div>
            {notice && view !== 'recursion' && (
              <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-300">{notice}</p>
            )}
            {step?.retained && (
              <p className="rounded-md bg-sky-500/10 px-3 py-2 text-xs text-sky-300">
                Hàm <span className="font-mono">{step.retained}()</span> đã kết thúc nên không còn biến nào trỏ tới
                các object này — đang giữ lại trạng thái cuối cùng của chúng để bạn xem.
              </p>
            )}
            <HeapView step={step} previousStep={previousStep} language={language} />
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#6ee7b7]" />
                object vừa tạo
              </span>
              <span>
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#eab308]" />
                biến của hàm đang chạy trỏ tới
              </span>
              <span>
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#ef4444]" />
                liên kết / field vừa đổi
              </span>
            </p>
          </section>
          )}

          <CallStackPanel
            step={step}
            previousStep={previousStep}
            language={language}
            hasRun={status === 'done'}
          />
        </div>

        <IDEPanel
          code={code.split('\n')}
          files={[{ name: SANDBOX_FILE_NAMES[language], content: code, editable: true }]}
          activeFile={SANDBOX_FILE_NAMES[language]}
          onSelectFile={() => {}}
          workFile={SANDBOX_FILE_NAMES[language]}
          currentLine={isStale && !autoMode ? null : (step?.line ?? null)}
          language={language}
          setLanguage={handleChangeLanguage}
          editable
          onCodeChange={handleCodeChange}
          onCursorLineChange={handleCursorLineChange}
          onRunAtCursor={handleRunAtCursor}
          // Màn hình hẹp: dính ngay dưới khung trực quan (cao 38vh); hai cột: dính dưới thanh điều khiển.
          stickyClassName="top-[calc(var(--sticky-top)+38vh)] lg:top-(--sticky-top)"
          errorLine={error?.line ?? null}
          height="34rem"
          placeholder="Viết chương trình của bạn ở đây..."
          tools={
            <select
              aria-label="Code mẫu"
              value=""
              onChange={(e) => handleLoadTemplate(e.target.value)}
              className="h-7 w-full min-w-0 cursor-pointer truncate rounded-md border border-slate-600 bg-slate-900 px-2 text-xs text-slate-200 outline-none focus:border-emerald-400"
            >
              <option value="" disabled>
                Code mẫu…
              </option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {templateLabel(template, pointers)}
                </option>
              ))}
            </select>
          }
          actions={
            <>
              {hasVariants &&
                ['head', 'tail'].map((name) => (
                  <ToggleChip
                    key={name}
                    checked={pointers[name]}
                    disabled={!allows({ ...pointers, [name]: !pointers[name] })}
                    title={pointerTitle(name)}
                    onChange={(value) => handleTogglePointer(name, value)}
                  >
                    {name}
                  </ToggleChip>
                ))}
              <ToggleChip
                checked={autoMode}
                icon={Sparkles}
                title="Tự chạy lại mỗi khi bạn xuống dòng (Enter) và hiện bước của dòng vừa viết"
                onChange={(value) => {
                  setAutoMode(value)
                  if (value) run('auto')
                }}
              >
                Auto
              </ToggleChip>
              <button
                type="button"
                onClick={() => handleRunAtCursor()}
                disabled={!code.trim()}
                title="Chạy ngay và hiện bước của dòng con trỏ / vùng đang chọn (Ctrl+Enter)"
                className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-600 px-2 text-xs text-slate-300 transition-colors hover:border-emerald-400/60 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <TextCursorInput className="h-3.5 w-3.5" />
                Tới con trỏ
              </button>
              <button
                type="button"
                onClick={() => run('manual')}
                disabled={isRunning || !code.trim()}
                className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-emerald-500 px-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                Run
              </button>
            </>
          }
        >
          <div
            className="h-28 lg:h-40 overflow-auto border-t border-slate-700 bg-slate-950 px-4 py-3 font-mono text-xs leading-5"
            aria-live="polite"
          >
            {status === 'idle' && (
              <p className="text-slate-500">
                Tự viết class, các hàm và gọi chúng trong main rồi bấm Run.{' '}
                {autoMode && 'Đang bật Auto: mỗi lần nhấn Enter chương trình sẽ tự chạy lại.'}{' '}
                Nhấn <kbd className="rounded bg-slate-800 px-1 text-slate-300">Shift+Space</kbd> để gợi ý tên
                biến / hàm, <kbd className="rounded bg-slate-800 px-1 text-slate-300">Ctrl+Enter</kbd> để chạy ngay
                tới dòng con trỏ / vùng đang chọn.
              </p>
            )}
            {isRunning && <p className="text-slate-400">Đang chạy…</p>}
            {status === 'done' && !error && !isStale && (
              <p className="text-green-400">Chạy xong: {steps.length} bước.</p>
            )}
            {status === 'done' && isStale && !isRunning && (
              <p className="text-slate-500">
                Code đã thay đổi {autoMode ? '— nhấn Enter hoặc Run để chạy lại.' : '— bấm Run để chạy lại.'}
              </p>
            )}
            {error && (
              <div className="text-red-400">
                <p className="font-semibold">
                  {ERROR_TITLES[error.type] ?? ERROR_TITLES.runtime}
                  {error.line !== null && ` (dòng ${error.line})`}
                </p>
                <pre className="font-mono whitespace-pre-wrap">{error.message}</pre>
                {steps.length > 0 && error.type === 'compile' && (
                  <p className="text-slate-500">Hình bên trái là của lần chạy thành công trước đó.</p>
                )}
              </div>
            )}
            {output && (
              <div className="mt-2 border-t border-slate-800 pt-2">
                <p className="flex items-center gap-1 text-slate-500">
                  <Terminal className="h-3 w-3" /> Output (tới bước này)
                </p>
                <pre className="font-mono whitespace-pre-wrap text-slate-300">
                  {output.slice(0, step?.out ?? output.length)}
                </pre>
              </div>
            )}
          </div>
        </IDEPanel>
      </main>
    </div>
  )
}

export default SandboxVisualizer
