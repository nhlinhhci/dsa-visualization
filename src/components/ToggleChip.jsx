// Nút bật / tắt dạng "chip" gọn cho thanh công cụ của IDE (thay cho checkbox + nhãn).
// Bật: nền xanh nhạt, viền và chữ xanh; tắt: viền xám, chữ xám. `disabled` kèm `title` để giải thích lý do.
function ToggleChip({ checked, onChange, disabled = false, title, icon: Icon, children }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 font-mono text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-300 hover:bg-emerald-400/25'
          : 'border-slate-600 text-slate-400 hover:border-slate-500 hover:text-slate-200'
      }`}
    >
      {Icon ? (
        <Icon className="h-3.5 w-3.5" />
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${checked ? 'bg-emerald-300' : 'bg-slate-500'}`} />
      )}
      {children}
    </button>
  )
}

export default ToggleChip
