// Sandbox C++: chuyển stdout của chương trình vào file dsa_output.txt (không đệm) trước khi main chạy,
// để cpp_sandbox.py biết chương trình đã in bao nhiêu ở mỗi step (stdout của tiến trình lẫn thông báo của gdb).
#include <cstdio>
#include <iostream>

namespace {
struct DsaRedirectOutput {
  DsaRedirectOutput() {
    if (std::freopen("dsa_output.txt", "w", stdout)) std::setvbuf(stdout, nullptr, _IONBF, 0);
  }
} dsaRedirectOutput;
}  // namespace
