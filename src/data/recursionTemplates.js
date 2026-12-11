// Code mẫu cho sandbox Recursion (đệ quy): sinh viên tự viết hàm đệ quy và gọi nó trong main; bên trái vẽ
// cây các lời gọi hàm. Mỗi mẫu có đủ Python / C++ / Java.

const blank = {
  python: `# Viết hàm đệ quy của bạn ở đây, rồi gọi nó trong main.


def main():
    pass


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

// Viết hàm đệ quy của bạn ở đây, rồi gọi nó trong main.


int main() {
    return 0;
}
`,
  java: `public class Main {
    // Viết hàm đệ quy của bạn ở đây (static), rồi gọi nó trong main.


    public static void main(String[] args) {
    }
}
`,
}

const factorial = {
  python: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)


def main():
    result = factorial(4)
    print(result)


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

int factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main() {
    int result = factorial(4);
    cout << result << endl;
    return 0;
}
`,
  java: `public class Main {
    static int factorial(int n) {
        if (n <= 1) {
            return 1;
        }
        return n * factorial(n - 1);
    }

    public static void main(String[] args) {
        int result = factorial(4);
        System.out.println(result);
    }
}
`,
}

const fibonacci = {
  python: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)


def main():
    result = fib(5)
    print(result)


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

int fib(int n) {
    if (n <= 1) {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}

int main() {
    int result = fib(5);
    cout << result << endl;
    return 0;
}
`,
  java: `public class Main {
    static int fib(int n) {
        if (n <= 1) {
            return n;
        }
        return fib(n - 1) + fib(n - 2);
    }

    public static void main(String[] args) {
        int result = fib(5);
        System.out.println(result);
    }
}
`,
}

const hanoi = {
  python: `def hanoi(n, source, target, helper):
    if n == 0:
        return
    hanoi(n - 1, source, helper, target)
    print("Disk", n, ":", source, "->", target)
    hanoi(n - 1, helper, target, source)


def main():
    hanoi(3, "A", "C", "B")


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

void hanoi(int n, char source, char target, char helper) {
    if (n == 0) {
        return;
    }
    hanoi(n - 1, source, helper, target);
    cout << "Disk " << n << " : " << source << " -> " << target << endl;
    hanoi(n - 1, helper, target, source);
}

int main() {
    hanoi(3, 'A', 'C', 'B');
    return 0;
}
`,
  java: `public class Main {
    static void hanoi(int n, char source, char target, char helper) {
        if (n == 0) {
            return;
        }
        hanoi(n - 1, source, helper, target);
        System.out.println("Disk " + n + " : " + source + " -> " + target);
        hanoi(n - 1, helper, target, source);
    }

    public static void main(String[] args) {
        hanoi(3, 'A', 'C', 'B');
    }
}
`,
}

export const RECURSION_TEMPLATES = [
  { id: 'blank', label: 'Khung trống (chỉ có main)', code: blank },
  { id: 'factorial', label: 'Ví dụ: Giai thừa (factorial)', code: factorial },
  { id: 'fibonacci', label: 'Ví dụ: Fibonacci', code: fibonacci },
  { id: 'hanoi', label: 'Ví dụ: Tháp Hà Nội', code: hanoi },
]

// Output mong đợi của từng ví dụ (dùng trong selftest).
export const RECURSION_EXPECTED_OUTPUT = {
  factorial: '24',
  fibonacci: '5',
  hanoi: 'Disk 1 : A -> C',
}
