public class AOC26_D3_P2 {

    static class Point {
        int r, c;

        Point(int r, int c) {
            this.r = r;
            this.c = c;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Point)) return false;
            Point point = (Point) o;
            return r == point.r && c == point.c;
        }

        @Override
        public int hashCode() {
            return Objects.hash(r, c);
        }
    }

    public static void main(String[] args) {
        String fileName = "/home/joel/Escriptori/AdventOfCode/AOC26/Inputs/D3_Input.txt";
        try {
            char[][] grid = readGridFromFile(fileName);

            int totalSquares = countAllOrientedSquares(grid);
            System.out.println("Number of squares found (including rotated ones): " + totalSquares);

        } catch (IOException e) {
            System.err.println("Error reading the file: " + e.getMessage());
        }
    }

    private static char[][] readGridFromFile(String fileName) throws IOException {
        List<String> lines = Files.readAllLines(Paths.get(fileName));
        if (lines.isEmpty()) return null;
        int rows = lines.size();
        int cols = lines.get(0).length();
        char[][] grid = new char[rows][cols];
        for (int i = 0; i < rows; i++) {
            grid[i] = lines.get(i).toCharArray();
        }
        return grid;
    }

    private static int countAllOrientedSquares(char[][] grid) {
        List<Point> trees = new ArrayList<>();
        Set<Point> treeSet = new HashSet<>();

        int rows = grid.length;
        int cols = grid[0].length;

        // Identify all tree positions and store them in a Set for quick searching
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == '#') {
                    Point p = new Point(r, c);
                    trees.add(p);
                    treeSet.add(p);
                }
            }
        }

        int count = 0;

        // Iterate through each pair of trees (A, B), assuming they are adjacent vertices
        for (int i = 0; i < trees.size(); i++) {
            for (int j = 0; j < trees.size(); j++) {
                if (i == j) continue;

                Point A = trees.get(i);
                Point B = trees.get(j);

                // Vector AB = (dr, dc)
                int dr = B.r - A.r;
                int dc = B.c - A.c;

                /*
                 * To form a square, the next vector, BC, must be perpendicular to AB
                 * and be the same length. 90° rotation: (dr, dc) -> (-dc, dr)
                 * C = B + (-dc, dr) = (B.r - dc, B.c + dr)
                 * D = A + (-dc, dr) = (A.r - dc, A.c + dr)
                 */
                Point C = new Point(B.r - dc, B.c + dr);
                Point D = new Point(A.r - dc, A.c + dr);

                // If the other two corners exist in our set of trees, we have found a square
                if (treeSet.contains(C) && treeSet.contains(D)) {
                    count++;
                }
            }
        }

        /*
         *  Each square will be counted exactly 4 times.
         *  For example, for a square with vertices ABCD, we'll find it when the pairs are: (A, B), (B, C), (C, D), and (D, A).
         */
        return count / 4;
    }
}
