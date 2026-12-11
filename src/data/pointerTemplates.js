// Các biến thể theo con trỏ của code mẫu sandbox danh sách liên kết (bật / tắt bằng hai ô "head" và "tail").
// sandboxTemplates.js chứa bản mặc định: Singly và Circular chỉ có head, Doubly có cả head và tail. File này chứa
// các bản còn lại, cùng main để kết quả giống nhau:
//   - Singly có tail:   insert_at_tail O(1) bằng tail;      tail 1, tail 3, head 4  -> 4 -> 1 -> 3
//   - Doubly không tail: insert_at_tail phải đi từ head;     tail 3, tail 1, head 4  -> 4 <-> 3 <-> 1
//   - Circular có tail: tail.next luôn là head, chèn cuối O(1); tail 3, 1, 4         -> 3 -> 1 -> 4 -> (head)
//   - Doubly chỉ có tail: insert_at_head đi ngược theo prev tới node đầu
//   - Circular chỉ có tail: head chính là tail.next (cách cài đặt kinh điển)
// Singly không có bản chỉ có tail: từ tail không đi tới được các node phía trước.
// Khung trống khi có tail có sẵn class danh sách với các field con trỏ đang bật.

// ---------- Singly Linked List có tail ----------
export const singlyTailExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


class SinglyLinkedList:
    def __init__(self):
        self.head = None
        self.tail = None

    def insert_at_head(self, val):
        new_node = Node(val)
        new_node.next = self.head
        self.head = new_node
        if self.tail is None:
            self.tail = new_node

    def insert_at_tail(self, val):
        new_node = Node(val)
        if self.tail is None:
            self.head = new_node
            self.tail = new_node
            return
        self.tail.next = new_node
        self.tail = new_node

    # Viết thêm các hàm của bạn ở đây: delete_at_head, delete_at_tail, reverse...


def main():
    ll = SinglyLinkedList()
    ll.insert_at_tail(1)
    ll.insert_at_tail(3)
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
    Node* tail = nullptr;

    void insertAtHead(int val) {
        Node* newNode = new Node(val);
        newNode->next = head;
        head = newNode;
        if (tail == nullptr) {
            tail = newNode;
        }
    }

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        if (tail == nullptr) {
            head = newNode;
            tail = newNode;
            return;
        }
        tail->next = newNode;
        tail = newNode;
    }

    // Viết thêm các hàm của bạn ở đây: deleteAtHead, deleteAtTail, reverse...
};

int main() {
    SinglyLinkedList list;
    list.insertAtTail(1);
    list.insertAtTail(3);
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
    Node tail;

    void insertAtHead(int val) {
        Node newNode = new Node(val);
        newNode.next = head;
        head = newNode;
        if (tail == null) {
            tail = newNode;
        }
    }

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        if (tail == null) {
            head = newNode;
            tail = newNode;
            return;
        }
        tail.next = newNode;
        tail = newNode;
    }

    // Viết thêm các hàm của bạn ở đây: deleteAtHead, deleteAtTail, reverse...
}

