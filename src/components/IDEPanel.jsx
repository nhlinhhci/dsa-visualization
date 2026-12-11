import { useEffect, useMemo, useRef, useState } from 'react'
import { cpp } from '@codemirror/lang-cpp'
import { java } from '@codemirror/lang-java'
import { python } from '@codemirror/lang-python'
import { indentUnit } from '@codemirror/language'
import { EditorState, Prec } from '@codemirror/state'
import { Decoration, EditorView, keymap, lineNumbers } from '@codemirror/view'
import CodeMirror from '@uiw/react-codemirror'
import { ChevronDown, Code2, Lock, PenLine } from 'lucide-react'
import { codeCompletion } from './codeCompletion.js'

const LANGUAGES = [
  { value: 'python', label: 'Python', extension: python },
  { value: 'cpp', label: 'C++', extension: cpp },
  { value: 'java', label: 'Java', extension: java },
]

// Ngôn ngữ tô màu theo đuôi file (file .h/.cpp đều dùng C++).
const languageOfFile = (name, fallback) => {
  if (name.endsWith('.py')) return 'python'
  if (name.endsWith('.java')) return 'java'
  if (/\.(cpp|h|hpp)$/.test(name)) return 'cpp'
  return fallback
}

const editorTheme = Prec.highest(
  EditorView.theme({
    '&': { backgroundColor: 'transparent', fontSize: '14px' },
    '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: '#475569' },
    '.cm-content': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
    '.cm-line': { lineHeight: '1.5rem' },
    '.cm-run-line': {
      backgroundColor: 'rgb(52 211 153 / 0.15)',
      boxShadow: 'inset 2px 0 0 #34d399',
    },
    '.cm-error-line': {
      backgroundColor: 'rgb(248 113 113 / 0.18)',
      boxShadow: 'inset 2px 0 0 #f87171',
    },
    // Dòng khai báo phương thức cần viết.
    '.cm-focus-line': { boxShadow: 'inset 2px 0 0 #facc15' },
    // Phần chỉ đọc trong file sinh viên viết (vd. class Node và main() trong main.py).
    '.cm-locked-line': { opacity: '0.55' },
  }),
)

// Thụt lề 4 dấu cách (giống code mẫu và code đáp án); mặc định của CodeMirror là 2 nên nhấn Enter
// trong một khối code 4 dấu cách sẽ ra dòng mới bị lệch cột.
const indentation = [indentUnit.of('    '), EditorState.tabSize.of(4)]

// Số dòng hiển thị bắt đầu từ 0 để khớp với `lineHighlighted` và thông báo lỗi.
const zeroBasedLineNumbers = lineNumbers({ formatNumber: (n) => String(n - 1) })

// Tô nền các dòng (chỉ số 0-based): dòng đang chạy, dòng lỗi, dòng phương thức cần viết, phần chỉ đọc.
function lineMarkers({ currentLine, errorLine, focusLine, protectedRange }) {
  return EditorView.decorations.of((view) => {
    const { doc } = view.state
    const marks = [
      [errorLine, 'cm-error-line'],
      [currentLine, 'cm-run-line'],
      [focusLine, 'cm-focus-line'],
    ].filter(([line]) => Number.isInteger(line) && line >= 0 && line < doc.lines)
    if (protectedRange) {
      const firstEditable = doc.lineAt(protectedRange.prefix).number - 1
      const lastEditable = doc.lineAt(Math.max(0, doc.length - protectedRange.suffix)).number - 1
      for (let line = 0; line < doc.lines; line++) {
        if (line < firstEditable || line > lastEditable) marks.push([line, 'cm-locked-line'])
      }
    }
    return Decoration.set(
      marks
        .sort(([a], [b]) => a - b)
        .map(([line, className]) => Decoration.line({ class: className }).range(doc.line(line + 1).from)),
    )
  })
}

// Chặn sửa `prefix` ký tự đầu và `suffix` ký tự cuối của file (gõ ngay ở chỗ giáp ranh vẫn được).
// Không dùng dạng danh sách khoảng của changeFilter vì nó không chặn chèn ở đúng đầu/cuối khoảng.
function protectRange({ prefix, suffix }) {
  return EditorState.changeFilter.of((transaction) => {
    const length = transaction.startState.doc.length
    let allowed = true
    transaction.changes.iterChangedRanges((fromA, toA) => {
      // Thay cả file: nội dung mới từ bên ngoài (vd. main() đổi theo dữ liệu nhập), không phải sinh viên gõ.
      if (fromA === 0 && toA === length) return
      if (fromA < prefix || toA > length - suffix) allowed = false
    })
    return allowed
  })
}

// Gọi `callbackRef.current(dòng 0-based, { docChanged, doc })` mỗi khi con trỏ di chuyển hoặc nội dung đổi.
function cursorLineListener(callbackRef) {
  return EditorView.updateListener.of((update) => {
    const callback = callbackRef.current
    if (!callback || !(update.selectionSet || update.docChanged)) return
    const { state } = update
    const line = state.doc.lineAt(state.selection.main.head).number - 1
    callback(line, { docChanged: update.docChanged, doc: state.doc, selection: selectedLines(state) })
  })
}

