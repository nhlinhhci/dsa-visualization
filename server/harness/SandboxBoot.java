import java.io.FileOutputStream;
import java.io.PrintStream;

/**
 * Sandbox Java: chuyển System.out vào file (không đệm, để SandboxTracer biết chương trình đã in bao nhiêu
 * ở mỗi step) rồi gọi Main.main của sinh viên. argv: <file output>
 */
public class SandboxBoot {
  public static void main(String[] args) throws Exception {
    System.setOut(new PrintStream(new FileOutputStream(args[0]), true, "UTF-8"));
    Main.main(new String[0]);
    System.out.flush();
  }
}
