public class AOC26_D8_P1 {
    public static void main(String[] args) {
        try {
            List<String> lines = Files.readAllLines(Paths.get("Input", "Input.txt"));

            if (lines.size() < 3) {
                throw new IllegalArgumentException("input.txt must contain: Seed, Password Start, and Password Length.");
            }

            String seed = null;
            Integer passwordStart = null;
            Integer passwordLength = null;

            for (String line : lines) {
                if (line.trim().isEmpty()) continue; // Skip empty lines

                String[] parts = line.split(":", 2);
                if (parts.length < 2) continue; // Skip lines that don't follow "Key: Value" format

                String key = parts[0].trim();
                String value = parts[1].trim();

                switch (key) {
                    case "Seed":
                        seed = value;
                        break;
                    case "Password start":
                        passwordStart = Integer.parseInt(value);
                        break;
                    case "Password length":
                        passwordLength = Integer.parseInt(value);
                        break;
                }
            }

            String resultPassword = findPasswordFromSeed(seed, passwordStart, passwordLength);

            System.out.println("Extracted Password: " + resultPassword);

        } catch (IOException e) {
            System.err.println("File Error: Could not read 'input.txt'. Ensure it exists in the project root.");
        } catch (NumberFormatException e) {
            System.err.println("Parsing Error: Please ensure Password Start and Length are valid integers.");
        } catch (Exception e) {
            System.err.println("An unexpected error occurred: " + e.getMessage());
        }
    }

    /**
     * Performs the string extension algorithm efficiently.
     *
     * @param seed             The initial starting string.
     * @param passwordStart    The 1-based index where the password begins in the extended string.
     * @param passwordLength   The number of characters to extract for the password.
     * @return                 The extracted password substring.
     */
    private static String findPasswordFromSeed(String seed, int passwordStart, int passwordLength) {
        StringBuilder sb = new StringBuilder(seed);

        // The last character needed is at 1-based index: (passwordStart + passwordLength - 1).
        int requiredLength = passwordStart + passwordLength - 1;

        // step represents the current step number (N) and also the count of characters to extract/reverse.
        int step = 1;

        while (sb.length() < requiredLength) {
            int startIndex = step - 1;
            int endIndex = startIndex + step;

            // Ensure it doesn't read past the current string length.
            // Based on the algorithm's growth, sb.length() will always be >= endIndex.
            if (endIndex <= sb.length()) {
                // Extract segment -> Reverse it -> Append to end
                String segment = sb.substring(startIndex, endIndex);
                StringBuilder reversedSegment = new StringBuilder(segment).reverse();
                sb.append(reversedSegment);
            } else {
                // Fallback safety: If N exceeds current capacity, take whatever is available from startIndex
                String segment = sb.substring(startIndex);
                sb.append(new StringBuilder(segment).reverse());
            }

            step++;
        }

        // Extract the target password using 0-based indexing logic:
        // Start at (passwordStart - 1) for exactly 'passwordLength' characters.
        return sb.substring(passwordStart - 1, passwordStart - 1 + passwordLength);
    }
}
