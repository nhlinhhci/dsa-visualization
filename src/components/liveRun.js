// Tiện ích chung cho chế độ Auto (chạy lại mỗi khi xuống dòng) của sandbox và Sort / Search.

// Chờ một chút sau khi nhấn Enter rồi mới chạy (gõ nhiều dòng liên tiếp chỉ chạy một lần).
export const AUTO_RUN_DELAY = 350

// Step cho dòng `line`: lần cuối cùng dòng đó được chạy; -1 nếu chưa chạy tới.
// `field` là tên thuộc tính chứa số dòng của step (sandbox: `line`, Sort / Search: `lineHighlighted`).
export const lastStepAtLine = (steps, line, field = 'line') =>
  steps.findLastIndex((step) => step[field] === line)

// Dòng sinh viên vừa viết xong: dòng không trống gần nhất tính từ con trỏ trở lên.
export function lastWrittenLine(doc, cursorLine) {
  if (!doc) return cursorLine
  for (let line = Math.min(cursorLine, doc.lines - 1); line >= 0; line--) {
    if (doc.line(line + 1).text.trim()) return line
  }
  return cursorLine
}

// `label` lấy từ stepForSelection ("Dòng 5" / "Các dòng 3–7").
export const notRunYetNotice = (label, hint) => `${label} chưa được chạy tới — ${hint} Đang hiện bước cuối.`

// Bước cần hiện cho con trỏ / vùng chọn (`selection` = { from, to } dòng 0-based):
//   - chỉ có con trỏ: lần cuối dòng vừa viết (dòng không trống gần nhất tính từ con trỏ trở lên) được chạy;
//   - có vùng chọn nhiều dòng: bước cuối cùng chạy một dòng trong vùng (trạng thái sau khi vùng code đó chạy xong).
// Trả về { index (-1 nếu chưa chạy tới), label } — label dùng trong thông báo ("Dòng 5" / "Các dòng 3–7").
export function stepForSelection(steps, selection, doc, field = 'line') {
  if (selection.to > selection.from) {
    return {
      index: steps.findLastIndex((step) => step[field] >= selection.from && step[field] <= selection.to),
      label: `Các dòng ${selection.from}–${selection.to}`,
    }
  }
  const target = lastWrittenLine(doc, selection.from)
  return { index: lastStepAtLine(steps, target, field), label: `Dòng ${target}` }
}
