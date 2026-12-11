"""Script gdb cho sandbox C++: đi từng dòng của main.cpp từ đầu hàm main và ghi lại trạng thái chương trình.

Định dạng trace giống python_sandbox.py (step / error / done). Object trong heap là struct/class khai báo
trong main.cpp (đi tới qua con trỏ hoặc là biến cục bộ), id là địa chỉ.
Output của chương trình được sandbox_io.cpp chuyển vào OUTPUT_PATH (để đếm số byte đã in ở mỗi step).

Cách gọi: gdb -nx -q -batch -ex "python TRACE_PATH=r'...'; OUTPUT_PATH=r'...'; MAX_STEPS=3000"
          -x cpp_sandbox.py --args <chương trình>
"""
import json
import os

import gdb

SOURCE = 'main.cpp'
MAX_OBJECTS = 80
MAX_ITEMS = 20

out = open(TRACE_PATH, 'w', encoding='utf-8')  # noqa: F821 (do lệnh gdb truyền vào)


def emit(record):
    out.write(json.dumps(record) + '\n')
    out.flush()


def in_source(frame):
    try:
        sal = frame.find_sal()
    except RuntimeError:
        return False
    return sal.symtab is not None and sal.symtab.filename.replace('\\', '/').endswith(SOURCE)


def user_frames(frame):
    """Các frame thuộc main.cpp, từ trong ra ngoài."""
    while frame is not None:
        if in_source(frame):
            yield frame
        frame = frame.older()


def output_size():
    try:
        return os.path.getsize(OUTPUT_PATH)  # noqa: F821
    except OSError:
        return 0


def strip_ref(value):
    value_type = value.type.strip_typedefs()
    if value_type.code in (gdb.TYPE_CODE_REF, gdb.TYPE_CODE_RVALUE_REF):
        value = value.referenced_value()
    return value


def is_user_struct(value_type):
    """Struct/class sinh viên tự khai báo (không phải của thư viện chuẩn)."""
    value_type = value_type.strip_typedefs()
    if value_type.code != gdb.TYPE_CODE_STRUCT:
        return False
    name = str(value_type)
    return not (name.startswith('std::') or name.startswith('__') or '<' in name)


def vector_parts(value):
    impl = value['_M_impl']
    start, finish = impl['_M_start'], impl['_M_finish']
    return start, int(finish - start)


class Heap:
    """Gom các object đi tới được (theo thứ tự gặp) trong một step."""

    def __init__(self):
        self.objects = []
        self.seen = set()
        self.queue = []

    def ref(self, address, kind, value):
        if address == 0:
            return None
        if address not in self.seen and len(self.seen) < MAX_OBJECTS:
            self.seen.add(address)
            self.queue.append((address, kind, value))
        return {'ref': str(address)}

    def describe(self, value):
        try:
            value = strip_ref(value)
            value_type = value.type.strip_typedefs()
            code = value_type.code
            if code == gdb.TYPE_CODE_PTR:
                target = value_type.target().strip_typedefs()
                address = int(value)
                if address == 0:
                    return None
                if is_user_struct(target):
                    return self.ref(address, 'struct', value.dereference())
                if target.code == gdb.TYPE_CODE_INT and target.sizeof == 1:
                    try:
                        return repr(value.string(length=40))
                    except (gdb.error, gdb.MemoryError, UnicodeDecodeError):
                        return str(value_type)
                return str(value_type)
            if is_user_struct(value_type):
                return self.ref(int(value.address), 'struct', value) if value.address is not None else str(value_type)
            if code == gdb.TYPE_CODE_BOOL:
                return bool(value)
            if code == gdb.TYPE_CODE_CHAR:
                return "'%s'" % chr(int(value) & 0xFF)
            if code in (gdb.TYPE_CODE_INT, gdb.TYPE_CODE_ENUM):
                return int(value)
            if code == gdb.TYPE_CODE_FLT:
                number = float(value)
                return number if number == number and abs(number) != float('inf') else str(number)
            if code == gdb.TYPE_CODE_ARRAY and value.address is not None:
                return self.ref(int(value.address), 'array', value)
            name = str(value_type)
            if name.startswith('std::vector<') and value.address is not None:
                return self.ref(int(value.address), 'vector', value)
            if name.startswith('std::__cxx11::basic_string') or name.startswith('std::basic_string'):
                try:
                    text = value['_M_dataplus']['_M_p'].string(length=int(value['_M_string_length']))
                    return repr(text[:40])
                except (gdb.error, gdb.MemoryError, UnicodeDecodeError):
                    return 'string'
            return name
        except (gdb.error, gdb.MemoryError, RuntimeError, ValueError, OverflowError):
            return '?'

    def drain(self):
        while self.queue:
            address, kind, value = self.queue.pop(0)
            try:
                if kind == 'struct':
                    fields = {}
                    value_type = value.type.strip_typedefs()
                    for field in value_type.fields():
                        if field.is_base_class or not field.name or not hasattr(field, 'bitpos'):
                            continue
                        fields[field.name] = self.describe(value[field.name])
                    self.objects.append({'id': str(address), 'cls': str(value_type), 'fields': fields})
                elif kind == 'array':
                    low, high = value.type.strip_typedefs().range()
                    items = [self.describe(value[i]) for i in range(low, min(high + 1, low + MAX_ITEMS))]
                    self.objects.append({'id': str(address), 'cls': 'array', 'items': items,
                                         'length': high - low + 1})
                else:
                    start, length = vector_parts(value)
                    items = [self.describe(start[i]) for i in range(min(length, MAX_ITEMS))]
                    self.objects.append({'id': str(address), 'cls': 'vector', 'items': items, 'length': length})
            except (gdb.error, gdb.MemoryError, RuntimeError, ValueError, OverflowError):
                # Vùng nhớ không đọc được (con trỏ rác / đã delete): bỏ qua object này.
                continue
        return self.objects


