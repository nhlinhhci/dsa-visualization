"""Sandbox: chạy cả chương trình của sinh viên (main.py) và ghi lại từng dòng được thực thi.

Cách gọi: python python_sandbox.py <code_path> <trace_path> <max_steps>
Mỗi dòng của trace_path là một bản ghi JSON:
  {"t": "step", "line": dòng 0-based vừa chạy xong,
   "stack": [{"fn": tên hàm, "line": dòng, "vars": {tên: giá trị}, "ret"?: giá trị trả về}, ...]  (ngoài -> trong),
   "heap": [{"id", "cls", "fields": {tên: giá trị}} | {"id", "cls", "items": [giá trị...]}],
   "out": số ký tự đã in ra tới lúc này}
  {"t": "error", "kind": "compile"|"runtime"|"limit", "line", "message"}
  {"t": "done"}
Giá trị: số, true/false, null, chuỗi (đã có ngoặc / tên kiểu), hoặc {"ref": id} trỏ tới một object trong heap.
Trạng thái ở mỗi step là trạng thái SAU khi dòng đó chạy xong.
"""
import builtins
import inspect
import json
import sys
import traceback

SOLUTION = '<main.py>'
MAX_OBJECTS = 80
MAX_ITEMS = 20


class StepLimit(BaseException):
    pass


