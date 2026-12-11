import { useState } from 'react'
import { algorithmCategories, algorithms } from './algorithms/index.js'
import AlgorithmMenu from './components/AlgorithmMenu.jsx'
import { codeKeyOf, getStarterCode } from './data/algorithmSpecs.js'
import { defaultSandboxCode, getPointerDefault, getSandboxTemplates } from './data/sandboxTemplates.js'
import SandboxVisualizer from './visualizers/SandboxVisualizer.jsx'
import SearchingVisualizer from './visualizers/SearchingVisualizer.jsx'
import SortingVisualizer from './visualizers/SortingVisualizer.jsx'

function App() {
  const [selectedId, setSelectedId] = useState(algorithms[0].id)
  const [language, setLanguage] = useState('python')
  // Code sinh viên tự viết, theo từng thuật toán (thuật toán cùng project, vd. các thao tác Singly
  // Linked List, dùng chung một bộ file) và ngôn ngữ; chưa viết gì thì là khuôn hàm trống.
  // Chỉ giữ trong state: tải lại trang là IDE về lại khuôn hàm để sinh viên tự viết lại từ đầu.
  const [userCode, setUserCode] = useState({})
  // Code của sandbox cấu trúc dữ liệu, theo từng cấu trúc và ngôn ngữ (giữ lại khi chuyển qua lại menu).
  const [sandboxCode, setSandboxCode] = useState({})

  const algorithm = algorithms.find((item) => item.id === selectedId)
  const codeKey = algorithm.sandbox ? null : codeKeyOf(selectedId)
  const Visualizer = {
    sort: SortingVisualizer,
    search: SearchingVisualizer,
  }[algorithm.category]
  const currentSandboxCode = sandboxCode[selectedId] ?? defaultSandboxCode(selectedId)

  const handleSandboxCodeChange = (codeLanguage, value) => {
    setSandboxCode((current) => ({
      ...current,
      [selectedId]: { ...(current[selectedId] ?? defaultSandboxCode(selectedId)), [codeLanguage]: value },
    }))
  }

  const handleUserCodeChange = (codeLanguage, value) => {
    setUserCode((current) => ({
      ...current,
      [codeKey]: { ...getStarterCode(selectedId), ...current[codeKey], [codeLanguage]: value },
    }))
  }

  return (
    <div className="flex min-h-screen flex-col gap-4 bg-slate-950 p-4 text-slate-100 md:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-xl font-bold">DSA Visualizer</span>
        <AlgorithmMenu
          categories={algorithmCategories}
          algorithms={algorithms}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </div>

      {/* key: đổi thuật toán thì tạo lại mảng và trạng thái phát từ đầu. */}
      {algorithm.sandbox ? (
        <SandboxVisualizer
          key={algorithm.id}
          title={algorithm.name}
          view={algorithm.view}
          templates={getSandboxTemplates(algorithm.id)}
          pointerDefault={getPointerDefault(algorithm.id)}
          language={language}
          setLanguage={setLanguage}
          code={currentSandboxCode[language]}
          onCodeChange={handleSandboxCodeChange}
        />
      ) : (
        <Visualizer
          key={algorithm.id}
          algorithm={algorithm}
          language={language}
          setLanguage={setLanguage}
          userCode={userCode[codeKey] ?? getStarterCode(selectedId)}
          onUserCodeChange={handleUserCodeChange}
        />
      )}
    </div>
  )
}

export default App
