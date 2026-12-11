// Code mẫu cho các sandbox cấu trúc dữ liệu (Singly / Doubly / Circular Linked List) và Recursion
// (code mẫu đệ quy nằm ở recursionTemplates.js). Sinh viên tự viết cả
// chương trình: class Node, class danh sách, các hàm thao tác và hàm main gọi chúng.
// Tên file theo ngôn ngữ: main.py / main.cpp / Main.java.
import { RECURSION_TEMPLATES } from './recursionTemplates.js'
import {
  circularTailBlank,
  circularTailExample,
  circularTailOnlyBlank,
  circularTailOnlyExample,
  doublyNoTailExample,
  doublyTailBlank,
  doublyTailOnlyBlank,
  doublyTailOnlyExample,
  singlyTailBlank,
  singlyTailExample,
} from './pointerTemplates.js'

export const SANDBOX_FILE_NAMES = { python: 'main.py', cpp: 'main.cpp', java: 'Main.java' }

// ---------- Singly Linked List ----------
const singlyExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


class SinglyLinkedList:
    def __init__(self):
        self.head = None

    def insert_at_head(self, val):
        new_node = Node(val)
        new_node.next = self.head
        self.head = new_node

    # Viết thêm các hàm của bạn ở đây: insert_at_tail, delete_at_head, reverse...


def main():
    ll = SinglyLinkedList()
    ll.insert_at_head(3)
    ll.insert_at_head(1)
    ll.insert_at_head(4)


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

struct Node {
    int val;
    Node* next;

    Node(int val) {
        this->val = val;
        this->next = nullptr;
    }
};

class SinglyLinkedList {
public:
    Node* head = nullptr;

    void insertAtHead(int val) {
        Node* newNode = new Node(val);
        newNode->next = head;
        head = newNode;
    }

    // Viết thêm các hàm của bạn ở đây: insertAtTail, deleteAtHead, reverse...
};

int main() {
    SinglyLinkedList list;
    list.insertAtHead(3);
    list.insertAtHead(1);
    list.insertAtHead(4);
    return 0;
}
`,
  java: `class Node {
    int val;
    Node next;

    Node(int val) {
        this.val = val;
        this.next = null;
    }
}

class SinglyLinkedList {
    Node head;

    void insertAtHead(int val) {
        Node newNode = new Node(val);
        newNode.next = head;
        head = newNode;
    }

    // Viết thêm các hàm của bạn ở đây: insertAtTail, deleteAtHead, reverse...
}

public class Main {
    public static void main(String[] args) {
        SinglyLinkedList list = new SinglyLinkedList();
        list.insertAtHead(3);
        list.insertAtHead(1);
        list.insertAtHead(4);
    }
}
`,
}

const singlyBlank = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


def main():
    # Tự tạo class danh sách, các hàm và gọi chúng ở đây
    pass


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

struct Node {
    int val;
    Node* next;

    Node(int val) {
        this->val = val;
        this->next = nullptr;
    }
};

int main() {
    // Tự tạo class danh sách, các hàm và gọi chúng ở đây
    return 0;
}
`,
  java: `class Node {
    int val;
    Node next;

    Node(int val) {
        this.val = val;
        this.next = null;
    }
}

public class Main {
    public static void main(String[] args) {
        // Tự tạo class danh sách, các hàm và gọi chúng ở đây
    }
}
`,
}

// ---------- Doubly Linked List ----------
const doublyExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.prev = None
        self.next = None


class DoublyLinkedList:
    def __init__(self):
        self.head = None
        self.tail = None

    def insert_at_head(self, val):
        new_node = Node(val)
        if self.head is None:
            self.head = new_node
            self.tail = new_node
            return
        new_node.next = self.head
        self.head.prev = new_node
        self.head = new_node

    def insert_at_tail(self, val):
        new_node = Node(val)
        if self.tail is None:
            self.head = new_node
            self.tail = new_node
            return
        new_node.prev = self.tail
        self.tail.next = new_node
        self.tail = new_node

    # Viết thêm các hàm của bạn ở đây: delete_at_head, delete_at_tail, print_backward...


def main():
    dll = DoublyLinkedList()
    dll.insert_at_tail(3)
    dll.insert_at_tail(1)
    dll.insert_at_head(4)


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

struct Node {
    int val;
    Node* prev;
    Node* next;