def frame_values(frame):
    """(tên, giá trị) của các biến đã khai báo (trước dòng frame đang đứng) trong mọi block đang mở."""
    seen = set()
    try:
        line = frame.find_sal().line
        block = frame.block()
    except RuntimeError:
        return
    while block is not None:
        for symbol in block:
            if not (symbol.is_variable or symbol.is_argument) or symbol.name in seen:
                continue
            # gdb liệt kê cả biến khai báo ở dòng sau (chưa được gán): bỏ qua chúng.
            if not symbol.is_argument and symbol.line >= line:
                continue
            seen.add(symbol.name)
            try:
                yield symbol.name, symbol.value(frame)
            except (gdb.error, gdb.MemoryError, RuntimeError, ValueError):
                continue
        if block.function is not None:
            break
        block = block.superblock


def function_name(frame):
    function = frame.function()
    if function is None:
        return '?'
    # "SinglyLinkedList::insertAtHead" -> "insertAtHead"; constructor "Node::Node" -> "Node".
    return function.name.split('(')[0].split('::')[-1]


# Frame (đã mô tả) ở mỗi độ sâu trong step gần nhất: dùng lại khi hàm ở độ sâu đó vừa return (lúc đó gdb
# đã ra tới hàm gọi, không đọc được biến của hàm vừa return nữa).
last_frames = {}

# Giá trị trả về của các hàm vừa return, theo độ sâu (số frame main.cpp) của hàm đó.
returns = {}


def at_closing_brace(frame):
    """Frame đang đứng ở dòng `}` cuối hàm (bước tiếp theo sẽ return)."""
    block = frame.block()
    while block is not None and block.function is None:
        block = block.superblock
    if block is None:
        return False
    return frame.find_sal().line == gdb.find_pc_line(block.end - 1).line


def leave_function(frame, depth):
    """Ra khỏi hàm bằng `finish` (thay cho `step`): lấy được giá trị trả về và dừng ngay ở hàm gọi. Nếu `step`
    thì gdb đi tiếp tới lời gọi kế trên cùng dòng (vd. fib(n - 2) ngay sau fib(n - 1)), không thấy hàm đã
    return."""
    try:
        is_void = frame.function().type.target().strip_typedefs().code == gdb.TYPE_CODE_VOID
    except (AttributeError, RuntimeError, gdb.error):
        is_void = True
    gdb.execute('finish', to_string=True)
    # `finish` ghi giá trị trả về vào value history (to_string không bắt được dòng "Value returned").
    if not is_void:
        try:
            returns[depth] = gdb.history(0)
        except gdb.error:
            pass


