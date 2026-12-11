import com.sun.jdi.AbsentInformationException;
import com.sun.jdi.ArrayReference;
import com.sun.jdi.Bootstrap;
import com.sun.jdi.ClassType;
import com.sun.jdi.Field;
import com.sun.jdi.LocalVariable;
import com.sun.jdi.Location;
import com.sun.jdi.ObjectReference;
import com.sun.jdi.PrimitiveValue;
import com.sun.jdi.ReferenceType;
import com.sun.jdi.StackFrame;
import com.sun.jdi.StringReference;
import com.sun.jdi.ThreadReference;
import com.sun.jdi.VMDisconnectedException;
import com.sun.jdi.Value;
import com.sun.jdi.VirtualMachine;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.connect.LaunchingConnector;
import com.sun.jdi.event.BreakpointEvent;
import com.sun.jdi.event.ClassPrepareEvent;
import com.sun.jdi.event.Event;
import com.sun.jdi.event.EventSet;
import com.sun.jdi.event.ExceptionEvent;
import com.sun.jdi.event.MethodExitEvent;
import com.sun.jdi.event.StepEvent;
import com.sun.jdi.event.VMDeathEvent;
import com.sun.jdi.event.VMDisconnectEvent;
import com.sun.jdi.request.BreakpointRequest;
import com.sun.jdi.request.ClassPrepareRequest;
import com.sun.jdi.request.EventRequestManager;
import com.sun.jdi.request.ExceptionRequest;
import com.sun.jdi.request.MethodExitRequest;
import com.sun.jdi.request.StepRequest;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Sandbox Java: chạy SandboxBoot (gọi Main.main của sinh viên) dưới JDI và ghi lại từng dòng được thực thi
 * trong Main.java. Định dạng trace giống python_sandbox.py (step / error / done).
 *
 * Cách gọi: java SandboxTracer <classpath> <trace_path> <max_steps> <output_path>
 */
public class SandboxTracer {
  static final String SOURCE = "Main.java";
  static final int MAX_OBJECTS = 80;
  static final int MAX_ITEMS = 20;
  static final String[] EXCLUDED = {"java.*", "javax.*", "sun.*", "com.sun.*", "jdk.*", "SandboxBoot"};

  static VirtualMachine vm;
  static PrintWriter out;
  static File outputFile;
  static int maxSteps;
  static int stepCount = 0;
  static boolean running = true;
  static StepRequest stepRequest;

  // Dòng đang chạy (0-based, -1 nếu không có) và độ sâu stack của frame chứa nó.
  static int pendingLine = -1;
  static int pendingDepth = 0;

  public static void main(String[] args) throws Exception {
    String classpath = args[0];
    out = new PrintWriter(args[1], "UTF-8");
    maxSteps = Integer.parseInt(args[2]);
    outputFile = new File(args[3]);

    LaunchingConnector connector = Bootstrap.virtualMachineManager().defaultConnector();
    Map<String, Connector.Argument> arguments = connector.defaultArguments();
    arguments.get("main").setValue("SandboxBoot \"" + args[3] + "\"");
    arguments.get("options").setValue("-Xmx128m -XX:+UseSerialGC -Xss4m -cp \"" + classpath + "\"");
    vm = connector.launch(arguments);
    Thread stdout = pipe(vm.process().getInputStream(), System.out);
    Thread stderr = pipe(vm.process().getErrorStream(), System.err);

    EventRequestManager requests = vm.eventRequestManager();
    ClassPrepareRequest prepare = requests.createClassPrepareRequest();
    prepare.addClassFilter("Main");
    prepare.enable();
    ExceptionRequest uncaught = requests.createExceptionRequest(null, false, true);
    uncaught.enable();

    try {
      while (running) {
        EventSet events = vm.eventQueue().remove();
        for (Event event : events) handle(event);
        if (running) events.resume();
      }
    } catch (VMDisconnectedException e) {
      // VM đã thoát.
    }
    stdout.join(1000);
    stderr.join(1000);
    out.close();
  }

