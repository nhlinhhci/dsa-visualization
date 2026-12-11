// Gửi cả chương trình (sandbox) lên server để chạy thật và nhận về các step.
// Luôn trả về { steps, output, error } — lỗi mạng cũng được quy về `error`.
// Mỗi step: { line, stack: [{ fn, line, vars, ret? }], heap: [{ id, cls, fields | items }], out }.
export async function runSandbox({ language, code }) {
  try {
    const response = await fetch('/api/sandbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, code }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message)
    return data
  } catch (error) {
    return {
      steps: [],
      output: '',
      error: {
        type: 'setup',
        line: null,
        message: `Không kết nối được server chạy code. Hãy chạy ứng dụng bằng \`npm run dev\` hoặc \`npm start\`.\n${error.message ?? ''}`.trim(),
      },
    }
  }
}
