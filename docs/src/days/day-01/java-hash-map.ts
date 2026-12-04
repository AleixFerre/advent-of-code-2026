/**
 * The order a `java.util.HashMap` built by `Collectors.groupingBy` hands its
 * keys out in, emulated so Joel's Java replay can sort exactly what his code
 * sorts. His `counts.entrySet().stream().sorted(...)` is a stable sort over
 * the map's iteration order, so among tied counts that order (not first-seen
 * order) decides which entries `limit(3)` keeps and in which order.
 *
 * Mirrors OpenJDK's `HashMap` (8 to 21) as `groupingBy` drives it: one
 * `computeIfAbsent(key, ...)` per stream element, String keys.
 * - `String.hashCode`: s[0]·31^(n-1) + … + s[n-1], in 32-bit int arithmetic.
 * - `hash(key)` folds the high bits down: h ^ (h >>> 16); bin = hash & (capacity - 1).
 * - The table gets 16 bins on the first call and doubles whenever
 *   `size > threshold` (capacity · 0.75) at the *start* of a call, for a key
 *   already there too (`put` resizes after inserting instead).
 * - `computeIfAbsent` links a new key at the *head* of its bin (`put` appends).
 * - A resize splits each bin into a "lo" bin (same index) and a "hi" bin
 *   (index + old capacity), both keeping their relative order.
 * - A new key that brings its bin to 8 keys doubles the table while it
 *   has fewer than 64 bins, otherwise turns the bin into a red-black tree.
 *   3-digit keys crowd small tables a lot (35 of them share a bin out of 64),
 *   so random inputs do get tree bins, and those reorder: the tree's root
 *   moves to the head of the bin, a key joining the tree is linked right
 *   after its tree parent, and a split half that stays above 6 keys is
 *   rebuilt as a new tree (root to the head again). All of it is emulated,
 *   ported line by line from `HashMap.TreeNode`.
 * - Iteration walks bins 0..capacity-1, each from head to tail (`next` links).
 */

/** Java's `String.hashCode()` (UTF-16 code units, like Java's `char`). */
export function javaStringHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}

/** `HashMap.hash(key)`: the hash code with its high half folded into the low half. */
export function javaSpreadHash(s: string): number {
  const h = javaStringHash(s);
  return h ^ (h >>> 16);
}

/** A key of the map; the tree fields only mean something inside a tree bin. */
interface Node {
  key: string;
  hash: number;
  parent: Node | null;
  left: Node | null;
  right: Node | null;
  red: boolean;
}

/** A bin: its keys in `next` order (the iteration order), and whether it is a tree. */
interface Bin {
  nodes: Node[];
  tree: boolean;
}

/** `TREEIFY_THRESHOLD`: a bin a new key brings to this many keys becomes a tree. */
const TREEIFY_THRESHOLD = 8;
/** `UNTREEIFY_THRESHOLD`: a split tree half this small goes back to a plain list. */
const UNTREEIFY_THRESHOLD = 6;
/** `MIN_TREEIFY_CAPACITY`: below it a crowded bin doubles the table instead. */
const MIN_TREEIFY_CAPACITY = 64;

/**
 * Tree order between two keys: by hash, then `String.compareTo` (UTF-16 code
 * units, as JS compares strings). Distinct keys never compare equal, so
 * `tieBreakOrder` is never needed.
 */
function direction(key: string, hash: number, p: Node): number {
  if (p.hash > hash) return -1;
  if (p.hash < hash) return 1;
  return key < p.key ? -1 : key > p.key ? 1 : 0;
}

// --- red-black tree, as `HashMap.TreeNode` (adapted from CLR) -------------------

function rotateLeft(root: Node, p: Node): Node {
  const r = p.right;
  if (!r) return root;
  const rl = (p.right = r.left);
  if (rl) rl.parent = p;
  const pp = (r.parent = p.parent);
  if (!pp) (root = r).red = false;
  else if (pp.left === p) pp.left = r;
  else pp.right = r;
  r.left = p;
  p.parent = r;
  return root;
}

function rotateRight(root: Node, p: Node): Node {
  const l = p.left;
  if (!l) return root;
  const lr = (p.left = l.right);
  if (lr) lr.parent = p;
  const pp = (l.parent = p.parent);
  if (!pp) (root = l).red = false;
  else if (pp.right === p) pp.right = l;
  else pp.left = l;
  l.right = p;
  p.parent = l;
  return root;
}

