"""Curated interview problem bank & demo historical sessions."""

PROBLEMS = [
    {
        "id": "two-sum-stream",
        "slug": "two-sum-stream",
        "title": "Two Sum & Complement Lookup",
        "track": "Algorithms",
        "difficulty": "Easy",
        "acceptance_rate": 68.4,
        "estimated_minutes": 20,
        "tags": ["Hash Map", "Arrays", "Time-Space Tradeoff"],
        "companies": ["Google", "Meta", "Amazon", "Stripe"],
        "expected_time_complexity": "O(n)",
        "expected_space_complexity": "O(n)",
        "entry_function": "two_sum",
        "description": (
            "Given an integer array `nums` and an integer `target`, return the indices of the "
            "two distinct elements such that they add up to `target`.\n\n"
            "Assume each input has exactly one valid solution, and you may not use the same "
            "element twice. Discuss how your solution handles duplicate values, negative numbers, "
            "and very large inputs."
        ),
        "constraints": [
            "2 <= len(nums) <= 10^5",
            "-10^9 <= nums[i] <= 10^9",
            "Only one valid answer exists.",
            "Target O(n) time complexity.",
        ],
        "examples": [
            {"input": "nums = [2, 7, 11, 15], target = 9", "output": "[0, 1]", "explanation": "nums[0] + nums[1] == 9"},
            {"input": "nums = [3, 2, 4], target = 6", "output": "[1, 2]", "explanation": "nums[1] + nums[2] == 6"},
            {"input": "nums = [3, 3], target = 6", "output": "[0, 1]", "explanation": "Handles duplicate values safely"},
        ],
        "hints": [
            "A brute-force double loop is O(n^2). What data structure gives O(1) complement lookup?",
            "Store each seen value mapped to its index *after* checking if `target - num` is already in the map.",
            "This guarantees you never reuse the same element even when `target == 2 * num`.",
        ],
        "starter_code": {
            "python": (
                "def two_sum(nums: list[int], target: int) -> list[int]:\n"
                "    # TODO: Achieve O(n) time and O(n) space\n"
                "    for i in range(len(nums)):\n"
                "        for j in range(i + 1, len(nums)):\n"
                "            if nums[i] + nums[j] == target:\n"
                "                return [i, j]\n"
                "    return []\n"
            ),
            "javascript": (
                "function twoSum(nums, target) {\n"
                "  const seen = new Map();\n"
                "  for (let i = 0; i < nums.length; i++) {\n"
                "    const need = target - nums[i];\n"
                "    if (seen.has(need)) return [seen.get(need), i];\n"
                "    seen.set(nums[i], i);\n"
                "  }\n"
                "  return [];\n"
                "}\n"
            ),
            "typescript": (
                "export function twoSum(nums: number[], target: number): number[] {\n"
                "  const seen = new Map<number, number>();\n"
                "  for (let i = 0; i < nums.length; i++) {\n"
                "    const complement = target - nums[i];\n"
                "    if (seen.has(complement)) return [seen.get(complement)!, i];\n"
                "    seen.set(nums[i], i);\n"
                "  }\n"
                "  return [];\n"
                "}\n"
            ),
        },
        "test_cases": [
            {"args": [[2, 7, 11, 15], 9], "expected": [0, 1]},
            {"args": [[3, 2, 4], 6], "expected": [1, 2]},
            {"args": [[3, 3], 6], "expected": [0, 1]},
            {"args": [[-1, -2, -3, -4, -5], -8], "expected": [2, 4]},
        ],
    },
    {
        "id": "valid-parentheses",
        "slug": "valid-parentheses",
        "title": "Balanced Brackets Validator",
        "track": "Algorithms",
        "difficulty": "Easy",
        "acceptance_rate": 61.2,
        "estimated_minutes": 20,
        "tags": ["Stack", "Strings", "Parsing"],
        "companies": ["Amazon", "Microsoft", "Bloomberg", "Atlassian"],
        "expected_time_complexity": "O(n)",
        "expected_space_complexity": "O(n)",
        "entry_function": "is_valid",
        "description": (
            "Given a string `s` containing only the characters `'('`, `')'`, `'{'`, `'}'`, `'['`, and `']'`, "
            "determine whether the input string is valid.\n\n"
            "A string is valid if open brackets are closed by the same type of brackets, closed in the "
            "correct order, and every close bracket has a corresponding open bracket."
        ),
        "constraints": [
            "1 <= len(s) <= 10^4",
            "s consists of parentheses only '()[]{}'.",
            "Consider odd-length strings and unclosed openers at the end.",
        ],
        "examples": [
            {"input": 's = "()[]{}"', "output": "True", "explanation": "All pairs match in order"},
            {"input": 's = "(]"', "output": "False", "explanation": "Mismatched bracket type"},
            {"input": 's = "({[]})"', "output": "True", "explanation": "Properly nested brackets"},
        ],
        "hints": [
            "An odd-length string can never be valid—early return False.",
            "Use a stack (LIFO) to track expected closing brackets or open brackets.",
            "At the end, verify the stack is completely empty.",
        ],
        "starter_code": {
            "python": (
                "def is_valid(s: str) -> bool:\n"
                "    pairs = {')': '(', ']': '[', '}': '{'}\n"
                "    stack = []\n"
                "    # Complete the bracket matching logic\n"
                "    return len(stack) == 0\n"
            ),
            "javascript": (
                "function isValid(s) {\n"
                "  const pairs = { ')': '(', ']': '[', '}': '{' };\n"
                "  const stack = [];\n"
                "  for (const ch of s) {\n"
                "    if (ch in pairs) {\n"
                "      if (stack.pop() !== pairs[ch]) return false;\n"
                "    } else {\n"
                "      stack.push(ch);\n"
                "    }\n"
                "  }\n"
                "  return stack.length === 0;\n"
                "}\n"
            ),
            "typescript": (
                "export function isValid(s: string): boolean {\n"
                "  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };\n"
                "  const stack: string[] = [];\n"
                "  for (const ch of s) {\n"
                "    if (ch in pairs) {\n"
                "      if (stack.pop() !== pairs[ch]) return false;\n"
                "    } else {\n"
                "      stack.push(ch);\n"
                "    }\n"
                "  }\n"
                "  return stack.length === 0;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {"args": ["()"], "expected": True},
            {"args": ["()[]{}"], "expected": True},
            {"args": ["(]"], "expected": False},
            {"args": ["({[]})"], "expected": True},
            {"args": ["((("], "expected": False},
        ],
    },
    {
        "id": "rate-limiter-sliding-window",
        "slug": "rate-limiter-sliding-window",
        "title": "API Sliding-Window Rate Limiter",
        "track": "Backend API",
        "difficulty": "Medium",
        "acceptance_rate": 46.8,
        "estimated_minutes": 35,
        "tags": ["FastAPI", "Redis", "System Reliability", "Queue"],
        "companies": ["Stripe", "Cloudflare", "Datadog", "Uber"],
        "expected_time_complexity": "O(1) amortized",
        "expected_space_complexity": "O(k)",
        "entry_function": "allow_requests",
        "description": (
            "Design the core sliding-window check for an API gateway rate limiter.\n\n"
            "Given a list of sorted request timestamps (in seconds), a `limit` of maximum allowed "
            "requests, and a `window` size in seconds, return a list of booleans indicating whether "
            "each request is allowed (`True`) or rejected with HTTP 429 (`False`).\n\n"
            "A request at time `t` counts all previously *allowed* requests in `(t - window, t]`."
        ),
        "constraints": [
            "0 <= len(timestamps) <= 10^5",
            "timestamps are sorted non-decreasing",
            "limit >= 1, window >= 1",
            "Bonus discussion: How would you make this atomic in Redis across 20 FastAPI pods?",
        ],
        "examples": [
            {
                "input": "timestamps=[1,2,3,4,12], limit=3, window=10",
                "output": "[True, True, True, False, True]",
                "explanation": "At t=4 three prior requests [1,2,3] fill the window. At t=12, t=1 has expired.",
            }
        ],
        "hints": [
            "Use `collections.deque` to keep only timestamps of *allowed* requests inside the active window.",
            "Before deciding on timestamp `t`, pop from the left while `dq[0] <= t - window`.",
            "In production Redis, wrap ZREMRANGEBYSCORE + ZCARD + ZADD in a Lua script to avoid race conditions.",
        ],
        "starter_code": {
            "python": (
                "from collections import deque\n\n"
                "def allow_requests(timestamps: list[int], limit: int, window: int) -> list[bool]:\n"
                "    active = deque()\n"
                "    result = []\n"
                "    for t in timestamps:\n"
                "        while active and active[0] <= t - window:\n"
                "            active.popleft()\n"
                "        if len(active) < limit:\n"
                "            active.append(t)\n"
                "            result.append(True)\n"
                "        else:\n"
                "            result.append(False)\n"
                "    return result\n"
            ),
            "javascript": (
                "function allowRequests(timestamps, limit, windowSize) {\n"
                "  const active = [];\n"
                "  return timestamps.map((t) => {\n"
                "    while (active.length && active[0] <= t - windowSize) active.shift();\n"
                "    if (active.length < limit) { active.push(t); return true; }\n"
                "    return false;\n"
                "  });\n"
                "}\n"
            ),
            "typescript": (
                "export function allowRequests(timestamps: number[], limit: number, windowSize: number): boolean[] {\n"
                "  const active: number[] = [];\n"
                "  return timestamps.map((t) => {\n"
                "    while (active.length && active[0] <= t - windowSize) active.shift();\n"
                "    if (active.length < limit) { active.push(t); return true; }\n"
                "    return false;\n"
                "  });\n"
                "}\n"
            ),
        },
        "test_cases": [
            {"args": [[1, 2, 3, 4, 12], 3, 10], "expected": [True, True, True, False, True]},
            {"args": [[0, 1, 2, 10, 11], 2, 10], "expected": [True, True, False, True, True]},
            {"args": [[], 5, 60], "expected": []},
            {"args": [[5, 5, 5, 5], 2, 10], "expected": [True, True, False, False]},
        ],
    },
    {
        "id": "merge-intervals",
        "slug": "merge-intervals",
        "title": "Merge Overlapping Intervals",
        "track": "Algorithms",
        "difficulty": "Medium",
        "acceptance_rate": 49.5,
        "estimated_minutes": 30,
        "tags": ["Sorting", "Intervals", "Greedy"],
        "companies": ["Google", "Meta", "Salesforce", "LinkedIn"],
        "expected_time_complexity": "O(n log n)",
        "expected_space_complexity": "O(n)",
        "entry_function": "merge_intervals",
        "description": (
            "Given a list of `intervals` where `intervals[i] = [start_i, end_i]`, merge all "
            "overlapping intervals and return a list of mutually exclusive intervals covering "
            "the exact same ranges.\n\n"
            "Think about touching intervals like `[1, 4]` and `[4, 5]`, unsorted input, and empty input."
        ),
        "constraints": [
            "0 <= len(intervals) <= 10^4",
            "intervals[i].length == 2",
            "0 <= start_i <= end_i <= 10^5",
        ],
        "examples": [
            {"input": "intervals = [[1,3],[2,6],[8,10],[15,18]]", "output": "[[1,6],[8,10],[15,18]]", "explanation": "[1,3] and [2,6] overlap"},
            {"input": "intervals = [[1,4],[4,5]]", "output": "[[1,5]]", "explanation": "Touching endpoints merge"},
        ],
        "hints": [
            "Sort intervals by their start time first: `intervals.sort(key=lambda x: x[0])`.",
            "Compare the current interval start against `merged[-1][1]`.",
            "If overlapping, extend `merged[-1][1] = max(merged[-1][1], end)`.",
        ],
        "starter_code": {
            "python": (
                "def merge_intervals(intervals: list[list[int]]) -> list[list[int]]:\n"
                "    if not intervals:\n"
                "        return []\n"
                "    intervals.sort(key=lambda x: x[0])\n"
                "    merged = [intervals[0][:]]\n"
                "    for start, end in intervals[1:]:\n"
                "        if start <= merged[-1][1]:\n"
                "            merged[-1][1] = max(merged[-1][1], end)\n"
                "        else:\n"
                "            merged.append([start, end])\n"
                "    return merged\n"
            ),
            "javascript": (
                "function mergeIntervals(intervals) {\n"
                "  if (!intervals.length) return [];\n"
                "  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);\n"
                "  const merged = [[...sorted[0]]];\n"
                "  for (let i = 1; i < sorted.length; i++) {\n"
                "    const [s, e] = sorted[i];\n"
                "    const last = merged[merged.length - 1];\n"
                "    if (s <= last[1]) last[1] = Math.max(last[1], e);\n"
                "    else merged.push([s, e]);\n"
                "  }\n"
                "  return merged;\n"
                "}\n"
            ),
            "typescript": (
                "export function mergeIntervals(intervals: number[][]): number[][] {\n"
                "  if (!intervals.length) return [];\n"
                "  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);\n"
                "  const merged: number[][] = [[...sorted[0]]];\n"
                "  for (const [s, e] of sorted.slice(1)) {\n"
                "    const last = merged[merged.length - 1];\n"
                "    if (s <= last[1]) last[1] = Math.max(last[1], e);\n"
                "    else merged.push([s, e]);\n"
                "  }\n"
                "  return merged;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {"args": [[[1, 3], [2, 6], [8, 10], [15, 18]]], "expected": [[1, 6], [8, 10], [15, 18]]},
            {"args": [[[1, 4], [4, 5]]], "expected": [[1, 5]]},
            {"args": [[[4, 7], [1, 4]]], "expected": [[1, 7]]},
            {"args": [[]], "expected": []},
        ],
    },
    {
        "id": "lru-cache-ops",
        "slug": "lru-cache-ops",
        "title": "Design Distributed-Ready LRU Cache",
        "track": "System Design",
        "difficulty": "Hard",
        "acceptance_rate": 41.3,
        "estimated_minutes": 40,
        "tags": ["OrderedDict", "Hash Map", "Doubly Linked List", "Caching"],
        "companies": ["Netflix", "Amazon", "Meta", "DoorDash"],
        "expected_time_complexity": "O(1)",
        "expected_space_complexity": "O(capacity)",
        "entry_function": "run_lru",
        "description": (
            "Implement an O(1) LRU (Least Recently Used) cache evaluator.\n\n"
            "Given `capacity` and a list of operations where each operation is either "
            "`['put', key, value]` or `['get', key]`, return a list of outputs for every `get` "
            "operation (`-1` if missing).\n\n"
            "In the voice interview, be ready to discuss eviction policies (LFU vs LRU vs W-TinyLFU), "
            "cache stampede protection, and Redis cluster sharding."
        ),
        "constraints": [
            "1 <= capacity <= 3000",
            "Both get and put must run in O(1) average time.",
            "Updating an existing key refreshes its recency.",
        ],
        "examples": [
            {
                "input": "capacity=2, ops=[['put',1,1],['put',2,2],['get',1],['put',3,3],['get',2]]",
                "output": "[1, -1]",
                "explanation": "Key 2 is least recently used when key 3 is inserted.",
            }
        ],
        "hints": [
            "Python's `collections.OrderedDict` combines a hash map with a doubly-linked list.",
            "Call `move_to_end(key)` on access and `popitem(last=False)` to evict the oldest entry.",
            "Don't forget to refresh recency when `put` overwrites an existing key!",
        ],
        "starter_code": {
            "python": (
                "from collections import OrderedDict\n\n"
                "def run_lru(capacity: int, ops: list) -> list[int]:\n"
                "    cache = OrderedDict()\n"
                "    out = []\n"
                "    for op in ops:\n"
                "        if op[0] == 'get':\n"
                "            key = op[1]\n"
                "            if key not in cache:\n"
                "                out.append(-1)\n"
                "            else:\n"
                "                cache.move_to_end(key)\n"
                "                out.append(cache[key])\n"
                "        else:\n"
                "            _, key, val = op\n"
                "            if key in cache:\n"
                "                cache.move_to_end(key)\n"
                "            cache[key] = val\n"
                "            if len(cache) > capacity:\n"
                "                cache.popitem(last=False)\n"
                "    return out\n"
            ),
            "javascript": (
                "function runLru(capacity, ops) {\n"
                "  const map = new Map();\n"
                "  const out = [];\n"
                "  for (const op of ops) {\n"
                "    if (op[0] === 'get') {\n"
                "      const k = op[1];\n"
                "      if (!map.has(k)) { out.push(-1); continue; }\n"
                "      const v = map.get(k);\n"
                "      map.delete(k); map.set(k, v);\n"
                "      out.push(v);\n"
                "    } else {\n"
                "      const [, k, v] = op;\n"
                "      if (map.has(k)) map.delete(k);\n"
                "      map.set(k, v);\n"
                "      if (map.size > capacity) map.delete(map.keys().next().value);\n"
                "    }\n"
                "  }\n"
                "  return out;\n"
                "}\n"
            ),
            "typescript": (
                "export function runLru(capacity: number, ops: Array<[string, number, number?]>): number[] {\n"
                "  const map = new Map<number, number>();\n"
                "  const out: number[] = [];\n"
                "  for (const op of ops) {\n"
                "    if (op[0] === 'get') {\n"
                "      const k = op[1];\n"
                "      if (!map.has(k)) { out.push(-1); continue; }\n"
                "      const v = map.get(k)!;\n"
                "      map.delete(k); map.set(k, v);\n"
                "      out.push(v);\n"
                "    } else {\n"
                "      const [, k, v] = op;\n"
                "      if (map.has(k)) map.delete(k);\n"
                "      map.set(k, v!);\n"
                "      if (map.size > capacity) map.delete(map.keys().next().value!);\n"
                "    }\n"
                "  }\n"
                "  return out;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "args": [2, [["put", 1, 1], ["put", 2, 2], ["get", 1], ["put", 3, 3], ["get", 2], ["put", 4, 4], ["get", 1], ["get", 3], ["get", 4]]],
                "expected": [1, -1, -1, 3, 4],
            },
            {
                "args": [1, [["put", 2, 1], ["get", 2], ["put", 3, 2], ["get", 2], ["get", 3]]],
                "expected": [1, -1, 2],
            },
        ],
    },
    {
        "id": "group-anagrams-perf",
        "slug": "group-anagrams-perf",
        "title": "Group Anagrams at Scale",
        "track": "Backend API",
        "difficulty": "Medium",
        "acceptance_rate": 57.9,
        "estimated_minutes": 25,
        "tags": ["Hash Map", "Counting", "Strings"],
        "companies": ["Airbnb", "Shopify", "Twilio", "Vercel"],
        "expected_time_complexity": "O(n * k)",
        "expected_space_complexity": "O(n * k)",
        "entry_function": "count_anagram_groups",
        "description": (
            "Given a list of lowercase words `strs`, group all anagrams together and return "
            "the **sorted list of group sizes** (for deterministic grading across hash orders).\n\n"
            "Explain how using a 26-element character frequency tuple beats sorting each string "
            "when strings are long."
        ),
        "constraints": [
            "1 <= len(strs) <= 10^4",
            "0 <= len(strs[i]) <= 100",
            "Lowercase English letters only",
        ],
        "examples": [
            {
                "input": 'strs = ["eat","tea","tan","ate","nat","bat"]',
                "output": "[1, 2, 3]",
                "explanation": "Groups are ['bat'] (1), ['tan','nat'] (2), ['eat','tea','ate'] (3).",
            }
        ],
        "hints": [
            "Instead of `tuple(sorted(word))` (O(k log k)), count letter frequencies in a 26-length array (O(k)).",
            "Use `collections.defaultdict(list)` keyed by the immutable signature tuple.",
        ],
        "starter_code": {
            "python": (
                "from collections import defaultdict\n\n"
                "def count_anagram_groups(strs: list[str]) -> list[int]:\n"
                "    groups = defaultdict(int)\n"
                "    for word in strs:\n"
                "        freq = [0] * 26\n"
                "        for ch in word:\n"
                "            freq[ord(ch) - ord('a')] += 1\n"
                "        groups[tuple(freq)] += 1\n"
                "    return sorted(groups.values())\n"
            ),
            "javascript": (
                "function countAnagramGroups(strs) {\n"
                "  const groups = new Map();\n"
                "  for (const w of strs) {\n"
                "    const key = w.split('').sort().join('');\n"
                "    groups.set(key, (groups.get(key) || 0) + 1);\n"
                "  }\n"
                "  return [...groups.values()].sort((a, b) => a - b);\n"
                "}\n"
            ),
            "typescript": (
                "export function countAnagramGroups(strs: string[]): number[] {\n"
                "  const groups = new Map<string, number>();\n"
                "  for (const w of strs) {\n"
                "    const key = w.split('').sort().join('');\n"
                "    groups.set(key, (groups.get(key) ?? 0) + 1);\n"
                "  }\n"
                "  return [...groups.values()].sort((a, b) => a - b);\n"
                "}\n"
            ),
        },
        "test_cases": [
            {"args": [["eat", "tea", "tan", "ate", "nat", "bat"]], "expected": [1, 2, 3]},
            {"args": [[""]], "expected": [1]},
            {"args": [["a"]], "expected": [1]},
            {"args": [["abc", "bca", "cab", "xyz"]], "expected": [1, 3]},
        ],
    },
    {
        "id": "longest-unique-substring",
        "slug": "longest-unique-substring",
        "title": "Longest Unique Log Window",
        "track": "Frontend React",
        "difficulty": "Medium",
        "acceptance_rate": 44.1,
        "estimated_minutes": 30,
        "tags": ["Sliding Window", "Two Pointers", "Hash Map"],
        "companies": ["Linear", "Figma", "Vercel", "Adobe"],
        "expected_time_complexity": "O(n)",
        "expected_space_complexity": "O(min(n, charset))",
        "entry_function": "length_of_longest_substring",
        "description": (
            "Given a string `s` representing an event stream signature, find the length of the "
            "longest contiguous substring without repeating characters.\n\n"
            "Also discuss how you would render and throttle live metrics for a 10,000-event stream "
            "inside a React 18 UI without blocking the main thread."
        ),
        "constraints": [
            "0 <= len(s) <= 5 * 10^4",
            "s may contain letters, digits, symbols, and spaces.",
        ],
        "examples": [
            {"input": 's = "abcabcbb"', "output": "3", "explanation": '"abc" has length 3'},
            {"input": 's = "bbbbb"', "output": "1", "explanation": '"b" has length 1'},
            {"input": 's = "pwwkew"', "output": "3", "explanation": '"wke" has length 3'},
        ],
        "hints": [
            "Maintain a sliding window `[left, right]` and a dict mapping each char to its latest index.",
            "When `ch` was seen inside the current window (`seen[ch] >= left`), jump `left = seen[ch] + 1`.",
        ],
        "starter_code": {
            "python": (
                "def length_of_longest_substring(s: str) -> int:\n"
                "    last_seen = {}\n"
                "    left = 0\n"
                "    best = 0\n"
                "    for right, ch in enumerate(s):\n"
                "        if ch in last_seen and last_seen[ch] >= left:\n"
                "            left = last_seen[ch] + 1\n"
                "        last_seen[ch] = right\n"
                "        best = max(best, right - left + 1)\n"
                "    return best\n"
            ),
            "javascript": (
                "function lengthOfLongestSubstring(s) {\n"
                "  const seen = new Map();\n"
                "  let left = 0, best = 0;\n"
                "  for (let r = 0; r < s.length; r++) {\n"
                "    const ch = s[r];\n"
                "    if (seen.has(ch) && seen.get(ch) >= left) left = seen.get(ch) + 1;\n"
                "    seen.set(ch, r);\n"
                "    best = Math.max(best, r - left + 1);\n"
                "  }\n"
                "  return best;\n"
                "}\n"
            ),
            "typescript": (
                "export function lengthOfLongestSubstring(s: string): number {\n"
                "  const seen = new Map<string, number>();\n"
                "  let left = 0, best = 0;\n"
                "  for (let r = 0; r < s.length; r++) {\n"
                "    const ch = s[r];\n"
                "    if (seen.has(ch) && seen.get(ch)! >= left) left = seen.get(ch)! + 1;\n"
                "    seen.set(ch, r);\n"
                "    best = Math.max(best, r - left + 1);\n"
                "  }\n"
                "  return best;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {"args": ["abcabcbb"], "expected": 3},
            {"args": ["bbbbb"], "expected": 1},
            {"args": ["pwwkew"], "expected": 3},
            {"args": [""], "expected": 0},
            {"args": ["dvdf"], "expected": 3},
        ],
    },
]


REVIEW_PRESETS = [
    {
        "id": "fastapi-sql-auth-pr",
        "title": "FastAPI User Lookup & Auth Endpoint (Security PR)",
        "language": "python",
        "description": "Contains SQL injection, hardcoded secret, bare except, missing timeout, and password comparison issue.",
        "code": '''import sqlite3
import requests

SECRET = "hardcoded-jwt-secret-123"

def get_user_profile(user_id, password, items=[]):
    conn = sqlite3.connect("users.db")
    cursor = conn.cursor()
    # Fetch user row
    query = f"SELECT id, email, password, role FROM users WHERE id = '{user_id}'"
    row = cursor.execute(query).fetchone()
    try:
        if row and row[2] == password:
            audit = requests.post("https://audit.internal/log", json={"user": user_id})
            items.append(user_id)
            return {"id": row[0], "email": row[1], "role": row[3], "history": items}
    except:
        pass
    return None
''',
    },
    {
        "id": "python-nested-loop-perf",
        "title": "Order Deduplication & Metrics Aggregator (O(n²) Bottleneck)",
        "language": "python",
        "description": "Contains quadratic duplicate scanning, eval risk, unused variables, and missing type hints.",
        "code": '''def process_orders(orders, blacklist, expr="0"):
    duplicates = []
    temp_flag = True
    total = eval(expr)
    for i in range(len(orders)):
        for j in range(i + 1, len(orders)):
            if orders[i]["id"] == orders[j]["id"]:
                duplicates.append(orders[i]["id"])
    filtered = []
    for o in orders:
        if o["customer"] not in blacklist:
            filtered.append(o)
            total = total + o["amount"]
    return {"duplicates": duplicates, "count": len(filtered), "total": total}
''',
    },
    {
        "id": "react-dashboard-hook",
        "title": "React Analytics Hook & Fetch Effect (Frontend PR)",
        "language": "typescript",
        "description": "Contains missing AbortController cleanup, dangerouslySetInnerHTML XSS, any typing, and unmemoized derived data.",
        "code": '''import { useEffect, useState } from "react";

export function UserMetrics({ query, rawBanner }: { query: any; rawBanner: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch("http://api.example.com/metrics?q=" + query)
      .then((res) => res.json())
      .then((data) => {
        console.log("Loaded rows:", data);
        setRows(data);
        setLoading(false);
      });
  }, [query]);

  const sorted = rows.sort((a, b) => b.score - a.score);

  return (
    <div>
      <div dangerouslySetInnerHTML={{ __html: rawBanner }} />
      {loading ? "Loading..." : sorted.map((r) => <div>{r.name}</div>)}
    </div>
  );
}
''',
    },
]
