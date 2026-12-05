public class AOC26_D4_P1 {
    public static void main(String[] args) {
        Path inputPath = Paths.get("Input", "D4_Input.txt");

        try {
            long totalInstructions = calculateTotalInstructions(inputPath);
            System.out.println("Total instructions required: " + totalInstructions);
        } catch (IOException e) {
            System.err.println("Error reading the file: " + e.getMessage());
        }
    }

    /**
     * Reads the file and processes each line to sum the minimum instructions.
     *
     * @param path Path to the input file.
     * @return The total sum of instruction lengths for all barcodes.
     * @throws IOException If an I/O error occurs.
     */
    public static long calculateTotalInstructions(Path path) throws IOException {
        try (Stream<String> lines = Files.lines(path)) {
            return lines
                    .filter(line -> !line.isBlank())
                    .mapToLong(AOC26_D4_P1::findMinInstructionLength)
                    .sum();
        }
    }

    /**
     * Determines the shortest instruction length for a single barcode string.
     *
     * @param barcode The barcode string.
     * @return The smallest possible integer.
     */
    private static int findMinInstructionLength(String barcode) {
        int barcodeLength = barcode.length();

        // Test every possible instruction length from 1 up to the full length of the barcode.
        // The first 'patternLength' that satisfies all constraints is guaranteed to be the minimum.
        for (int patternLength = 1; patternLength <= barcodeLength; patternLength++) {
            if (isPatternPossible(barcode, patternLength)) {
                return patternLength;
            }
        }
        return barcodeLength;
    }

    /**
     * Checks if a repeating instruction sequence of length patternLength can produce the barcode.
     * A pattern of length patternLength is valid if, for every index i in the barcode where the
     * character is not a '?', the color at barcode[i] matches the color at pattern[i % patternLength]
     *
     * @param barcode The target barcode string.
     * @param patternLength The candidate instruction sequence length.
     * @return true if a valid pattern exists, false otherwise.
     */
    private static boolean isPatternPossible(String barcode, int patternLength) {
        char[] pattern = new char[patternLength];

        for (int charIndex = 0; charIndex < barcode.length(); charIndex++) {
            char currentChar = barcode.charAt(charIndex);

            // If the character is '?', it doesn't impose any constraint on the pattern.
            if (currentChar != '?') {
                int patternIndex = charIndex % patternLength;

                // Check if this position in the instruction sequence has already been assigned a different color.
                if (pattern[patternIndex] != 0 && pattern[patternIndex] != currentChar) {
                    return false;
                }

                pattern[patternIndex] = currentChar;
            }
        }
        return true;
    }
}