function balanceInsertion(root: Node, x: Node): Node {
  x.red = true;
  for (;;) {
    let xp = x.parent;
    if (!xp) {
      x.red = false;
      return x;
    }
    let xpp = xp.parent;
    if (!xp.red || !xpp) return root;
    const xppl = xpp.left;
    if (xp === xppl) {
      const xppr = xpp.right;
      if (xppr && xppr.red) {
        xppr.red = false;
        xp.red = false;
        xpp.red = true;
        x = xpp;
      } else {
        if (x === xp.right) {
          root = rotateLeft(root, (x = xp));
          xp = x.parent;
          xpp = xp ? xp.parent : null;
        }
        if (xp) {
          xp.red = false;
          if (xpp) {
            xpp.red = true;
            root = rotateRight(root, xpp);
          }
        }
      }
    } else {
      if (xppl && xppl.red) {
        xppl.red = false;
        xp.red = false;
        xpp.red = true;
        x = xpp;
      } else {
        if (x === xp.left) {
          root = rotateRight(root, (x = xp));
          xp = x.parent;
          xpp = xp ? xp.parent : null;
        }
        if (xp) {
          xp.red = false;
          if (xpp) {
            xpp.red = true;
            root = rotateLeft(root, xpp);
          }
        }
      }
    }
  }
}

/** `moveRootToFront`: unlinks the root from where it is and links it at the head. */
function moveRootToFront(bin: Bin, root: Node) {
  const at = bin.nodes.indexOf(root);
  if (at > 0) bin.nodes.unshift(...bin.nodes.splice(at, 1));
}

/** `TreeNode.treeify`: builds a fresh tree from the bin's keys, in `next` order. */
function treeify(bin: Bin) {
  let root: Node | null = null;
  for (const x of bin.nodes) {
    x.left = x.right = null;
    if (!root) {
      x.parent = null;
      x.red = false;
      root = x;
      continue;
    }
    for (let p: Node = root; ; ) {
      const dir = direction(x.key, x.hash, p);
      const xp: Node = p;
      const child = dir <= 0 ? p.left : p.right;
      if (child) {
        p = child;
        continue;
      }
      x.parent = xp;
      if (dir <= 0) xp.left = x;
      else xp.right = x;
      root = balanceInsertion(root, x);
      break;
    }
  }
  bin.tree = true;
  if (root) moveRootToFront(bin, root);
}

/** `TreeNode.putTreeVal` for a key not in the tree: it is linked right after its tree parent. */
function putTreeVal(bin: Bin, key: string, hash: number) {
  let root = bin.nodes[0]!;
  while (root.parent) root = root.parent;
  for (let p: Node = root; ; ) {
    const dir = direction(key, hash, p);
    const child = dir <= 0 ? p.left : p.right;
    if (child) {
      p = child;
      continue;
    }
    const x: Node = { key, hash, parent: p, left: null, right: null, red: false };
    if (dir <= 0) p.left = x;
    else p.right = x;
    bin.nodes.splice(bin.nodes.indexOf(p) + 1, 0, x);
    moveRootToFront(bin, balanceInsertion(root, x));
    return;
  }
}

/**
 * The distinct `keys`, in the order `groupingBy(Function.identity(), ...)`'s
 * `HashMap` iterates them once every key, in stream order, went through
 * `computeIfAbsent`. Repeated keys count too: each call may resize first.
 */
export function groupingByKeyOrder(keys: Iterable<string>): string[] {
  let table: Bin[] = [];
  let size = 0;
  let threshold = 0;

  const resize = () => {
    const bit = table.length;
    const capacity = bit === 0 ? 16 : bit * 2;
    const next: Bin[] = Array.from({ length: capacity }, () => ({ nodes: [], tree: false }));
    table.forEach((bin, j) => {
      const lo = next[j]!;
      const hi = next[j + bit]!;
      for (const node of bin.nodes) ((node.hash & bit) === 0 ? lo : hi).nodes.push(node);
      if (!bin.tree) return;
      // `TreeNode.split`: small halves go back to lists; a big half is rebuilt
      // as a tree, unless it took every key and so is still the old tree.
      for (const [half, other] of [[lo, hi], [hi, lo]] as const) {
        if (half.nodes.length === 0) continue;
        if (half.nodes.length <= UNTREEIFY_THRESHOLD) continue;
        if (other.nodes.length === 0) half.tree = true;
        else treeify(half);
      }
    });
    table = next;
    threshold = capacity * 0.75;
  };

  for (const key of keys) {
    if (size > threshold || table.length === 0) resize();
    const hash = javaSpreadHash(key);
    const bin = table[hash & (table.length - 1)]!;
    if (bin.nodes.some((node) => node.hash === hash && node.key === key)) continue;
    if (bin.tree) putTreeVal(bin, key, hash);
    else {
      const crowded = bin.nodes.length >= TREEIFY_THRESHOLD - 1;
      bin.nodes.unshift({ key, hash, parent: null, left: null, right: null, red: false });
      // `treeifyBin`: double a small table, otherwise make the bin a tree.
      if (crowded) {
        if (table.length < MIN_TREEIFY_CAPACITY) resize();
        else treeify(bin);
      }
    }
    size++;
  }

  return table.flatMap((bin) => bin.nodes.map((node) => node.key));
}