    Node(int val) {
        this->val = val;
        this->prev = nullptr;
        this->next = nullptr;
    }
};

class DoublyLinkedList {
public:
    Node* head = nullptr;
    Node* tail = nullptr;

    void insertAtHead(int val) {
        Node* newNode = new Node(val);
        if (head == nullptr) {
            head = newNode;
            tail = newNode;
            return;
        }
        newNode->next = head;
        head->prev = newNode;
        head = newNode;
    }

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        if (tail == nullptr) {
            head = newNode;
            tail = newNode;
            return;
        }
        newNode->prev = tail;
        tail->next = newNode;
        tail = newNode;
    }

    // Viết thêm các hàm của bạn ở đây: deleteAtHead, deleteAtTail, printBackward...
};

int main() {
    DoublyLinkedList list;
    list.insertAtTail(3);
    list.insertAtTail(1);
    list.insertAtHead(4);
    return 0;
}
`,
  java: `class Node {
    int val;
    Node prev;
    Node next;

    Node(int val) {
        this.val = val;
        this.prev = null;
        this.next = null;
    }
}

class DoublyLinkedList {
    Node head;
    Node tail;

    void insertAtHead(int val) {
        Node newNode = new Node(val);
        if (head == null) {
            head = newNode;
            tail = newNode;
            return;
        }
        newNode.next = head;
        head.prev = newNode;
        head = newNode;
    }

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        if (tail == null) {
            head = newNode;
            tail = newNode;
            return;
        }
        newNode.prev = tail;
        tail.next = newNode;
        tail = newNode;
    }

    // Viết thêm các hàm của bạn ở đây: deleteAtHead, deleteAtTail, printBackward...
}

public class Main {
    public static void main(String[] args) {
        DoublyLinkedList list = new DoublyLinkedList();
        list.insertAtTail(3);
        list.insertAtTail(1);
        list.insertAtHead(4);
    }
}
`,
}

const doublyBlank = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.prev = None
        self.next = None


def main():
    # Tự tạo class danh sách, các hàm và gọi chúng ở đây
    pass


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

struct Node {
    int val;
    Node* prev;
    Node* next;

    Node(int val) {
        this->val = val;
        this->prev = nullptr;
        this->next = nullptr;
    }
};

int main() {
    // Tự tạo class danh sách, các hàm và gọi chúng ở đây
    return 0;
}
`,
  java: `class Node {
    int val;
    Node prev;
    Node next;

    Node(int val) {
        this.val = val;
        this.prev = null;
        this.next = null;
    }
}

public class Main {
    public static void main(String[] args) {
        // Tự tạo class danh sách, các hàm và gọi chúng ở đây
    }
}
`,
}

// ---------- Circular Linked List ----------
const circularExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


class CircularLinkedList:
    def __init__(self):
        self.head = None

    def insert_at_tail(self, val):
        new_node = Node(val)
        if self.head is None:
            new_node.next = new_node  # một node duy nhất: tự trỏ vào chính nó
            self.head = new_node
            return
        cur = self.head
        while cur.next is not self.head:
            cur = cur.next
        cur.next = new_node
        new_node.next = self.head

    # Viết thêm các hàm của bạn ở đây: insert_at_head, delete_at_head, print_list...


def main():
    cll = CircularLinkedList()
    cll.insert_at_tail(3)
    cll.insert_at_tail(1)
    cll.insert_at_tail(4)


if __name__ == "__main__":
    main()
`,
  cpp: `#include <iostream>
using namespace std;

struct Node {
    int val;
    Node* next;

    Node(int val) {
        this->val = val;
        this->next = nullptr;
    }
};

class CircularLinkedList {
public:
    Node* head = nullptr;

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        if (head == nullptr) {
            newNode->next = newNode; // một node duy nhất: tự trỏ vào chính nó
            head = newNode;
            return;
        }
        Node* cur = head;
        while (cur->next != head) {
            cur = cur->next;
        }
        cur->next = newNode;
        newNode->next = head;
    }

    // Viết thêm các hàm của bạn ở đây: insertAtHead, deleteAtHead, printList...
};

int main() {
    CircularLinkedList list;
    list.insertAtTail(3);
    list.insertAtTail(1);
    list.insertAtTail(4);
    return 0;
}
`,
  java: `class Node {
    int val;
    Node next;

    Node(int val) {
        this.val = val;
        this.next = null;
    }
}