  static void handle(Event event) throws Exception {
    EventRequestManager requests = vm.eventRequestManager();
    if (event instanceof ClassPrepareEvent) {
      ReferenceType type = ((ClassPrepareEvent) event).referenceType();
      if (type.methodsByName("main").isEmpty()) return;
      Location start = type.methodsByName("main").get(0).location();
      BreakpointRequest breakpoint = requests.createBreakpointRequest(start);
      breakpoint.enable();
    } else if (event instanceof BreakpointEvent) {
      if (stepRequest != null) return;
      ThreadReference thread = ((BreakpointEvent) event).thread();
      event.request().disable();
      stepRequest = requests.createStepRequest(thread, StepRequest.STEP_LINE, StepRequest.STEP_INTO);
      for (String pattern : EXCLUDED) stepRequest.addClassExclusionFilter(pattern);
      stepRequest.enable();
      MethodExitRequest exit = requests.createMethodExitRequest();
      exit.addThreadFilter(thread);
      for (String pattern : EXCLUDED) exit.addClassExclusionFilter(pattern);
      exit.enable();
      begin(thread);
    } else if (event instanceof StepEvent) {
      ThreadReference thread = ((StepEvent) event).thread();
      if (!inSource(thread.frame(0).location())) return;
      finish(thread, null, false);
      begin(thread);
    } else if (event instanceof MethodExitEvent) {
      MethodExitEvent exit = (MethodExitEvent) event;
      if (!inSource(exit.location())) return;
      ThreadReference thread = exit.thread();
      // Dòng cuối của hàm vừa chạy xong (frame vẫn còn trên stack): ghi step kèm giá trị trả về.
      if (pendingLine >= 0 && pendingDepth == thread.frameCount()) {
        boolean isVoid = exit.method().returnTypeName().equals("void");
        finish(thread, isVoid ? null : exit.returnValue(), !isVoid);
      }
      if (exit.method().name().equals("main") && exit.method().declaringType().name().equals("Main")
          && thread.frameCount() <= 2) {
        finish(thread, null, false);
        out.println("{\"t\":\"done\"}");
        out.flush();
        stepRequest.disable();
        exit.request().disable();
      }
    } else if (event instanceof ExceptionEvent) {
      ExceptionEvent exception = (ExceptionEvent) event;
      ThreadReference thread = exception.thread();
      finish(thread, null, false);
      error("runtime", sourceLine(thread), describeException(exception.exception()));
    } else if (event instanceof VMDeathEvent || event instanceof VMDisconnectEvent) {
      running = false;
    }
  }

  static boolean inSource(Location location) {
    try {
      return location.sourceName().equals(SOURCE);
    } catch (AbsentInformationException e) {
      return false;
    }
  }

  static void begin(ThreadReference thread) throws Exception {
    StackFrame frame = thread.frame(0);
    int line = frame.location().lineNumber() - 1;
    if (++stepCount > maxSteps) {
      error("limit", line, "");
      return;
    }
    pendingLine = line;
    pendingDepth = thread.frameCount();
  }

  /** Ghi step của dòng đang chạy với trạng thái hiện tại của chương trình (sau khi dòng chạy xong). */
  static void finish(ThreadReference thread, Value returned, boolean hasReturn) throws Exception {
    if (pendingLine < 0) return;
    int line = pendingLine;
    pendingLine = -1;
    List<StackFrame> frames = new ArrayList<StackFrame>();
    int depth = thread.frameCount();
    // Chỉ lấy tới frame của dòng đang chạy (các frame sâu hơn là hàm vừa được gọi, chưa chạy dòng nào).
    for (int i = Math.max(0, depth - pendingDepth); i < depth; i++) {
      StackFrame frame = thread.frame(i);
      if (inSource(frame.location())) frames.add(0, frame);
    }
    List<Value> roots = new ArrayList<Value>();
    StringBuilder stack = new StringBuilder("[");
    for (int i = 0; i < frames.size(); i++) {
      StackFrame frame = frames.get(i);
      if (i > 0) stack.append(',');
      com.sun.jdi.Method method = frame.location().method();
      // Constructor (<init>) hiện bằng tên class, như cách viết trong code.
      String name = method.isConstructor() ? method.declaringType().name() : method.name();
      stack.append("{\"fn\":").append(quote(name))
          .append(",\"line\":").append(frame.location().lineNumber() - 1)
          .append(",\"vars\":").append(variables(frame, roots));
      if (hasReturn && i == frames.size() - 1) {
        stack.append(",\"ret\":").append(describe(returned));
        roots.add(returned);
      }
      stack.append('}');
    }
    stack.append(']');
    out.println("{\"t\":\"step\",\"line\":" + line + ",\"stack\":" + stack + ",\"heap\":" + heap(roots)
        + ",\"out\":" + outputFile.length() + "}");
    out.flush();
  }

  static String variables(StackFrame frame, List<Value> roots) {
    StringBuilder json = new StringBuilder("{");
    try {
      ObjectReference self = frame.thisObject();
      if (self != null) {
        json.append("\"this\":").append(describe(self));
        roots.add(self);
      }
      for (LocalVariable variable : frame.visibleVariables()) {
        if (variable.name().equals("args") && frame.location().method().name().equals("main")) continue;
        Value value = frame.getValue(variable);
        roots.add(value);
        if (json.length() > 1) json.append(',');
        json.append(quote(variable.name())).append(':').append(describe(value));
      }
    } catch (Exception e) {
      // Không có thông tin debug: bỏ qua biến.
    }
    return json.append('}').toString();
  }

  /** Object của sinh viên (class khai báo trong Main.java) hoặc mảng: vẽ trong heap. */
  static boolean isHeapObject(Value value) {
    if (value instanceof ArrayReference) return true;
    if (!(value instanceof ObjectReference) || value instanceof StringReference) return false;
    ReferenceType type = ((ObjectReference) value).referenceType();
    try {
      return type.sourceName().equals(SOURCE);
    } catch (AbsentInformationException e) {
      return false;
    }
  }

