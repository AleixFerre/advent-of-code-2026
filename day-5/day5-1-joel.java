public class AOC26_D5_P1 {

    /**
     *
     * Functional interface to represent a single button press action
     */
    @FunctionalInterface
    interface ButtonAction {
        long apply(long current);
    }

    public static void main(String[] args) {
        try {
            String content = Files.readString(Paths.get("Input", "Input.txt"));
            List<ButtonAction> buttons = parseButtons(content);
            long totalSum = calculateReachableSum(buttons);

            System.out.println("The sum of all reachable numbers (pressing 3 buttons minimum) is: " + totalSum);

        } catch (IOException e) {
            System.err.println("Error: Could not read the file.");
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    /**
     * Parses the string from the file into a list of ButtonAction implementations.
     *
     * @param input String of available buttons on the microwave. E.g. [9] [*9] [/2] [1->9] [oct] [bksp]
     * @return A list of available implemented button interfaces with each behaviour.
     */
    private static List<ButtonAction> parseButtons(String input) {
        List<ButtonAction> buttons = new ArrayList<>();

        Pattern pattern = Pattern.compile("\\[(.*?)\\]"); // Regex to capture content inside square brackets.
        Matcher matcher = pattern.matcher(input);

        while (matcher.find()) {
            String cmd = matcher.group(1);

            if (cmd.startsWith("*")) { // Multiplication button (e.g., [*5])
                long factor = Long.parseLong(cmd.substring(1));
                buttons.add(current -> current * factor);
            }
            else if (cmd.startsWith("/")) { // Division button (e.g., [/2])
                long divisor = Long.parseLong(cmd.substring(1));
                buttons.add(current -> current / divisor);
            }
            else if (cmd.contains("->")) { // Number replacement button (e.g., [1->9])
                String[] parts = cmd.split("->");
                String target = parts[0];
                String replacement = parts[1];
                buttons.add(current -> {
                    String s = String.valueOf(current);
                    String result = s.replace(target, replacement);
                    return result.isEmpty() ? 0L : Long.parseLong(result);
                });
            }
            else if (cmd.equals("oct")) { // Octal button (converts decimal digits to octal value)
                buttons.add(current -> Long.parseLong(Long.toString(current, 8)));
            }
            else if (cmd.equals("bksp")) { // Backspace button (removes the last digit)
                buttons.add(current -> (current < 10) ? 0L : current / 10);
            }
            else {
                // Append button [A]
                String appendVal = cmd;
                buttons.add(current -> {
                    if (current == 0) return Long.parseLong(appendVal);
                    return Long.parseLong(String.valueOf(current) + appendVal);
                });
            }
        }

        return buttons;
    }

    /**
     * Performs a search limited to depth 3 to find all reachable numbers with the buttons actions,
     * and calculate the sum of this numbers.
     *
     * @param buttons List of the available buttons (interfaces) on the microwave.
     * @return The sum of all unique numbers reached within the 3 action of the buttons.
     */
    private static long calculateReachableSum(List<ButtonAction> buttons) {
        Set<Long> allReachedNumbers = new HashSet<>();
        Set<Long> currentLevel = new HashSet<>();
        allReachedNumbers.add(0L);
        currentLevel.add(0L);

        for (int depth = 1; depth <= 3; depth++) {
            Set<Long> nextLevel = new HashSet<>();
            for (Long currentVal : currentLevel) {
                for (ButtonAction button : buttons) {
                    long result = button.apply(currentVal);
                    nextLevel.add(result);
                    allReachedNumbers.add(result);
                }
            }

            currentLevel = nextLevel;
        }

        // Sum up all unique numbers found in the set
        return allReachedNumbers.stream().mapToLong(Long::longValue).sum();
    }
}
