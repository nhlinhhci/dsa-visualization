// Gợi ý biến / hàm / class / field cho IDE (mở bằng Shift+Space hoặc Ctrl+Space), giống các IDE offline
// (Thonny, NetBeans, Dev-C++): lấy các tên xuất hiện trong chính file đang viết + từ khóa của ngôn ngữ.
// Python: ngoài dấu chấm dùng gợi ý có sẵn của @codemirror/lang-python (biến trong phạm vi, builtin);
// sau dấu chấm (vd. `self.`, `ll.`) chỉ gợi ý field / method lấy từ file (head, val, next, insert_at_head...).
import { autocompletion, startCompletion } from '@codemirror/autocomplete'
import { globalCompletion, localCompletionSource } from '@codemirror/lang-python'
import { Prec } from '@codemirror/state'
import { keymap } from '@codemirror/view'

const KEYWORDS = {
  cpp: [
    'auto', 'bool', 'break', 'case', 'char', 'class', 'const', 'continue', 'cout', 'cin', 'delete', 'do',
    'double', 'else', 'endl', 'false', 'float', 'for', 'if', 'include', 'int', 'long', 'namespace', 'new',
    'nullptr', 'private', 'public', 'return', 'sizeof', 'std', 'string', 'struct', 'switch', 'this', 'true',
    'using', 'vector', 'void', 'while',
  ],
  java: [
    'boolean', 'break', 'case', 'char', 'class', 'continue', 'do', 'double', 'else', 'extends', 'false',
    'final', 'float', 'for', 'if', 'import', 'int', 'long', 'new', 'null', 'private', 'protected', 'public',
    'return', 'static', 'String', 'switch', 'System', 'this', 'true', 'void', 'while',
  ],
  python: [],
}

// Phương thức có sẵn hay dùng sau dấu chấm (ngoài các tên trong file).
const BUILTIN_MEMBERS = {
  java: ['out', 'println', 'print', 'length', 'equals'],
  cpp: ['size', 'push_back', 'pop_back', 'empty'],
  python: ['append', 'pop'],
}

const IDENTIFIER = /[A-Za-z_]\w*/g

// Bỏ comment và chuỗi để không gợi ý các chữ trong đó (vd. comment tiếng Việt).
export function stripCommentsAndStrings(text, language) {
  const comment = language === 'python' ? /#.*$/gm : /\/\/.*$|\/\*[\s\S]*?\*\//gm
  return text.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""').replace(comment, '')
}

// Phân loại các tên trong file: class, hàm (tên đứng trước dấu `(` trong phần khai báo), field (sau `.` / `->`).
export function scanDocument(text, language) {
  const classes = new Set()
  const functions = new Set()
  const members = new Set()
  for (const [, name] of text.matchAll(/\b(?:class|struct)\s+([A-Za-z_]\w*)/g)) classes.add(name)
  const definition =
    language === 'python'
      ? /\bdef\s+([A-Za-z_]\w*)\s*\(/g
      : /[\w>*&\]]\s+(?:[A-Za-z_]\w*::)?([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?\{/g
  for (const [, name] of text.matchAll(definition)) functions.add(name)
  for (const [, name] of text.matchAll(/(?:\.|->)[ \t]*([A-Za-z_]\w*)/g)) members.add(name)
  // C++ / Java: field / method khai báo ngay trong thân class / struct (không lấy biến cục bộ trong hàm,
  // kể cả trong main). Ví dụ `int val;`, `Node* next;`, `Node head = null;`, `void insertAtHead(int val) {`.
  if (language !== 'python') {
    const blocks = [] // loại của từng `{` đang mở: 'class' hoặc 'block'
    let header = '' // phần code từ dấu `;`, `{`, `}` gần nhất tới vị trí hiện tại
    for (const line of text.split('\n')) {
      if (blocks.at(-1) === 'class') {
        const field = line.match(/^\s*(?:(?:public|private|protected|static|final)\s+)*[A-Za-z_][\w<>:]*\s*[*&]?\s+([A-Za-z_]\w*)\s*(?:=[^;]*)?;/)
        if (field) members.add(field[1])
        const method = line.match(/([A-Za-z_]\w*)\s*\([^;]*$/)
        if (method) members.add(method[1])
      }
      for (const char of line + '\n') {
        if (char === '{') {
          blocks.push(/\b(?:class|struct)\s+[A-Za-z_]\w*[^(]*$/.test(header) ? 'class' : 'block')
          header = ''
        } else if (char === '}') {
          blocks.pop()
          header = ''
        } else if (char === ';') {
          header = ''
        } else {
          header += char
        }
      }
    }
    members.delete('main')
    for (const name of classes) members.delete(name)
  }
  // Python: method là `def` thụt lề (nằm trong class), không lấy hàm ngoài class như main().
  if (language === 'python') {
    for (const [, name] of text.matchAll(/^[ \t]+def\s+([A-Za-z_]\w*)\s*\(/gm)) members.add(name)
  }
  return { classes, functions, members }
}

// Con trỏ đang ở sau dấu `.` hoặc `->` (đang gõ tên field / method)?
function memberContext(context) {
  const word = context.matchBefore(/[A-Za-z_]\w*/)
  const from = word ? word.from : context.pos
  const before = context.state.sliceDoc(Math.max(0, from - 2), from)
  return { word, from, isMember: /\.$|->$/.test(before) }
}

function completionSource(language) {
  return (context) => {
    // Chỉ hiện khi sinh viên tự mở (Shift+Space / Ctrl+Space), không bật lên khi đang gõ.
    if (!context.explicit) return null
    const { word, from, isMember } = memberContext(context)
    if (language === 'python' && !isMember) return null

    const text = stripCommentsAndStrings(context.state.doc.toString(), language)
    const { classes, functions, members } = scanDocument(text, language)
    const typed = word?.text ?? ''
    const options = new Map()
    const add = (label, type, boost = 0) => {
      if (label === typed || options.has(label)) return
      options.set(label, { label, type, boost })
    }

    if (isMember) {
      for (const name of members) add(name, functions.has(name) ? 'method' : 'property', 1)
      for (const name of BUILTIN_MEMBERS[language]) add(name, 'method')
    } else {
      for (const name of classes) add(name, 'class', 2)
      for (const name of functions) add(name, 'function', 2)
      for (const [name] of text.matchAll(IDENTIFIER)) {
        if (KEYWORDS[language].includes(name)) continue
        add(name, members.has(name) ? 'property' : 'variable', 1)
      }
      for (const name of KEYWORDS[language]) add(name, 'keyword')
    }
    return { from, options: [...options.values()], validFor: /^\w*$/ }
  }
}

// Gợi ý có sẵn của Python (biến trong phạm vi, builtin), trừ khi đang gõ sau dấu chấm.
const outsideMember = (source) => (context) => (memberContext(context).isMember ? null : source(context))

// Extension cho CodeMirror: các nguồn gợi ý theo ngôn ngữ + phím Shift+Space để mở danh sách gợi ý.
// (IDEPanel tắt autocompletion của basicSetup để dùng cấu hình này.)
export function codeCompletion(language) {
  const sources = [completionSource(language)]
  if (language === 'python') sources.push(outsideMember(localCompletionSource), outsideMember(globalCompletion))
  return [
    autocompletion({ override: sources }),
    Prec.highest(keymap.of([{ key: 'Shift-Space', run: startCompletion }])),
  ]
}
