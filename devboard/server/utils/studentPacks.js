const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const STUDENT_STARTER_PACKS = {
  dsa: {
    id: "dsa",
    name: "DSA & LeetCode Grind",
    projectName: "DSA & Interview Prep",
    projectColor: "#7c3aed",
    tasks: () => [
      {
        title: "Two Sum & HashMap Frequency Pattern",
        description:
          "Classic O(n) lookup pattern. Practice both unsorted Two Sum and Subarray Sum Equals K.",
        status: "inprogress",
        priority: "high",
        taskType: "dsa",
        pattern: "HashMap / Arrays",
        complexity: "O(n) time · O(n) space",
        problemUrl: "https://leetcode.com/problems/two-sum/",
        tags: ["dsa", "arrays", "leetcode"],
        revisionAt: daysFromNow(1),
        revisionIntervalDays: 1,
        snippets: [
          {
            language: "javascript",
            code: `function twoSum(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) return [seen.get(need), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}\nconsole.log('Result:', twoSum([2, 7, 11, 15], 9));`,
          },
          {
            language: "python",
            code: `def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n    return []\n\nprint("Python Two Sum:", two_sum([2, 7, 11, 15], 9))`,
          },
        ],
        subtasks: [
          { text: "Write O(n) HashMap solution", done: true },
          { text: "Dry-run duplicate elements edge case", done: false },
        ],
      },
      {
        title: "Longest Substring Without Repeating Characters",
        description:
          "Sliding window with last-seen index map. Revise after 3 days without peeking.",
        status: "backlog",
        priority: "high",
        taskType: "dsa",
        pattern: "Sliding Window",
        complexity: "O(n) time · O(min(m,n)) space",
        problemUrl: "https://leetcode.com/problems/longest-substring-without-repeating-characters/",
        tags: ["dsa", "sliding-window", "strings"],
        revisionAt: daysFromNow(3),
        revisionIntervalDays: 3,
        snippets: [
          {
            language: "typescript",
            code: `function lengthOfLongestSubstring(s: string): number {\n  const last = new Map<string, number>();\n  let left = 0, best = 0;\n  for (let r = 0; r < s.length; r++) {\n    if (last.has(s[r]) && (last.get(s[r]) as number) >= left) {\n      left = (last.get(s[r]) as number) + 1;\n    }\n    last.set(s[r], r);\n    best = Math.max(best, r - left + 1);\n  }\n  return best;\n}\nconsole.log('Max length:', lengthOfLongestSubstring('abcabcbb'));`,
          },
        ],
      },
      {
        title: "Binary Tree Level Order & BFS Template",
        description: "Reusable queue-based BFS template for trees & shortest-path grid questions.",
        status: "review",
        priority: "medium",
        taskType: "dsa",
        pattern: "Trees / BFS",
        complexity: "O(n) time · O(w) space",
        problemUrl: "https://leetcode.com/problems/binary-tree-level-order-traversal/",
        tags: ["dsa", "trees", "bfs"],
        revisionAt: daysFromNow(7),
        revisionIntervalDays: 7,
      },
    ],
  },

  "dbms-labs": {
    id: "dbms-labs",
    name: "Semester Labs (DBMS & Python)",
    projectName: "Semester Labs",
    projectColor: "#0284c7",
    tasks: () => [
      {
        title: "DBMS Lab 03: Student Grades SQL Queries & Aggregates",
        description:
          "Run and export SQL table creation, inserts, filtering, ORDER BY, and AVG/COUNT for Lab Record submission.",
        status: "inprogress",
        priority: "high",
        taskType: "lab",
        pattern: "DBMS Lab",
        dueDate: daysFromNow(2),
        tags: ["lab", "dbms", "sql"],
        snippets: [
          {
            language: "sql",
            code: `CREATE TABLE students (id INT, name TEXT, cgpa REAL, branch TEXT);\nINSERT INTO students VALUES (1, 'Aarav', 8.9, 'CSE');\nINSERT INTO students VALUES (2, 'Diya', 9.4, 'CSE');\nINSERT INTO students VALUES (3, 'Kabir', 7.8, 'ECE');\nSELECT name, cgpa, branch FROM students WHERE cgpa >= 8.0 ORDER BY cgpa DESC;
SELECT COUNT(id) AS total_students FROM students;
SELECT AVG(cgpa) AS avg_cgpa FROM students;`,
          },
        ],
        subtasks: [
          { text: "Run query in SnippetRunner and capture output", done: false },
          { text: "Export Lab Record PDF from Campus Hub", done: false },
        ],
      },
      {
        title: "DAA / Python Lab: Merge Sort & Recursion Benchmark",
        description:
          "Implement divide-and-conquer Merge Sort in Python and verify sorted output in-browser.",
        status: "backlog",
        priority: "medium",
        taskType: "lab",
        pattern: "DAA / Python Lab",
        dueDate: daysFromNow(5),
        tags: ["lab", "python", "algorithms"],
        snippets: [
          {
            language: "python",
            code: `def merge_sort(arr):\n    if len(arr) <= 1:\n        return arr\n    mid = len(arr) // 2\n    left = merge_sort(arr[:mid])\n    right = merge_sort(arr[mid:])\n    res, i, j = [], 0, 0\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]:\n            res.append(left[i]); i += 1\n        else:\n            res.append(right[j]); j += 1\n    return res + left[i:] + right[j:]\n\nprint("Sorted:", merge_sort([38, 27, 43, 3, 9, 82, 10]))`,
          },
        ],
      },
    ],
  },

  hackathon: {
    id: "hackathon",
    name: "Mini-Project & Hackathon Squad",
    projectName: "Mini-Project Squad",
    projectColor: "#059669",
    tasks: () => [
      {
        title: "Define MVP Problem Statement & API Contract",
        description:
          "Lock core 3 endpoints, auth flow, and share workspace invite link with your 4 teammates.",
        status: "inprogress",
        priority: "high",
        taskType: "general",
        pattern: "Architecture",
        dueDate: daysFromNow(1),
        tags: ["mini-project", "backend", "api"],
        subtasks: [
          { text: "Share team workspace invite link", done: false },
          { text: "Freeze database schema & API routes", done: false },
        ],
      },
      {
        title: "Build Responsive Frontend Demo Flow",
        description: "Polish hero flow, empty states, and live data integration before demo day.",
        status: "backlog",
        priority: "high",
        taskType: "general",
        pattern: "Frontend",
        dueDate: daysFromNow(3),
        tags: ["mini-project", "frontend"],
      },
      {
        title: "Prepare Viva / Demo Deck & Live Deployment",
        description: "Deploy client + backend, test end-to-end, and finalize 6-slide presentation.",
        status: "backlog",
        priority: "medium",
        taskType: "exam",
        pattern: "Viva & Demo",
        dueDate: daysFromNow(6),
        tags: ["viva", "presentation", "deploy"],
      },
    ],
  },

  placement: {
    id: "placement",
    name: "Placement & Core CS Prep",
    projectName: "Placement Prep",
    projectColor: "#e11d48",
    tasks: () => [
      {
        title: "Core CS Revision: OS Deadlocks, Indexing & TCP/UDP",
        description:
          "Quick interview revision checklist for B+ Trees, ACID transactions, Mutex vs Semaphore, and HTTP/3.",
        status: "inprogress",
        priority: "high",
        taskType: "exam",
        pattern: "Core CS (OS/DBMS/CN)",
        dueDate: daysFromNow(4),
        tags: ["placement", "core-cs", "interview"],
        subtasks: [
          { text: "Review DBMS Normalization (1NF -> BCNF)", done: false },
          { text: "Review Virtual Memory & Paging", done: false },
          { text: "Review TCP 3-way handshake & Congestion Control", done: false },
        ],
      },
      {
        title: "Update Resume & DevBoard Proof-of-Work Link",
        description:
          "Fill College, Branch, Skills, GitHub & LeetCode in Profile, then enable your public Proof-of-Work link.",
        status: "backlog",
        priority: "high",
        taskType: "general",
        pattern: "Resume & Portfolio",
        dueDate: daysFromNow(2),
        tags: ["placement", "resume", "portfolio"],
      },
    ],
  },
};

module.exports = { STUDENT_STARTER_PACKS };