// Các dòng (0-based) của vùng đang chọn; không chọn gì thì from = to = dòng con trỏ. Vùng chọn kết thúc trong
// phần thụt lề đầu một dòng (chọn cả dòng bằng chuột hoặc Shift+↓) thì không tính dòng đó.
function selectedLines(state) {
  const { from, to, empty } = state.selection.main
  const first = state.doc.lineAt(from)
  const last = state.doc.lineAt(to)
  const indent = last.text.length - last.text.trimStart().length
  const lastLine = !empty && to <= last.from + indent && last.number > first.number ? last.number - 1 : last.number
  return { from: first.number - 1, to: lastLine - 1 }
}

// Ctrl+Enter (Cmd+Enter trên Mac): chạy ngay và hiện bước của dòng con trỏ / vùng đang chọn.
function runAtCursorKeymap(callbackRef) {
  return Prec.highest(
    keymap.of([
      {
        key: 'Mod-Enter',
        run: (view) => {
          if (!callbackRef.current) return false
          callbackRef.current(selectedLines(view.state), view.state.doc)
          return true
        },
      },
    ]),
  )
}

// IDE: một file (`code` là mảng dòng) hoặc một project nhiều file (`files`).
// Với project: `files` = [{ name, content, editable }], `activeFile` là tab đang mở, `workFile` là file
// sinh viên viết code — dòng đang chạy / dòng lỗi / `focusLine` chỉ hiện ở file này.
// `protectedRange` ({ prefix, suffix } số ký tự) đánh dấu phần chỉ đọc trong work file.
// `focusLine` (dòng phương thức cần viết) được cuộn tới mỗi khi `focusKey` hoặc tab đổi.
// Phần đầu: thanh tiêu đề (tab file + chọn ngôn ngữ), rồi một hàng công cụ: `tools` bên trái (co giãn, vd. ô
// chọn code mẫu) và `actions` bên phải (các nút bật / tắt, Run).
// `onRunAtCursor(selection, doc)`: gọi khi nhấn Ctrl+Enter trong editor.
// `stickyClassName`: lớp `top-…` cho phần đầu (tab file + thanh công cụ) dính lại khi cuộn trang; trống thì không dính.
function IDEPanel({
  code,
  files,
  activeFile,
  onSelectFile,
  workFile,
  protectedRange = null,
  focusLine = null,
  focusKey,
  currentLine,
  language,
  setLanguage,
  editable = false,
  onCodeChange,
  errorLine = null,
  placeholder,
  tools,
  actions,
  children,
  onCursorLineChange,
  onRunAtCursor,
  stickyClassName = 'top-0',
  height = '20rem',
}) {
  // View của CodeMirror, có sau khi editor được tạo (không có ngay lần render đầu).
  const [editorView, setEditorView] = useState(null)
  const file = files ? (files.find((item) => item.name === activeFile) ?? files[0]) : null
  const isWorkFile = !file || file.name === workFile
  const value = useMemo(() => (file ? file.content : code.join('\n')), [file, code])
  const canEdit = editable && (!file || Boolean(file.editable))
  const fileLanguage = file ? languageOfFile(file.name, language) : language
  // Báo dòng (0-based) con trỏ đang đứng khi sinh viên gõ / di chuyển con trỏ (dùng ref để extension
  // không phải tạo lại mỗi lần render).
  const cursorCallbackRef = useRef(onCursorLineChange)
  useEffect(() => {
    cursorCallbackRef.current = onCursorLineChange
  })
  const [cursorListener] = useState(() => cursorLineListener(cursorCallbackRef))
  const runAtCursorRef = useRef(onRunAtCursor)
  useEffect(() => {
    runAtCursorRef.current = onRunAtCursor
  })
  const [runAtCursor] = useState(() => runAtCursorKeymap(runAtCursorRef))

  const extensions = useMemo(
    () => [
      LANGUAGES.find((item) => item.value === fileLanguage).extension(),
      zeroBasedLineNumbers,
      indentation,
      // Gợi ý biến / hàm: Shift+Space (hoặc Ctrl+Space).
      codeCompletion(fileLanguage),
      editorTheme,
      lineMarkers(
        isWorkFile
          ? { currentLine, errorLine, focusLine, protectedRange }
          : { currentLine: null, errorLine: null, focusLine: null, protectedRange: null },
      ),
      ...(isWorkFile && protectedRange ? [protectRange(protectedRange)] : []),
      cursorListener,
      runAtCursor,
    ],
    [fileLanguage, isWorkFile, currentLine, errorLine, focusLine, protectedRange, cursorListener, runAtCursor],
  )

  // Dòng đang chạy / dòng lỗi luôn nằm trong khung nhìn (file dài hơn khung editor).
  // - Không cuộn khi sinh viên đang gõ trong editor (editor đang focus): dòng đổi là do chạy lại tự
  //   động, cuộn lúc đó làm editor nhảy khỏi chỗ đang viết.
  // - Chỉ cuộn bên trong khung editor, không cuộn cả trang (EditorView.scrollIntoView cuộn luôn trang,
  //   làm màn hình giật lên xuống).
  const followLine = isWorkFile ? (currentLine ?? errorLine) : null
  useEffect(() => {
    const view = editorView
    if (!view || view.hasFocus || !Number.isInteger(followLine) || followLine >= view.state.doc.lines) return
    const margin = 48
    const block = view.lineBlockAt(view.state.doc.line(followLine + 1).from)
    const scroller = view.scrollDOM
    const top = block.top + view.documentTop - scroller.getBoundingClientRect().top + scroller.scrollTop
    if (top - margin < scroller.scrollTop) {
      scroller.scrollTo({ top: Math.max(top - margin, 0) })
    } else if (top + block.height + margin > scroller.scrollTop + scroller.clientHeight) {
      scroller.scrollTo({ top: top + block.height + margin - scroller.clientHeight })
    }
  }, [editorView, followLine])

  // Cuộn tới phương thức cần viết khi đổi thao tác / ngôn ngữ / tab; không cuộn lại khi chỉ
  // focusLine đổi (sinh viên đang gõ phía trên phương thức).
  const fileName = file?.name
  const scrolledKeyRef = useRef(null)
  useEffect(() => {
    const view = editorView
    const key = `${focusKey}|${fileName}`
    if (scrolledKeyRef.current === key || !view) return
    // File tham khảo: mở từ đầu file.
    if (!isWorkFile) {
      scrolledKeyRef.current = key
      view.dispatch({ effects: EditorView.scrollIntoView(0, { y: 'start' }) })
      return
    }
    if (!Number.isInteger(focusLine) || focusLine >= view.state.doc.lines) return
    scrolledKeyRef.current = key
    view.dispatch({
      effects: EditorView.scrollIntoView(view.state.doc.line(focusLine + 1).from, {
        y: 'start',
        yMargin: 24,
      }),
    })
  }, [editorView, focusKey, fileName, isWorkFile, focusLine])

  return (
    // Không dùng overflow-hidden ở khung ngoài: nó làm phần đầu (sticky) không dính được khi cuộn trang.
    <div className="rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
      <div className={`sticky z-[5] rounded-t-xl ${stickyClassName}`}>
        <div className="flex items-stretch gap-3 rounded-t-xl border-b border-slate-700 bg-slate-800 pr-2 pl-3">
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-green-500/80" />
          </div>

          {files ? (
            <div role="tablist" aria-label="File trong project" className="flex min-w-0 items-end overflow-x-auto">
              {files.map((item) => {
                const isActive = item.name === file.name
                const Icon = item.editable ? PenLine : Lock
                return (
                  <button
                    key={item.name}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    title={item.editable ? 'File bạn viết code' : 'Chỉ đọc — để tham khảo'}
                    onClick={() => onSelectFile(item.name)}
                    className={`mt-1.5 flex shrink-0 items-center gap-1.5 rounded-t-md border-t-2 px-3 py-1.5 font-mono text-xs transition-colors ${
                      isActive
                        ? 'border-t-emerald-400 bg-slate-900 text-slate-100'
                        : 'border-t-transparent text-slate-400 hover:bg-slate-700/60 hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-3 w-3 ${item.editable ? 'text-emerald-400' : 'text-slate-500'}`} />
                    {item.name}
                  </button>
                )
              })}
            </div>
          ) : (
            <span className="flex items-center gap-1.5 py-2 text-xs text-slate-400">
              <Code2 className="h-3.5 w-3.5" />
              Code
            </span>
          )}

          <div className="relative ml-auto flex shrink-0 items-center py-1.5">
            <select
              aria-label="Chọn ngôn ngữ"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="h-7 cursor-pointer appearance-none rounded-md border border-slate-600 bg-slate-900 pr-7 pl-2.5 text-xs text-slate-200 outline-none focus:border-emerald-400"
            >
              {LANGUAGES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        {(tools || actions) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 bg-slate-900 px-3 py-2">
            {tools && <div className="min-w-32 flex-1">{tools}</div>}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">{actions}</div>
          </div>
        )}

      </div>

      <div className="overflow-hidden rounded-b-xl">
        <CodeMirror
          onCreateEditor={setEditorView}
          value={value}
          height={height}
          theme="dark"
          extensions={extensions}
          editable={canEdit}
          readOnly={!canEdit}
          placeholder={canEdit ? placeholder : undefined}
          onChange={onCodeChange}
          indentWithTab
          basicSetup={{
            // Gợi ý code cấu hình riêng trong codeCompletion.js.
            autocompletion: false,
            lineNumbers: false,
            foldGutter: false,
            highlightActiveLine: false,
            highlightActiveLineGutter: false,
          }}
        />

        {children}
      </div>
    </div>
  )
}

export default IDEPanel
