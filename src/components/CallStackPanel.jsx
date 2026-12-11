import { Layers } from 'lucide-react'

const isRef = (value) => value !== null && typeof value === 'object' && 'ref' in value

// Giá trị một biến theo cú pháp ngôn ngữ; biến trỏ tới object hiện tóm tắt object đó, vd. → Node(val=3).
function formatValue(value, language, byId) {
  if (value === null) return language === 'python' ? 'None' : 'null'
  if (typeof value === 'boolean') return language === 'python' ? (value ? 'True' : 'False') : String(value)
  if (isRef(value)) {
    const object = byId.get(value.ref)
    if (!object) return '→ object'
    if (object.items) return `→ ${object.cls}[${object.length ?? object.items.length}]`
    const first = Object.entries(object.fields ?? {}).find(([, v]) => !isRef(v) && v !== null)
    return `→ ${object.cls}${first ? `(${first[0]}=${first[1]})` : ''}`
  }
  return String(value)
}

// Call stack của step hiện tại: hàm đang chạy ở trên cùng, mỗi hàm kèm biến cục bộ. Biến vừa đổi giá trị
// (so với cùng hàm ở step trước) được tô vàng.
function CallStackPanel({ step, previousStep, language, hasRun }) {
  const byId = new Map((step?.heap ?? []).map((object) => [object.id, object]))
  // Python: frame "global" không có biến nào thì ẩn đi.
  const frames = (step?.stack ?? [])
    .map((frame, depth) => ({ ...frame, depth }))
    .filter((frame) => frame.fn !== 'global' || Object.keys(frame.vars).length > 0)
    .reverse()
  const previousFrames = previousStep?.stack ?? []

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
      <div className="flex items-center gap-2 border-b border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold">
        <Layers className="h-4 w-4 text-emerald-400" />
        Call stack &amp; biến
      </div>
      {frames.length === 0 ? (
        <p className="px-4 py-3 text-sm text-slate-500">
          {hasRun ? 'Không có hàm nào đang chạy ở bước này.' : 'Bấm Run để xem các hàm đang chạy và giá trị biến.'}
        </p>
      ) : (
        <div className="divide-y divide-slate-800">
          {frames.map((frame, index) => {
            const before = previousFrames[frame.depth]
            const sameFrame = before && before.fn === frame.fn
            const entries = Object.entries(frame.vars)
            return (
              <div key={frame.depth} className={index === 0 ? 'bg-emerald-500/5' : 'opacity-70'}>
                <p className="px-4 pt-2 font-mono text-xs text-slate-400">
                  <span className={index === 0 ? 'font-semibold text-emerald-300' : 'text-slate-300'}>
                    {frame.fn}()
                  </span>
                  {/* Hàm đang chạy: dòng vừa chạy xong; hàm ngoài: dòng đang gọi hàm bên trong. */}
                  <span className="ml-2">dòng {index === 0 ? step.line : frame.line}</span>
                  {index === 0 && <span className="ml-2 text-emerald-400">← đang chạy</span>}
                </p>
                <table className="w-full font-mono text-sm">
                  <tbody>
                    {entries.length === 0 && 'ret' in frame === false && (
                      <tr>
                        <td className="px-4 py-1 text-xs text-slate-500">(chưa có biến)</td>
                      </tr>
                    )}
                    {entries.map(([name, value]) => {
                      const changed =
                        !sameFrame ||
                        !Object.hasOwn(before.vars, name) ||
                        JSON.stringify(before.vars[name]) !== JSON.stringify(value)
                      return (
                        <tr key={name} className={changed ? 'bg-yellow-500/15' : undefined}>
                          <td className="w-1/3 px-4 py-1 align-top text-slate-400">{name}</td>
                          <td className={`px-4 py-1 break-all ${changed ? 'text-yellow-200' : 'text-slate-100'}`}>
                            {formatValue(value, language, byId)}
                          </td>
                        </tr>
                      )
                    })}
                    {'ret' in frame && (
                      <tr className="bg-sky-500/10">
                        <td className="w-1/3 px-4 py-1 text-sky-300">return</td>
                        <td className="px-4 py-1 break-all text-sky-200">
                          {formatValue(frame.ret, language, byId)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default CallStackPanel
