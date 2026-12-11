# DSA Visualizer

Ứng dụng trực quan hóa thuật toán đồng bộ với code (React + Vite + Tailwind CSS). Sinh viên chọn thuật toán trên menu (Sort Algorithms / Search Algorithms / Data Structures), tự viết code bằng Python, C++ hoặc Java, bấm Run và xem mảng thay đổi theo đúng code của mình.

## Chạy dự án

```bash
npm install
npm run dev
```

`npm run dev` chạy cả giao diện lẫn API chạy code (`/api/*`) trên cùng một cổng.

## Yêu cầu trên máy chạy server

Code của sinh viên được chạy thật trên máy chủ, nên máy đó cần có sẵn trên `PATH`:

| Ngôn ngữ | Cần cài | Lệnh |
|---|---|---|
| Python | Python 3 | `python` (Windows) hoặc `python3` |
| C++ | GCC hoặc Clang hỗ trợ C++17 | `g++` hoặc `clang++` |
| Java | JDK 8 trở lên (không phải JRE) | `javac`, `java` |

Thiếu ngôn ngữ nào thì ngôn ngữ đó báo "Không chạy được" khi bấm Run; các ngôn ngữ còn lại vẫn dùng bình thường. Kiểm tra bằng `GET /api/health`.

## Bảo mật

Server chạy **code tùy ý** do người dùng gửi lên. Có hai chế độ:

- **Có sandbox** (`DSA_SANDBOX=1`, chỉ Linux, server chạy bằng root — Docker image đã bật sẵn): mỗi lượt chạy dùng một uid riêng không có quyền, không có mạng, thư mục tạm riêng, giới hạn số tiến trình / kích thước file / CPU, và mọi tiến trình còn sót bị diệt sau khi chạy xong.
- **Không sandbox** (mặc định khi chạy `npm run dev` / `npm start` trên máy cá nhân): code chạy với quyền của tiến trình Node. Server mặc định chỉ nghe trên `127.0.0.1`; đừng mở ra mạng ở chế độ này.

Cả hai chế độ đều giới hạn 10 giây và 3000 bước cho mỗi lượt chạy. Sandbox dựa trên uid và network namespace, không phải máy ảo riêng cho từng lượt, nên đừng để dữ liệu hay secret quan trọng trên máy chủ này. Trang không có đăng nhập: ai có link đều dùng được.

## Chạy cho lớp học trên máy cá nhân (miễn phí)

Không cần thuê server: bấm đúp `start-class.bat` trên máy Windows của giáo viên. Script sẽ:

1. Build và chạy app trong Docker **có sandbox** (code sinh viên không đụng được tới máy bạn).
2. Chạy `selftest` lần đầu và mỗi khi code thay đổi; nếu có mục lỗi sẽ hỏi trước khi mở cho lớp.
3. Mở đường hầm Cloudflare miễn phí (`cloudflared`, tự cài nếu thiếu) để có link `https://....trycloudflare.com` vào được từ mọi mạng.
4. Mở trang có link + mã QR để chiếu lên màn hình, đồng thời copy link vào clipboard.

