public class AOC26_D3_P1 {
    public static void main(String[] args) {
        String fileName = "/home/joel/Escriptori/AdventOfCode/AOC26/Inputs/D3_Input.txt";
        try {
            char[][] grid = readGridFromFile(fileName);

            if (grid == null || grid.length == 0) {
                System.out.println("File is empty.");
                return;
            }

            int totalSquares = countCornerSquares(grid);

            System.out.println("Squares founded: " + totalSquares);

        } catch (IOException e) {
            System.err.println("Error reading the file." + e.getMessage());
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

    private static int countCornerSquares(char[][] grid) {
        int count = 0;
        int rows = grid.length;
        int cols = grid[0].length;

        // start top-left corner
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == '#') {
                    int maxDist = Math.min(rows - r, cols - c);
                    for (int k = 1; k < maxDist; k++) {
                        if (grid[r][c + k] == '#' &&  // top-left
                            grid[r + k][c] == '#' && // bottom-left
                            grid[r + k][c + k] == '#') // bottom-rigth
                        {

                            count++;
                        }
                    }
                }
            }
        }
        return count;
    }
}