def snapshot(line, frames, returned=None):
    """`returned` = (độ sâu, giá trị) khi dòng vừa chạy là dòng cuối của một hàm vừa return: step có thêm frame
    của hàm đó ở đỉnh stack, kèm `ret` (giống python_sandbox.py)."""
    if not frames:
        # main đã return (dòng `}` cuối): không còn gì để vẽ.
        return
    heap = Heap()
    stack = []
    for frame in reversed(frames):
        variables = {}
        for name, value in frame_values(frame):
            if name == 'this':
                variables['this'] = heap.describe(value)
            else:
                variables[name] = heap.describe(value)
        stack.append({'fn': function_name(frame), 'line': frame.find_sal().line - 1, 'vars': variables})
    for index, described in enumerate(stack):
        last_frames[index] = described
    if returned is not None:
        depth, value = returned
        callee = last_frames.get(depth - 1)
        if callee is not None and depth - 1 == len(stack):
            stack.append({'fn': callee['fn'], 'line': line, 'vars': dict(callee['vars']),
                          'ret': heap.describe(value)})
    emit({'t': 'step', 'line': line, 'stack': stack, 'heap': heap.drain(), 'out': output_size()})


def is_alive():
    return gdb.selected_inferior().pid != 0


def run():
    stop_signal = [None]

    def on_stop(event):
        if isinstance(event, gdb.SignalEvent):
            stop_signal[0] = event.stop_signal

    gdb.events.stop.connect(on_stop)
    gdb.Breakpoint('-source %s -function main' % SOURCE, internal=True)
    gdb.execute('run', to_string=True)
    if not is_alive():
        return

    # Dòng đang chạy: (dòng 0-based, số frame của main.cpp lúc dòng bắt đầu).
    current = None
    count = 0
    # Vừa `finish` ra khỏi code thư viện: quay lại đúng dòng đang chạy thì vẫn là dòng đó, không phải step mới.
    returned = False

    def finish_current():
        line, depth = current
        frames = list(user_frames(gdb.selected_frame())) if is_alive() else []
        # Chỉ lấy tới frame của dòng đang chạy (frame sâu hơn là hàm vừa được gọi, chưa chạy dòng nào).
        if len(frames) > depth:
            frames = frames[len(frames) - depth:]
        # Ít frame hơn: hàm của dòng này vừa return (kèm giá trị trả về nếu không phải void).
        returned = (depth, returns[depth]) if len(frames) < depth and depth in returns else None
        for key in [key for key in returns if key >= len(frames)]:
            del returns[key]
        snapshot(line, frames, returned)

    while is_alive() and stop_signal[0] is None:
        frame = gdb.selected_frame()
        if in_source(frame):
            line = frame.find_sal().line - 1
            depth = len(list(user_frames(frame)))
            if returned and current == (line, depth):
                returned = False
                gdb.execute('step', to_string=True)
                continue
            returned = False
            if current:
                finish_current()
            count += 1
            if count > MAX_STEPS:  # noqa: F821
                emit({'t': 'error', 'kind': 'limit', 'line': line, 'message': ''})
                gdb.execute('kill')
                return
            current = (line, depth)
            if depth > 1 and function_name(frame) != 'main' and at_closing_brace(frame):
                leave_function(frame, depth)
            else:
                gdb.execute('step', to_string=True)
        elif any(True for _ in user_frames(frame)):
            # Đang ở trong code thư viện (iostream, new...): chạy cho xong rồi quay lại main.cpp.
            gdb.execute('finish', to_string=True)
            returned = True
        else:
            # main đã return: chạy nốt phần còn lại của chương trình.
            break

    if stop_signal[0] is not None:
        if current:
            finish_current()
        frames = list(user_frames(gdb.selected_frame()))
        signal = stop_signal[0]
        message = {
            'SIGSEGV': 'Segmentation fault: truy cập vùng nhớ không hợp lệ (vd. con trỏ null hoặc node đã bị xóa).',
            'SIGABRT': 'Chương trình bị dừng (abort).',
            'SIGFPE': 'Lỗi số học (vd. chia cho 0).',
        }.get(signal, 'Chương trình bị dừng bởi tín hiệu %s.' % signal)
        emit({'t': 'error', 'kind': 'runtime', 'line': frames[0].find_sal().line - 1 if frames else None,
              'message': message})
        gdb.execute('kill')
        return
    if current:
        finish_current()
    if is_alive():
        gdb.execute('continue', to_string=True)
    emit({'t': 'done'})


gdb.execute('set pagination off')
gdb.execute('set confirm off')
gdb.execute('set print inferior-events off')
gdb.execute('set print thread-events off')
gdb.execute('set step-mode off')
# Trong container không tắt được ASLR; không cần cho việc đọc biến.
gdb.execute('set disable-randomization off')
run()
out.close()
