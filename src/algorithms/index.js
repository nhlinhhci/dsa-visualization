import { algorithmSpecs } from '../data/algorithmSpecs.js'
import { binarySearchComplexity, generateBinarySearchSteps } from './binarySearch.js'
import { bubbleSortComplexity, generateBubbleSortSteps } from './bubbleSort.js'
import { generateInsertionSortSteps, insertionSortComplexity } from './insertionSort.js'
import { generateLinearSearchSteps, linearSearchComplexity } from './linearSearch.js'
import { generateMergeSortSteps, mergeSortComplexity } from './mergeSort.js'
import { generateQuickSortSteps, quickSortComplexity } from './quickSort.js'
import { generateSelectionSortSteps, selectionSortComplexity } from './selectionSort.js'

// Danh sách thuật toán hiển thị trên menu. `generateSteps(array, { language, optimized, target })`
// sinh step cho code đáp án; `optimizedComplexity` chỉ có ở thuật toán có bản tối ưu.
// `sandbox: true`: không phải một thuật toán cố định mà là sandbox (SandboxVisualizer) — sinh viên tự viết
// cả chương trình; `group` (nếu có) gom các mục vào một mục con trong menu.
const definitions = [
  {
    id: 'bubbleSort',
    name: 'Bubble Sort',
    category: 'sort',
    generateSteps: generateBubbleSortSteps,
    complexity: bubbleSortComplexity.basic,
    optimizedComplexity: bubbleSortComplexity.optimized,
    optimizedLabel: 'Tối ưu (cờ swapped)',
  },
  {
    id: 'selectionSort',
    name: 'Selection Sort',
    category: 'sort',
    generateSteps: generateSelectionSortSteps,
    complexity: selectionSortComplexity,
  },
  {
    id: 'insertionSort',
    name: 'Insertion Sort',
    category: 'sort',
    generateSteps: generateInsertionSortSteps,
    complexity: insertionSortComplexity,
  },
  {
    id: 'mergeSort',
    name: 'Merge Sort',
    category: 'sort',
    generateSteps: generateMergeSortSteps,
    complexity: mergeSortComplexity,
  },
  {
    id: 'quickSort',
    name: 'Quick Sort',
    category: 'sort',
    generateSteps: generateQuickSortSteps,
    complexity: quickSortComplexity,
  },
  {
    id: 'linearSearch',
    name: 'Linear Search',
    category: 'search',
    generateSteps: generateLinearSearchSteps,
    complexity: linearSearchComplexity,
  },
  {
    id: 'binarySearch',
    name: 'Binary Search',
    category: 'search',
    // Binary Search chỉ đúng trên mảng đã sắp xếp.
    requiresSortedInput: true,
    generateSteps: generateBinarySearchSteps,
    complexity: binarySearchComplexity,
  },
  // Cấu trúc dữ liệu: sandbox — sinh viên tự viết cả chương trình (class Node, class danh sách, main...).
  {
    id: 'singlyLinkedList',
    name: 'Singly Linked List',
    category: 'dataStructure',
    group: 'Linked List',
    sandbox: true,
  },
  {
    id: 'doublyLinkedList',
    name: 'Doubly Linked List',
    category: 'dataStructure',
    group: 'Linked List',
    sandbox: true,
  },
  {
    id: 'circularLinkedList',
    name: 'Circular Linked List',
    category: 'dataStructure',
    group: 'Linked List',
    sandbox: true,
  },
  // Đệ quy: sandbox, bên trái vẽ cây các lời gọi hàm thay cho bộ nhớ.
  {
    id: 'recursion',
    name: 'Recursion (đệ quy)',
    category: 'recursion',
    sandbox: true,
    view: 'recursion',
  },
]

export const algorithms = definitions.map((definition) => ({
  ...definition,
  // Tên hiển thị ở tiêu đề trang, kèm tên nhóm nếu có (vd. "Singly Linked List · Insert at Head").
  // Tên đã chứa tên nhóm (vd. "Singly Linked List" trong nhóm "Linked List") thì không lặp lại nhóm.
  title:
    definition.group && !definition.name.includes(definition.group)
      ? `${definition.group} · ${definition.name}`
      : definition.name,
  signatures: algorithmSpecs[definition.id]?.signatures,
}))

// Menu: mỗi mục lớn xổ ra danh sách; mục có `subcategories` (Algorithms) xổ ra các mục con, mỗi mục con lại xổ
// sang phải danh sách thuật toán có `category` trùng id của nó.
export const algorithmCategories = [
  {
    id: 'algorithms',
    label: 'Algorithms',
    subcategories: [
      { id: 'sort', label: 'Sort Algorithms' },
      { id: 'search', label: 'Search Algorithms' },
      { id: 'recursion', label: 'Recursions' },
    ],
  },
  { id: 'dataStructure', label: 'Data Structures' },
]