class CircularLinkedList {
    Node head;

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        if (head == null) {
            newNode.next = newNode; // một node duy nhất: tự trỏ vào chính nó
            head = newNode;
            return;
        }
        Node cur = head;
        while (cur.next != head) {
            cur = cur.next;
        }
        cur.next = newNode;
        newNode.next = head;
    }

    // Viết thêm các hàm của bạn ở đây: insertAtHead, deleteAtHead, printList...
}

public class Main {
    public static void main(String[] args) {
        CircularLinkedList list = new CircularLinkedList();
        list.insertAtTail(3);
        list.insertAtTail(1);
        list.insertAtTail(4);
    }
}
`,
}

// Khung trống của Circular Linked List giống Singly (Node chỉ có next); khác ở chỗ node cuối trỏ về head.
const circularBlank = singlyBlank

// Code mẫu theo từng cấu trúc (id trùng với id trong src/algorithms/index.js). Mẫu đầu tiên là khung trống,
// cũng là code mặc định khi mở IDE; muốn xem code mẫu thì chọn trong ô "Code mẫu…".
// Danh sách liên kết: mỗi mẫu có các biến thể theo con trỏ của class danh sách, chọn bằng hai ô "head" / "tail":
// `variants` = { head: chỉ có head, tail: chỉ có tail, both: có cả hai } (thiếu khóa = cấu trúc không cho phép
// kiểu đó, vd. Singly không thể chỉ có tail); `labels` là tên mẫu theo biến thể (nếu khác `label`).
// Mẫu không có `variants` (Recursion) chỉ có `code`.
const BLANK_LABEL = 'Khung trống (chỉ có Node + main)'
const BLANK_LABELS = {
  both: 'Khung trống (Node + class có head, tail)',
  tail: 'Khung trống (Node + class có tail)',
}
export const SANDBOX_TEMPLATES = {
  singlyLinkedList: [
    { id: 'blank', label: BLANK_LABEL, labels: BLANK_LABELS, variants: { head: singlyBlank, both: singlyTailBlank } },
    {
      id: 'example',
      label: 'Ví dụ: Insert at Head',
      labels: { both: 'Ví dụ: Insert at Head / Tail' },
      variants: { head: singlyExample, both: singlyTailExample },
    },
  ],
  doublyLinkedList: [
    {
      id: 'blank',
      label: BLANK_LABEL,
      labels: BLANK_LABELS,
      variants: { head: doublyBlank, tail: doublyTailOnlyBlank, both: doublyTailBlank },
    },
    {
      id: 'example',
      label: 'Ví dụ: Insert at Head / Tail',
      variants: { head: doublyNoTailExample, tail: doublyTailOnlyExample, both: doublyExample },
    },
  ],
  circularLinkedList: [
    {
      id: 'blank',
      label: BLANK_LABEL,
      labels: BLANK_LABELS,
      variants: { head: circularBlank, tail: circularTailOnlyBlank, both: circularTailBlank },
    },
    {
      id: 'example',
      label: 'Ví dụ: Insert at Tail',
      variants: { head: circularExample, tail: circularTailOnlyExample, both: circularTailExample },
    },
  ],
  recursion: RECURSION_TEMPLATES,
}

// Biến thể theo hai ô head / tail.
export const pointerKey = ({ head, tail }) => (head && tail ? 'both' : tail ? 'tail' : 'head')
const POINTER_DEFAULT = {
  singlyLinkedList: { head: true, tail: false },
  doublyLinkedList: { head: true, tail: true },
  circularLinkedList: { head: true, tail: false },
}
export const getPointerDefault = (structureId) => POINTER_DEFAULT[structureId] ?? { head: true, tail: false }

export const getSandboxTemplates = (structureId) => SANDBOX_TEMPLATES[structureId] ?? SANDBOX_TEMPLATES.singlyLinkedList

// Code và tên của một mẫu theo con trỏ đang chọn.
export const templateCode = (template, pointers) => template.variants?.[pointerKey(pointers)] ?? template.code
export const templateLabel = (template, pointers) => template.labels?.[pointerKey(pointers)] ?? template.label

export const defaultSandboxCode = (structureId) => ({
  ...templateCode(getSandboxTemplates(structureId)[0], getPointerDefault(structureId)),
})
