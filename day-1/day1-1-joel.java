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
