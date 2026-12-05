public class AOC26_D4_P2 {
    public static void main(String[] args) {
        Path inputPath = Paths.get("Input", "D4_Input.txt");

        try {
            long minInstructions = solveUnifiedBarcode(inputPath);
            System.out.println("Minimum instructions required: " + minInstructions);
        } catch (IOException e) {
            System.err.println("Error reading the file: " + e.getMessage());
        }
    }

    /**
     * Reads the file, removes all whitespace to create one long barcode,
     * and finds the shortest possible instruction sequence.
     *
     * @param path Path to the input file.
     * @return The number of the shortest possible instruction sequence.
     * @throws IOException If an I/O error occurs.
     */
    public static long solveUnifiedBarcode(Path path) throws IOException {
        StringBuilder unifiedBarcode = new StringBuilder();

        try (BufferedReader reader = Files.newBufferedReader(path)) {
            int unicodeChar;
            while ((unicodeChar = reader.read()) != -1) {
                char character = (char) unicodeChar;
                if (!Character.isWhitespace(character)) {
                    unifiedBarcode.append(character);
                }
            }
        }

        String barcode = unifiedBarcode.toString();
        if (barcode.isEmpty()) return 0;

        // Pre-process only the non '?' characters.
        // Prevents from looping over thousands of '?' in every iteration.
        int barcodeLength = barcode.length();
        int[] knownIndices = new int[barcodeLength];
        char[] knownValues = new char[barcodeLength];
        int knownCount = 0;

        for (int charIndex = 0; charIndex < barcodeLength; charIndex++) {
            char currentChar = barcode.charAt(charIndex);
            if (currentChar != '?') {
                knownIndices[knownCount] = charIndex;
                knownValues[knownCount] = currentChar;
                knownCount++;
            }
        }

        // Track constraints for the current patternLength
        char[] patternTracker = new char[barcodeLength];

        for (int patternLength = 1; patternLength <= barcodeLength; patternLength++) {
            if (isPossible(patternLength, knownIndices, knownValues, knownCount, patternTracker)) {
                return patternLength;
            }
        }

        return barcodeLength;
    }

    /**
     * Checks if a repeating sequence of length patternLength can satisfy all known color constraints.
     *
     * @param patternLength The candidate instruction length.
     * @param indices The original positions of non '?' characters.
     * @param values The colors of the non '?' characters.
     * @param count Total number of known characters.
     * @param patternTracker A reusable array to track which color is assigned to pattern.
     * @return true if no conflicts are found for length patternLength, false otherwise.
     */
    private static boolean isPossible(int patternLength, int[] indices, char[] values, int count, char[] patternTracker) {

        // Track which indices are modified so they can be restarted.
        List<Integer> modifiedInThisRound = new ArrayList<>();

        boolean conflictNotFound = true;

        for (int i = 0; i < count; i++) {
            int originalPos = indices[i];
            char color = values[i];
            int patternIdx = originalPos % patternLength;

            if (patternTracker[patternIdx] != 0 && patternTracker[patternIdx] != color) {
                conflictNotFound = false;
                break;
            }

            if (patternTracker[patternIdx] == 0) {
                patternTracker[patternIdx] = color;
                modifiedInThisRound.add(patternIdx);
            }
        }

        // Reset only the parts of patternTracker we actually changed.
        for (int idx : modifiedInThisRound) {
            patternTracker[idx] = 0;
        }

        return conflictNotFound;
    }
}
