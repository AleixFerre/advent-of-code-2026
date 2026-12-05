public class AOC26_D1_P1 {
    public static void main(String[] args) {

        String filePath = "/home/joel/Escriptori/AdventOfCode/AOC26/Inputs/D1_Input.txt";

        try {
            List<Map.Entry<String, Long>> top3 = findTopThreeIds(filePath);

            long IdsMultiplied = top3.stream()
                                 .mapToLong(entry -> Long.parseLong(entry.getKey()))
                                 .reduce(1L, (a, b) -> a * b);

            System.out.println("The 3 most frequently occurring IDs multiplied: " + IdsMultiplied);

        } catch (IOException e) {
            System.err.println("Error reading the file: " + e.getMessage());
        }

    }

    public static List<Map.Entry<String, Long>> findTopThreeIds(String filePath) throws IOException {

        try (Stream<String> lines = Files.lines(Paths.get(filePath))) {

            Map<String, Long> counts = lines
                .filter(line -> !line.trim().isEmpty())
                .collect(Collectors.groupingBy(
                    Function.identity(),
                    Collectors.counting()
                ));

            return counts.entrySet()
                .stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .limit(3)
                .collect(Collectors.toList());
        }
    }
}