Cần cài trước: [Docker Desktop](https://www.docker.com/products/docker-desktop/). Lần đầu build mất 5–10 phút, các lần sau vài giây.
Giữ cửa sổ mở suốt buổi học; nhấn Enter để tắt. Link Cloudflare đổi mỗi lần chạy lại.

Tùy chọn (chạy `.\start-class.ps1` từ PowerShell): `-Port 8090`, `-MaxRuns 8` (số lượt chạy code cùng lúc, mặc định 6), `-NoTunnel` (chỉ dùng WiFi chung), `-ForceTest`.

## Kiểm tra server chạy code

`npm run selftest` chạy mọi code đáp án ở các ngôn ngữ có trên máy; trong Docker (sandbox bật) nó thử thêm các giới hạn của sandbox. GitHub Actions build Docker image và chạy selftest mỗi lần push.

`MAX_CONCURRENT_RUNS` (mặc định 4 trong Docker image, `start-class` đặt 6) là số lượt chạy code đồng thời; các lượt còn lại xếp hàng.

## Hàm sinh viên cần viết

| Thuật toán | Python | C++ / Java |
|---|---|---|
| Bubble Sort | `bubble_sort(arr)` | `void bubbleSort(arr)` |
| Selection Sort | `selection_sort(arr)` | `void selectionSort(arr)` |
| Insertion Sort | `insertion_sort(arr)` | `void insertionSort(arr)` |
| Merge Sort | `merge_sort(arr, left, right)` | `void mergeSort(arr, int left, int right)` |
| Quick Sort | `quick_sort(arr, low, high)` | `void quickSort(arr, int low, int high)` |
| Linear Search | `linear_search(arr, target)` | `int linearSearch(arr, int target)` |
| Binary Search | `binary_search(arr, target)` | `int binarySearch(arr, int target)` |
`arr` là `vector<int>&` trong C++ và `int[]` trong Java. Hàm sắp xếp làm việc tại chỗ trên `arr` (Merge Sort và Quick Sort được gọi với `0` và `n - 1`); hàm tìm kiếm trả về index hoặc `-1`. Chữ ký đầy đủ nằm trong `src/data/algorithmSpecs.js`. Số dòng trong editor và trong thông báo lỗi đều bắt đầu từ 0.

Sort / Search cũng có chế độ **Auto** (bật sẵn) giống sandbox: mỗi lần nhấn Enter, hàm đang viết tự chạy lại trên mảng hiện tại và hình nhảy tới lần cuối dòng vừa viết được thực thi; đổi mảng / giá trị cần tìm cũng tự chạy lại; khi code viết dở bị lỗi cú pháp, hình của lần chạy trước được giữ lại.

### Data Structures: sandbox Singly / Doubly / Circular Linked List

Data Structures (Singly, Doubly và Circular Linked List) không chia thành từng thao tác mà mỗi cấu trúc là một **sandbox**: sinh viên tự viết cả chương trình trong một file (`main.py` / `main.cpp` / `Main.java`) — class `Node`, class danh sách, các hàm `insert_at_head()`... và tự gọi chúng trong `main`. Mỗi lần chạy, server theo dõi chương trình từ đầu tới cuối và ghi lại sau từng dòng:

- dòng vừa chạy xong (tô trong editor);
- **bộ nhớ**: mọi object đi tới được từ các biến (node vẽ thành ô `[val | next]` hoặc `[prev | val | next]`, mũi tên theo con trỏ; mũi tên `tail`, node cuối của danh sách vòng trỏ về head và node tự trỏ vào chính nó đi vòng phía dưới hàng; object mới tạo, liên kết vừa đổi và node đang được biến cục bộ trỏ tới được tô màu riêng);
- **call stack**: các hàm đang chạy, biến của từng hàm, giá trị `return`;
- output đã in tới bước đó.

Hai cách chạy: bấm **Run** (phát lại từ bước đầu), hoặc bật **Auto** — mỗi lần nhấn Enter (số dòng thay đổi), chương trình tự chạy lại và hình nhảy tới lần cuối dòng vừa viết được thực thi; bấm chuột vào một dòng đã chạy cũng hiện lại thời điểm đó. Khi code đang viết dở bị lỗi cú pháp, hình của lần chạy thành công trước được giữ lại.

| Ngôn ngữ | Yêu cầu |
|---|---|
| Python | Chạy cả file như `__main__` (nên có `if __name__ == "__main__": main()`) |
| C++ | Có hàm `main` trong `main.cpp`; cần gdb trên server (Docker image đã có sẵn) |
| Java | Có `public class Main` với `public static void main(String[] args)`; các class khác viết cùng file |

Hai ô **head** / **tail** trên thanh công cụ của IDE chọn con trỏ của class danh sách; code mẫu đổi theo. Singly có head hoặc head + tail (chỉ có tail thì không đi tới được các node phía trước). Doubly và Circular có thêm kiểu chỉ có tail (Doubly đi ngược bằng `prev`, Circular lấy node đầu là `tail.next`). Mặc định: Singly và Circular chỉ có head, Doubly có cả hai. Các biến thể nằm trong `src/data/pointerTemplates.js`.

Giới hạn mỗi lượt chạy: 2000 bước, 15 giây. Code mẫu (khung trống + một ví dụ cho mỗi cấu trúc) nằm trong `src/data/sandboxTemplates.js`; IDE mở sẵn khung trống. Trong editor, nhấn **Shift+Space** (hoặc Ctrl+Space) để gợi ý tên biến / hàm / field.

**Chạy tới con trỏ:** nhấn **Ctrl+Enter** (hoặc nút **Tới con trỏ** trên thanh công cụ) để chạy ngay và hiện bước của dòng con trỏ đang đứng, không cần xuống dòng. Nếu đang chọn một vùng nhiều dòng thì hiện trạng thái sau khi vùng code đó chạy xong (lần cuối). Dùng được ở cả sandbox lẫn Sort / Search.

### Recursion: sandbox đệ quy

Mục **Algorithms → Recursions** là một sandbox như trên, nhưng bên trái vẽ **cây đệ quy**: mỗi lời gọi hàm là một hộp `tên(đối số)`, lời gọi con ở tầng dưới. Lời gọi đang chạy tô vàng, các lời gọi đang chờ con trả về có viền xanh, lời gọi đã xong tô xanh lá kèm giá trị trả về. Cây được dựng ở client từ call stack của từng step (`src/components/RecursionTree.jsx`), không cần tracer ghi thêm. Code mẫu: khung trống, giai thừa, Fibonacci, Tháp Hà Nội (`src/data/recursionTemplates.js`).

## Scripts

- `npm run dev` — dev server (giao diện + API)
- `npm run build` — build production vào `dist/`
- `npm start` — server production: phục vụ `dist/` và API (cổng `PORT`, mặc định 3001)
- `npm run preview` — xem thử bản build (có kèm API)
- `npm run lint` — kiểm tra code bằng Oxlint
- `npm run selftest` — tự kiểm tra server chạy code

## Cấu trúc

- `src/data/codeTemplates.js` — code đáp án theo từng dòng và bảng `codeLines` (thao tác -> số dòng)
- `src/data/algorithmSpecs.js` — tên hàm, chữ ký và cách gọi của từng thuật toán (dùng chung với server)
- `src/data/sandboxTemplates.js` — code mẫu của các sandbox Singly / Doubly / Circular Linked List
- `src/data/pointerTemplates.js` — các biến thể theo con trỏ head / tail của code mẫu danh sách liên kết
- `src/data/recursionTemplates.js` — code mẫu của sandbox Recursion
- `src/algorithms/` — sinh `steps` cho code đáp án; `index.js` là danh sách thuật toán trên menu
- `src/components/` — `HeapView` (object / node + mũi tên con trỏ, SVG), `RecursionTree` (cây đệ quy, SVG), `liveRun.js` (chế độ Auto), `CallStackPanel`, `ArrayNodes` (mảng dạng node, kèm biến chỉ số), `SortArea`, `SearchArea`, `VariablesPanel`, `IDEPanel` (CodeMirror), `RunConsole`, `AlgorithmMenu`
- `src/visualizers/` — `AlgorithmVisualizer` (khung chung), `SortingVisualizer`, `SearchingVisualizer`, `SandboxVisualizer` (sandbox cấu trúc dữ liệu)
- `src/api/runCode.js`, `src/api/runSandbox.js` — gọi API chạy code (`/api/run`, `/api/sandbox`)
- `server/runner.js` — biên dịch, chạy và chuyển trace thành `steps`
- `server/sandbox.js` — chạy chương trình sandbox và chuẩn hóa trace
- `server/harness/` — phần theo dõi thực thi cho từng ngôn ngữ (sandbox: `python_sandbox.py`, `SandboxTracer.java` + `SandboxBoot.java`, `cpp_sandbox.py` + `sandbox_io.cpp`)
- `server/selftest.js` — tự kiểm tra: chạy mọi code đáp án và thử các giới hạn của sandbox
- `Dockerfile` — image có sẵn Python, g++, gdb, JDK và sandbox (dùng cho `start-class` và GitHub Actions)

Thêm thuật toán mới: thêm template và `codeLines` trong `codeTemplates.js`, thêm mục trong `algorithmSpecs.js`, viết hàm sinh step trong `src/algorithms/` rồi đăng ký vào `src/algorithms/index.js`.
