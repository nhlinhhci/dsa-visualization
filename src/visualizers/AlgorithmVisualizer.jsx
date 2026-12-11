import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  HardDrive,
  Loader2,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  TextCursorInput,
} from 'lucide-react'
import { runCode } from '../api/runCode.js'
import CustomArrayInput from '../components/CustomArrayInput.jsx'
import IDEPanel from '../components/IDEPanel.jsx'
import { AUTO_RUN_DELAY, lastStepAtLine, notRunYetNotice, stepForSelection } from '../components/liveRun.js'
import RunConsole from '../components/RunConsole.jsx'
import ToggleChip from '../components/ToggleChip.jsx'
import VariablesPanel from '../components/VariablesPanel.jsx'
import { codeTemplates } from '../data/codeTemplates.js'

const MIN_DELAY = 50
const MAX_DELAY = 1000

const IDLE_RUN = {
  status: 'idle',
  steps: [],
  error: null,
  output: '',
  finalArray: null,
  result: null,
}

function idleStep(array) {
  return { array, comparing: [], swapping: false, sorted: [], lineHighlighted: null }
}

const buttonClass =
  'flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40'

// Khung chung cho mọi thuật toán: điều khiển phát lại, IDE, chạy code của sinh viên, bảng độ phức tạp.
// `mode` mô tả phần riêng của từng nhóm thuật toán (sắp xếp / tìm kiếm):
//   createInput(algorithm)            -> { array, target? }
//   renderArea(step, input)           -> phần trực quan hóa bên trái
//   InputControls?                    -> component { input, onChange } cho ô nhập thêm trên thanh điều khiển
//   getIdleStep?(input, language)     -> step hiển thị khi chưa chạy code (mặc định: mảng ban đầu)
//   inputLabels?                      -> { random, custom, maxLength, allowEmpty } cho hai nút tạo dữ liệu
// renderArea nhận thêm step liền trước (để tô những gì vừa thay đổi).
//   getVerdict(input, run)            -> { isCorrect, success, failure: [dòng...] }
//   getFinalStep(input, run, isCorrect, language) -> step kết thúc sau khi code sinh viên chạy xong
function AlgorithmVisualizer({
  algorithm,
  mode,
  language,
  setLanguage,
  userCode,
  onUserCodeChange,
}) {
  const [input, setInput] = useState(() => mode.createInput(algorithm))
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [delay, setDelay] = useState(300)
  const [showComplexity, setShowComplexity] = useState(false)
  const [optimized, setOptimized] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const [run, setRun] = useState(IDLE_RUN)
  // Tăng mỗi khi kết quả đang chờ không còn hợp lệ (đổi code, đổi mảng...) để bỏ qua response cũ.
  const runIdRef = useRef(0)
  // Chế độ Auto: tự chạy lại mỗi khi xuống dòng và hiện bước của dòng vừa viết. Trong lúc chạy lại vẫn giữ
  // hình của lần chạy trước (không xóa rồi vẽ lại) để màn hình không giật.
  const [autoMode, setAutoMode] = useState(true)
  const [isPending, setIsPending] = useState(false)
  const [isStale, setIsStale] = useState(false)
  // Thông báo khi dòng đang viết chưa được chạy tới.
  const [notice, setNotice] = useState(null)
  const cursorRef = useRef({ line: 0, doc: null, selection: { from: 0, to: 0 } })
  const autoTimerRef = useRef(null)
  useEffect(() => () => clearTimeout(autoTimerRef.current), [])
  // Chiều cao thanh điều khiển (dính ở đầu màn hình); khung trực quan dính ngay bên dưới nó.
  const headerRef = useRef(null)
  const [headerHeight, setHeaderHeight] = useState(0)
  useEffect(() => {
    const element = headerRef.current
    if (!element) return undefined
    const observer = new ResizeObserver(() => setHeaderHeight(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const hasOptimized = Boolean(algorithm.optimizedComplexity)
  const { InputControls } = mode
  const signature = algorithm.signatures[language]

  const answerSteps = useMemo(
    () =>
      algorithm.generateSteps(input.array, {
        optimized,
        language,
        target: input.target,
        position: input.position,
      }),
    [algorithm, input, optimized, language],
  )
  const verdict = useMemo(
    () => (run.status === 'done' && !run.error ? mode.getVerdict(input, run) : null),
    [mode, input, run],
  )
  const userSteps = useMemo(() => {
    if (run.status !== 'done' || (run.steps.length === 0 && !run.finalArray)) {
      return [mode.getIdleStep?.(input, language) ?? idleStep(input.array)]
    }
    if (!verdict) return run.steps
    return [...run.steps, mode.getFinalStep(input, run, verdict.isCorrect, language)]
  }, [mode, input, run, verdict, language])

  const steps = showResult ? answerSteps : userSteps
  const templateKey = optimized ? `${algorithm.id}Optimized` : algorithm.id
  const complexity = optimized ? algorithm.optimizedComplexity : algorithm.complexity
  const code = useMemo(
    () => (showResult ? codeTemplates[templateKey][language] : userCode[language].split('\n')),
    [showResult, templateKey, language, userCode],
  )

  const lastStepIndex = steps.length - 1
  const shownStepIndex = Math.min(currentStepIndex, lastStepIndex)
  const step = steps[shownStepIndex]
  // Bước gần nhất (tính cả bước hiện tại) có thông tin biến: bước kết thúc không có biến nên giữ
  // giá trị cuối cùng; kèm bước có biến ngay trước nó để tô các biến vừa đổi.
  const varStepIndex = steps.findLastIndex((item, index) => index <= shownStepIndex && item.vars)
  const previousVarStepIndex = steps.findLastIndex(
    (item, index) => index < varStepIndex && item.vars,
  )
  const currentLine = step.lineHighlighted
  const isAtEnd = currentStepIndex >= lastStepIndex
  // Tới bước cuối thì coi như đã dừng, không cần setState thêm trong effect.
  const isAutoPlaying = isPlaying && !isAtEnd
  const isRunning = run.status === 'running' || isPending

  useEffect(() => {
    if (!isAutoPlaying) return
    const intervalId = setInterval(() => {
      setCurrentStepIndex((index) => Math.min(index + 1, lastStepIndex))
    }, delay)
    // Chạy lại mỗi khi pause, đổi tốc độ hoặc đổi mảng nên không bao giờ có 2 interval cùng lúc.
    return () => clearInterval(intervalId)
  }, [isAutoPlaying, delay, lastStepIndex])

  // Dừng phát, về bước đầu và bỏ kết quả chạy cũ: dùng khi dữ liệu hoặc code thay đổi.
  const resetPlayback = () => {
    runIdRef.current++
    clearTimeout(autoTimerRef.current)
    setIsPlaying(false)
    setIsPending(false)
    setIsStale(false)
    setNotice(null)
    setCurrentStepIndex(0)
    setRun(IDLE_RUN)
  }

  const handleChangeInput = (nextInput) => {
    resetPlayback()
    setInput(nextInput)
    // Auto: đổi mảng / giá trị cần tìm thì chạy lại luôn với dữ liệu mới.
    if (autoMode && !showResult && userCode[language].trim()) handleRun('auto', userCode[language], nextInput)
  }

  // Bản tối ưu có số bước khác nên phải quay về bước đầu.
  const handleToggleOptimized = () => {
    resetPlayback()
    setOptimized((value) => !value)
  }

  const handleToggleShowResult = () => {
    resetPlayback()
    setShowResult((value) => !value)
  }

  const handleChangeLanguage = (nextLanguage) => {
    // Step của đáp án giống nhau ở mọi ngôn ngữ nên giữ nguyên vị trí; code tự viết thì không.
    if (!showResult) resetPlayback()
    setLanguage(nextLanguage)
  }

  const handleCodeChange = (value) => {
    if (showResult) return
    const lineCountChanged = value.split('\n').length !== userCode[language].split('\n').length
    onUserCodeChange(language, value)
    if (!autoMode) {
      if (run.status !== 'idle') resetPlayback()
      return
    }
    // Auto: giữ hình cũ, chạy lại mỗi khi số dòng thay đổi (nhấn Enter, xóa dòng, dán nhiều dòng).
    if (run.status !== 'idle') setIsStale(true)
    if (lineCountChanged) {
      clearTimeout(autoTimerRef.current)
      autoTimerRef.current = setTimeout(() => handleRun('auto', value), AUTO_RUN_DELAY)
    }
  }

  // Auto / Ctrl+Enter: hiện bước ứng với dòng con trỏ (lần cuối dòng đó chạy) hoặc vùng đang chọn.
  const focusCursorLine = (result) => {
    const { doc, selection } = cursorRef.current
    const { index, label } = stepForSelection(result.steps, selection, doc, 'lineHighlighted')
    if (index >= 0) {
      setCurrentStepIndex(index)
      setNotice(null)
      return
    }
    // Không lỗi thì sau các step của sinh viên còn một bước kết quả (đúng / sai).
    setCurrentStepIndex(result.error ? Math.max(result.steps.length - 1, 0) : result.steps.length)
    setNotice(result.steps.length ? notRunYetNotice(label, 'có nằm trong nhánh / vòng lặp chưa chạy?') : null)
  }

  const handleRun = async (source = 'manual', codeToRun = userCode[language], runInput = input) => {
    clearTimeout(autoTimerRef.current)
    const runId = ++runIdRef.current
    setIsPlaying(false)
    setIsPending(true)
    const isLive = source === 'auto' || source === 'cursor'
    if (!isLive) {
      setNotice(null)
      setCurrentStepIndex(0)
      setRun({ ...IDLE_RUN, status: 'running' })
    }
    const result = await runCode({
      algorithm: algorithm.id,
      language,
      code: codeToRun,
      array: runInput.array,
      target: runInput.target,
      position: runInput.position,
    })
    if (runId !== runIdRef.current) return
    setIsPending(false)
    setIsStale(false)
    if (!isLive) {
      setRun({ ...result, status: 'done' })
      setIsPlaying(true)
      return
    }
    // Đang gõ dở (lỗi cú pháp, chưa chạy được dòng nào): giữ hình của lần chạy trước, chỉ báo lỗi.
    if (result.steps.length === 0 && result.error) {
      setRun((previous) =>
        previous.steps.length > 0
          ? { ...previous, error: result.error, keptPrevious: true }
          : { ...result, status: 'done' },
      )
      return
    }
    setRun({ ...result, status: 'done' })
    focusCursorLine(result)
  }

  const handleCursorLineChange = (line, { docChanged, doc, selection }) => {
    cursorRef.current = { line, doc, selection }
    if (selection.from !== selection.to) return
    // Auto: bấm chuột vào một dòng đã chạy thì hiện lại thời điểm dòng đó chạy xong (lần cuối).
    if (docChanged || !autoMode || showResult || isPlaying || isStale || run.status !== 'done') return
    const index = lastStepAtLine(run.steps, line, 'lineHighlighted')
    if (index >= 0) {
      setCurrentStepIndex(index)
      setNotice(null)
    }
  }

  // Ctrl+Enter / nút "Tới con trỏ": hiện ngay bước của dòng con trỏ / vùng đang chọn. Code chưa đổi từ lần chạy
  // trước thì chỉ nhảy tới bước đó; đã đổi thì chạy lại trước.
  const handleRunAtCursor = (selection, doc) => {
    if (showResult) return
    if (selection) cursorRef.current = { ...cursorRef.current, selection, doc }
    setIsPlaying(false)
    if (run.status === 'done' && !isStale && run.steps.length) focusCursorLine(run)
    else if (userCode[language].trim()) handleRun('cursor')
  }

  const handleTogglePlay = () => {
    if (isAutoPlaying) {
      setIsPlaying(false)
      return
    }
    if (isAtEnd) setCurrentStepIndex(0)
    setIsPlaying(true)
  }

  const handleNextStep = () => {
    setIsPlaying(false)
    setCurrentStepIndex((index) => Math.min(index + 1, lastStepIndex))
  }

  const handlePrevStep = () => {
    setIsPlaying(false)
    setCurrentStepIndex((index) => Math.max(index - 1, 0))
  }

  return (
    <div className="flex flex-1 flex-col gap-4" style={{ '--sticky-top': `${headerHeight}px` }}>
      {/* Thanh điều khiển dính ở đầu màn hình khi cuộn trang để viết code. */}
      <div ref={headerRef} className="sticky top-0 z-20 -mx-1 -mt-2 bg-slate-950 px-1 pt-2 pb-2">
      <header className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 p-3">
        <h1 className="mr-auto text-lg font-bold">{algorithm.title}</h1>

        <button
          type="button"
          className={buttonClass}
          onClick={() => handleChangeInput(mode.createInput(algorithm))}
        >
          <Shuffle className="h-4 w-4" />
          {mode.inputLabels?.random ?? 'Tạo mảng ngẫu nhiên'}
        </button>
        <CustomArrayInput
          label={mode.inputLabels?.custom}
          maxLength={mode.inputLabels?.maxLength}
          allowEmpty={mode.inputLabels?.allowEmpty}
          requiresSorted={Boolean(algorithm.requiresSortedInput)}
          onSubmit={(array) => handleChangeInput({ ...input, array })}
          buttonClass={buttonClass}
        />
        {InputControls && <InputControls input={input} onChange={handleChangeInput} />}
        <button
          type="button"
          className={buttonClass}
          onClick={handlePrevStep}
          disabled={currentStepIndex === 0}
        >
          <ChevronLeft className="h-4 w-4" />
          Prev Step
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={handleTogglePlay}
          disabled={lastStepIndex === 0}
        >
          {isAutoPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {isAutoPlaying ? 'Pause' : 'Auto Play'}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={handleNextStep}
          disabled={isAtEnd}
        >
          Next Step
          <ChevronRight className="h-4 w-4" />
        </button>

        {showResult && hasOptimized && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={optimized}
              onChange={handleToggleOptimized}
              className="h-4 w-4 accent-emerald-400"
            />
            {algorithm.optimizedLabel}
          </label>
        )}

        <label className="flex items-center gap-2 text-sm text-slate-300">
          Delay
          <input
            type="range"
            min={MIN_DELAY}
            max={MAX_DELAY}
            step={50}
            value={delay}
            onChange={(e) => setDelay(Number(e.target.value))}
            className="accent-emerald-400"
          />
          <span className="w-16 font-mono text-slate-100">{delay}ms</span>
        </label>

        <span className="font-mono text-sm text-slate-400">
          Bước {Math.min(currentStepIndex, lastStepIndex) + 1}/{steps.length}
        </span>
      </header>
      </div>

      <main className="grid flex-1 grid-cols-1 content-start items-start gap-4 md:grid-cols-2">
        {/* Khung trực quan luôn nằm trong tầm nhìn khi cuộn trang để viết code: màn hình rộng thì dính bên
            trái cạnh editor; màn hình hẹp (xếp dọc) thì dính ở đầu trang với chiều cao cố định, editor cuộn
            bên dưới. */}
        <div className="sticky top-(--sticky-top) z-10 -mx-1 flex h-[38vh] min-w-0 flex-col gap-4 overflow-y-auto bg-slate-950 px-1 pb-2 md:mx-0 md:h-auto md:max-h-[calc(100vh-var(--sticky-top)-1rem)] md:px-0 md:pb-0">
          {mode.renderArea(step, input, steps[shownStepIndex - 1])}
          <VariablesPanel
            step={steps[varStepIndex]}
            previousStep={steps[previousVarStepIndex]}
            language={language}
            hasRun={showResult || run.status === 'done'}
          />
        </div>
        <IDEPanel
          code={code}
          currentLine={isStale && !autoMode ? null : currentLine}
          language={language}
          setLanguage={handleChangeLanguage}
          editable={!showResult}
          onCodeChange={handleCodeChange}
          onCursorLineChange={handleCursorLineChange}
          onRunAtCursor={handleRunAtCursor}
          // Màn hình hẹp: dính ngay dưới khung trực quan (cao 38vh); hai cột: dính dưới thanh điều khiển.
          stickyClassName="top-[calc(var(--sticky-top)+38vh)] md:top-(--sticky-top)"
          errorLine={showResult ? null : (run.error?.line ?? null)}
          placeholder={`Viết hàm ${signature} ở đây...`}
          actions={
            <>
              <ToggleChip
                checked={showResult}
                icon={Eye}
                title="Xem code đáp án và các bước của nó"
                onChange={handleToggleShowResult}
              >
                Show result
              </ToggleChip>
              {!showResult && (
                <ToggleChip
                  checked={autoMode}
                  icon={Sparkles}
                  title="Tự chạy lại mỗi khi bạn xuống dòng (Enter) và hiện bước của dòng vừa viết"
                  onChange={(value) => {
                    setAutoMode(value)
                    if (value && userCode[language].trim()) handleRun('auto')
                  }}
                >
                  Auto
                </ToggleChip>
              )}
              {!showResult && (
                <button
                  type="button"
                  onClick={() => handleRunAtCursor()}
                  disabled={!userCode[language].trim()}
                  title="Chạy ngay và hiện bước của dòng con trỏ / vùng đang chọn (Ctrl+Enter)"
                  className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-600 px-2 text-xs text-slate-300 transition-colors hover:border-emerald-400/60 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <TextCursorInput className="h-3.5 w-3.5" />
                  Tới con trỏ
                </button>
              )}
              {!showResult && (
                <button
                  type="button"
                  onClick={() => handleRun('manual')}
                  disabled={isRunning || !userCode[language].trim()}
                  className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-emerald-500 px-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  Run
                </button>
              )}
            </>
          }
        >
          {!showResult && (
            <RunConsole
              run={run}
              signature={signature}
              verdict={verdict}
              autoMode={autoMode}
              isPending={isPending}
              isStale={isStale}
              notice={notice}
            />
          )}
        </IDEPanel>
      </main>

      <footer className="flex flex-col items-center gap-4">
        <button
          type="button"
          className={buttonClass}
          onClick={() => setShowComplexity((show) => !show)}
          aria-expanded={showComplexity}
        >
          <Clock className="h-4 w-4" />
          Xem độ phức tạp thuật toán
        </button>

        {showComplexity && (
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="border-b border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold">
              Độ phức tạp của {algorithm.title}
              {optimized && ' (tối ưu)'}
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-800">
                <tr>
                  <th
                    rowSpan={3}
                    className="w-1/3 px-4 py-2 text-left align-top font-medium text-slate-300"
                  >
                    <span className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-emerald-400" />
                      Time
                    </span>
                  </th>
                  <td className="px-4 py-2 text-slate-400">Best</td>
                  <td className="px-4 py-2 font-mono text-green-400">
                    {complexity.time.best}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 text-slate-400">Average</td>
                  <td className="px-4 py-2 font-mono text-yellow-400">
                    {complexity.time.average}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 text-slate-400">Worst</td>
                  <td className="px-4 py-2 font-mono text-red-400">
                    {complexity.time.worst}
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-slate-300">
                    <span className="flex items-center gap-2">
                      <HardDrive className="h-4 w-4 text-emerald-400" />
                      Space
                    </span>
                  </th>
                  <td className="px-4 py-2 text-slate-400">Auxiliary</td>
                  <td className="px-4 py-2 font-mono text-green-400">
                    {complexity.space}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </footer>
    </div>
  )
}

export default AlgorithmVisualizer