public class Main {
    public static void main(String[] args) {
        SinglyLinkedList list = new SinglyLinkedList();
        list.insertAtTail(1);
        list.insertAtTail(3);
        list.insertAtHead(4);
    }
}
`,
}

// ---------- Doubly Linked List không có tail ----------
export const doublyNoTailExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.prev = None
        self.next = None


class DoublyLinkedList:
    def __init__(self):
        self.head = None

    def insert_at_head(self, val):
        new_node = Node(val)
        new_node.next = self.head
        if self.head is not None:
            self.head.prev = new_node
        self.head = new_node

    def insert_at_tail(self, val):
        new_node = Node(val)
        if self.head is None:
            self.head = new_node
            return
        cur = self.head
        while cur.next is not None:
            cur = cur.next
        cur.next = new_node
        new_node.prev = cur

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

    void insertAtHead(int val) {
        Node* newNode = new Node(val);
        newNode->next = head;
        if (head != nullptr) {
            head->prev = newNode;
        }
        head = newNode;
    }

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        if (head == nullptr) {
            head = newNode;
            return;
        }
        Node* cur = head;
        while (cur->next != nullptr) {
            cur = cur->next;
        }
        cur->next = newNode;
        newNode->prev = cur;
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

    void insertAtHead(int val) {
        Node newNode = new Node(val);
        newNode.next = head;
        if (head != null) {
            head.prev = newNode;
        }
        head = newNode;
    }

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        if (head == null) {
            head = newNode;
            return;
        }
        Node cur = head;
        while (cur.next != null) {
            cur = cur.next;
        }
        cur.next = newNode;
        newNode.prev = cur;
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

// ---------- Circular Linked List có tail ----------
export const circularTailExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


class CircularLinkedList:
    def __init__(self):
        self.head = None
        self.tail = None

    def insert_at_tail(self, val):
        new_node = Node(val)
        if self.tail is None:
            new_node.next = new_node  # một node duy nhất: tự trỏ vào chính nó
            self.head = new_node
            self.tail = new_node
            return
        new_node.next = self.head
        self.tail.next = new_node
        self.tail = new_node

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
    Node* tail = nullptr;

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        if (tail == nullptr) {
            newNode->next = newNode; // một node duy nhất: tự trỏ vào chính nó
            head = newNode;
            tail = newNode;
            return;
        }
        newNode->next = head;
        tail->next = newNode;
        tail = newNode;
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
    Node tail;

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        if (tail == null) {
            newNode.next = newNode; // một node duy nhất: tự trỏ vào chính nó
            head = newNode;
            tail = newNode;
            return;
        }
        newNode.next = head;
        tail.next = newNode;
        tail = newNode;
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

// ---------- Doubly Linked List chỉ có tail ----------
export const doublyTailOnlyExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.prev = None
        self.next = None


class DoublyLinkedList:
    def __init__(self):
        self.tail = None

    def insert_at_head(self, val):
        new_node = Node(val)
        if self.tail is None:
            self.tail = new_node
            return
        cur = self.tail
        while cur.prev is not None:
            cur = cur.prev
        cur.prev = new_node
        new_node.next = cur

    def insert_at_tail(self, val):
        new_node = Node(val)
        new_node.prev = self.tail
        if self.tail is not None:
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
    Node* tail = nullptr;

    void insertAtHead(int val) {
        Node* newNode = new Node(val);
        if (tail == nullptr) {
            tail = newNode;
            return;
        }
        Node* cur = tail;
        while (cur->prev != nullptr) {
            cur = cur->prev;
        }
        cur->prev = newNode;
        newNode->next = cur;
    }

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        newNode->prev = tail;
        if (tail != nullptr) {
            tail->next = newNode;
        }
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
    Node tail;

    void insertAtHead(int val) {
        Node newNode = new Node(val);
        if (tail == null) {
            tail = newNode;
            return;
        }
        Node cur = tail;
        while (cur.prev != null) {
            cur = cur.prev;
        }
        cur.prev = newNode;
        newNode.next = cur;
    }

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        newNode.prev = tail;
        if (tail != null) {
            tail.next = newNode;
        }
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

// ---------- Circular Linked List chỉ có tail (head = tail.next) ----------
export const circularTailOnlyExample = {
  python: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None


class CircularLinkedList:
    def __init__(self):
        self.tail = None  # node đầu chính là self.tail.next

    def insert_at_tail(self, val):
        new_node = Node(val)
        if self.tail is None:
            new_node.next = new_node  # một node duy nhất: tự trỏ vào chính nó
            self.tail = new_node
            return
        new_node.next = self.tail.next
        self.tail.next = new_node
        self.tail = new_node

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
    Node* tail = nullptr; // node đầu chính là tail->next

    void insertAtTail(int val) {
        Node* newNode = new Node(val);
        if (tail == nullptr) {
            newNode->next = newNode; // một node duy nhất: tự trỏ vào chính nó
            tail = newNode;
            return;
        }
        newNode->next = tail->next;
        tail->next = newNode;
        tail = newNode;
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
    Node tail; // node đầu chính là tail.next

    void insertAtTail(int val) {
        Node newNode = new Node(val);
        if (tail == null) {
            newNode.next = newNode; // một node duy nhất: tự trỏ vào chính nó
            tail = newNode;
            return;
        }
        newNode.next = tail.next;
        tail.next = newNode;
        tail = newNode;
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

// ---------- Khung trống có class danh sách ----------
// `doubly`: Node có thêm prev; `fields`: các con trỏ của class danh sách (vd. ['head', 'tail'] hoặc ['tail']).
function blankWithList(className, doubly, fields) {
  const pyPrev = doubly ? '\n        self.prev = None' : ''
  const cppPrevField = doubly ? '\n    Node* prev;' : ''
  const cppPrevInit = doubly ? '\n        this->prev = nullptr;' : ''
  const javaPrevField = doubly ? '\n    Node prev;' : ''
  const javaPrevInit = doubly ? '\n        this.prev = null;' : ''
  const pyFields = fields.map((name) => `        self.${name} = None`).join('\n')
  const cppFields = fields.map((name) => `    Node* ${name} = nullptr;`).join('\n')
  const javaFields = fields.map((name) => `    Node ${name};`).join('\n')
  const hint = `Viết các hàm của bạn ở đây (nhớ cập nhật ${fields.join(' và ')})`
  return {
    python: `class Node:
    def __init__(self, val):
        self.val = val${pyPrev}
        self.next = None


class ${className}:
    def __init__(self):
${pyFields}

    # ${hint}


def main():
    # Tạo danh sách và gọi các hàm ở đây
    pass


if __name__ == "__main__":
    main()
`,
    cpp: `#include <iostream>
using namespace std;

struct Node {
    int val;${cppPrevField}
    Node* next;

    Node(int val) {
        this->val = val;${cppPrevInit}
        this->next = nullptr;
    }
};

class ${className} {
public:
${cppFields}

    // ${hint}
};

int main() {
    // Tạo danh sách và gọi các hàm ở đây
    return 0;
}
`,
    java: `class Node {
    int val;${javaPrevField}
    Node next;

    Node(int val) {
        this.val = val;${javaPrevInit}
        this.next = null;
    }
}

class ${className} {
${javaFields}

    // ${hint}
}

public class Main {
    public static void main(String[] args) {
        // Tạo danh sách và gọi các hàm ở đây
    }
}
`,
  }
}

export const singlyTailBlank = blankWithList('SinglyLinkedList', false, ['head', 'tail'])
export const doublyTailBlank = blankWithList('DoublyLinkedList', true, ['head', 'tail'])
export const circularTailBlank = blankWithList('CircularLinkedList', false, ['head', 'tail'])
export const doublyTailOnlyBlank = blankWithList('DoublyLinkedList', true, ['tail'])
export const circularTailOnlyBlank = blankWithList('CircularLinkedList', false, ['tail'])