def main():
    code_path, trace_path, max_steps = sys.argv[1:4]
    max_steps = int(max_steps)
    with open(code_path, encoding='utf-8') as f:
        source = f.read()
    out = open(trace_path, 'w', encoding='utf-8')

    def emit(record):
        out.write(json.dumps(record) + '\n')
        out.flush()

    # Đếm số ký tự chương trình đã in (để giao diện hiện output tới đúng step).
    real_stdout = sys.stdout
    printed = [0]

    class CountingStdout:
        def write(self, text):
            printed[0] += len(text)
            return real_stdout.write(text)

        def flush(self):
            real_stdout.flush()

        def __getattr__(self, name):
            return getattr(real_stdout, name)

    def is_user_object(value):
        cls = type(value)
        return getattr(cls, '__module__', None) == '__main__' and not isinstance(value, type)

    def is_heap_value(value):
        return is_user_object(value) or isinstance(value, (list, tuple, dict))

    def describe(value):
        if isinstance(value, bool) or value is None:
            return value
        if isinstance(value, int):
            return value if abs(value) < 2 ** 53 else str(value)
        if isinstance(value, float):
            return value if value == value and abs(value) != float('inf') else str(value)
        if isinstance(value, str):
            return repr(value if len(value) <= 40 else value[:40] + '…')
        if is_heap_value(value):
            return {'ref': id(value)}
        if callable(value):
            return type(value).__name__
        return type(value).__name__

    def fields_of(obj):
        if hasattr(obj, '__dict__'):
            return dict(vars(obj))
        result = {}
        for klass in type(obj).__mro__:
            for name in getattr(klass, '__slots__', ()):
                if hasattr(obj, name):
                    result[name] = getattr(obj, name)
        return result

    def heap(roots):
        """Các object đi tới được từ `roots` (theo thứ tự gặp, duyệt theo chiều rộng)."""
        objects, seen, queue = [], set(), [v for v in roots if is_heap_value(v)]
        while queue and len(objects) < MAX_OBJECTS:
            obj = queue.pop(0)
            if id(obj) in seen:
                continue
            seen.add(id(obj))
            if isinstance(obj, (list, tuple)):
                items = list(obj)[:MAX_ITEMS]
                objects.append({'id': id(obj), 'cls': type(obj).__name__,
                                'items': [describe(x) for x in items], 'length': len(obj)})
                children = items
            elif isinstance(obj, dict):
                pairs = list(obj.items())[:MAX_ITEMS]
                objects.append({'id': id(obj), 'cls': 'dict',
                                'fields': {str(describe(k)): describe(v) for k, v in pairs}})
                children = [v for _, v in pairs]
            else:
                fields = fields_of(obj)
                objects.append({'id': id(obj), 'cls': type(obj).__name__,
                                'fields': {k: describe(v) for k, v in fields.items()}})
                children = list(fields.values())
            queue.extend(v for v in children if is_heap_value(v) and id(v) not in seen)
        return objects

    def frame_vars(frame):
        if frame.f_code.co_name == '<module>':
            items = frame.f_globals.items()
        else:
            items = frame.f_locals.items()
        result = {}
        for name, value in items:
            if name.startswith('__') or inspect.ismodule(value) or inspect.isclass(value):
                continue
            if inspect.isfunction(value) or inspect.isbuiltin(value):
                continue
            result[name] = value
        return result

    def user_frames(frame):
        frames = []
        while frame is not None:
            if frame.f_code.co_filename == SOLUTION:
                frames.append(frame)
            frame = frame.f_back
        return frames[::-1]

    def snapshot(line, frame, ret=None, has_ret=False):
        stack, roots = [], []
        for f in user_frames(frame):
            values = frame_vars(f)
            roots.extend(values.values())
            name = f.f_code.co_name
            stack.append({'fn': 'global' if name == '<module>' else name, 'line': f.f_lineno - 1,
                          'vars': {k: describe(v) for k, v in values.items()}})
        if has_ret and stack:
            stack[-1]['ret'] = describe(ret)
            roots.append(ret)
        emit({'t': 'step', 'line': line, 'stack': stack, 'heap': heap(roots), 'out': printed[0]})

    # Dòng đang chạy (chưa ghi step) và frame của nó.
    state = {'line': None, 'frame': None, 'count': 0}

    def flush(ret=None, has_ret=False):
        if state['line'] is None:
            return
        snapshot(state['line'], state['frame'], ret, has_ret)
        state['line'] = None
        state['frame'] = None

    def is_class_body(frame):
        code = frame.f_code
        return code.co_name != '<module>' and not (code.co_flags & inspect.CO_NEWLOCALS)

    def tracer(frame, event, arg):
        if frame.f_code.co_filename != SOLUTION or is_class_body(frame):
            return None
        if event == 'line':
            flush()
            state['count'] += 1
            if state['count'] > max_steps:
                raise StepLimit()
            state['line'] = frame.f_lineno - 1
            state['frame'] = frame
        elif event == 'return' and frame.f_code.co_name != '<module>':
            # Dòng cuối của hàm vừa chạy xong: ghi step kèm giá trị trả về, rồi quay lại dòng gọi hàm
            # ở hàm gọi (vẫn là dòng đó đang chạy, sẽ ghi step khi nó chạy xong).
            if state['line'] is not None and state['frame'] is frame:
                flush(arg, True)
            caller = frame.f_back
            if caller is not None and caller.f_code.co_filename == SOLUTION and not is_class_body(caller):
                state['line'] = caller.f_lineno - 1
                state['frame'] = caller
        return tracer

    def solution_line(tb):
        line = None
        for entry in traceback.extract_tb(tb):
            if entry.filename == SOLUTION:
                line = entry.lineno - 1
        return line

    try:
        code = compile(source, SOLUTION, 'exec')
    except SyntaxError as e:
        line = e.lineno - 1 if e.lineno and e.filename == SOLUTION else None
        emit({'t': 'error', 'kind': 'compile', 'line': line,
              'message': '%s: %s' % (type(e).__name__, e.msg)})
        return

    namespace = {'__name__': '__main__', '__builtins__': builtins}
    sys.stdout = CountingStdout()
    try:
        sys.settrace(tracer)
        try:
            exec(code, namespace)
        finally:
            sys.settrace(None)
    except StepLimit:
        emit({'t': 'error', 'kind': 'limit', 'line': state['line'], 'message': ''})
        return
    except BaseException as e:  # noqa: BLE001 (kể cả SystemExit / KeyboardInterrupt của chương trình)
        if isinstance(e, SystemExit):
            flush()
            emit({'t': 'done'})
            return
        line = solution_line(e.__traceback__)
        flush()
        emit({'t': 'error', 'kind': 'runtime', 'line': line,
              'message': '%s: %s' % (type(e).__name__, e)})
        return
    finally:
        sys.stdout = real_stdout
    flush()
    emit({'t': 'done'})


main()