  static String heap(List<Value> roots) {
    StringBuilder json = new StringBuilder("[");
    Set<Long> seen = new HashSet<Long>();
    ArrayDeque<ObjectReference> queue = new ArrayDeque<ObjectReference>();
    for (Value value : roots) if (isHeapObject(value)) queue.add((ObjectReference) value);
    int count = 0;
    while (!queue.isEmpty() && count < MAX_OBJECTS) {
      ObjectReference object = queue.poll();
      if (!seen.add(object.uniqueID())) continue;
      count++;
      if (json.length() > 1) json.append(',');
      json.append("{\"id\":").append(object.uniqueID());
      List<Value> children = new ArrayList<Value>();
      if (object instanceof ArrayReference) {
        ArrayReference array = (ArrayReference) object;
        String name = array.referenceType().name();
        List<Value> values = array.getValues(0, Math.min(array.length(), MAX_ITEMS));
        json.append(",\"cls\":").append(quote(name)).append(",\"length\":").append(array.length())
            .append(",\"items\":[");
        for (int i = 0; i < values.size(); i++) {
          if (i > 0) json.append(',');
          json.append(describe(values.get(i)));
        }
        json.append(']');
        children.addAll(values);
      } else {
        ReferenceType type = object.referenceType();
        json.append(",\"cls\":").append(quote(type.name())).append(",\"fields\":{");
        boolean first = true;
        for (Field field : type.allFields()) {
          if (field.isStatic() || field.isSynthetic()) continue;
          Value value = object.getValue(field);
          if (!first) json.append(',');
          first = false;
          json.append(quote(field.name())).append(':').append(describe(value));
          children.add(value);
        }
        json.append('}');
      }
      json.append('}');
      for (Value child : children) {
        if (isHeapObject(child) && !seen.contains(((ObjectReference) child).uniqueID())) {
          queue.add((ObjectReference) child);
        }
      }
    }
    return json.append(']').toString();
  }

  static String describe(Value value) {
    if (value == null) return "null";
    if (isHeapObject(value)) return "{\"ref\":" + ((ObjectReference) value).uniqueID() + "}";
    if (value instanceof com.sun.jdi.BooleanValue) {
      return String.valueOf(((com.sun.jdi.BooleanValue) value).value());
    }
    if (value instanceof com.sun.jdi.CharValue) {
      return quote("'" + ((com.sun.jdi.CharValue) value).value() + "'");
    }
    if (value instanceof com.sun.jdi.FloatValue || value instanceof com.sun.jdi.DoubleValue) {
      double number = ((PrimitiveValue) value).doubleValue();
      return Double.isNaN(number) || Double.isInfinite(number) ? quote(String.valueOf(number)) : String.valueOf(number);
    }
    if (value instanceof PrimitiveValue) return String.valueOf(((PrimitiveValue) value).longValue());
    if (value instanceof StringReference) {
      String text = ((StringReference) value).value();
      return quote("\"" + (text.length() > 40 ? text.substring(0, 40) + "…" : text) + "\"");
    }
    String name = value.type().name();
    return quote(name.substring(name.lastIndexOf('.') + 1));
  }

  static void error(String kind, int line, String message) {
    out.println("{\"t\":\"error\",\"kind\":\"" + kind + "\",\"line\":" + line + ",\"message\":" + quote(message) + "}");
    out.flush();
    running = false;
    vm.exit(1);
  }

  static int sourceLine(ThreadReference thread) throws Exception {
    for (StackFrame frame : thread.frames()) {
      if (inSource(frame.location())) return frame.location().lineNumber() - 1;
    }
    return -1;
  }

  static String describeException(ObjectReference exception) {
    String name = exception.referenceType().name();
    Field field = exception.referenceType().fieldByName("detailMessage");
    if (field == null && exception.referenceType() instanceof ClassType) {
      field = ((ClassType) exception.referenceType()).fieldByName("detailMessage");
    }
    Value message = field == null ? null : exception.getValue(field);
    if (message instanceof StringReference) return name + ": " + ((StringReference) message).value();
    return name;
  }

  static String quote(String text) {
    StringBuilder json = new StringBuilder("\"");
    for (char c : text.toCharArray()) {
      if (c == '"' || c == '\\') json.append('\\').append(c);
      else if (c < 0x20) json.append(' ');
      else json.append(c);
    }
    return json.append('"').toString();
  }

  static Thread pipe(final InputStream from, final OutputStream to) {
    Thread thread = new Thread(new Runnable() {
      public void run() {
        byte[] buffer = new byte[4096];
        try {
          int n;
          while ((n = from.read(buffer)) >= 0) {
            to.write(buffer, 0, n);
            to.flush();
          }
        } catch (Exception e) {
          // Tiến trình con đã đóng luồng.
        }
      }
    });
    thread.setDaemon(true);
    thread.start();
    return thread;
  }
}
