public class AOC26_D2_P1 {

    public static void main(String[] args){

        Path path = Paths.get("/home/joel/Escriptori/AdventOfCode/AOC26/Inputs/D2_Input.txt");

        try {

            List<Character> waypointPatternColors = Arrays.asList('r', 'o', 'y', 'g', 'b', 'v');

            String instructions = Files.readString(path).trim();

            long totalDistanceRobot = 0;
            int currentPosIdx = 0;
            int sizePattern = waypointPatternColors.size();

            for (int i = 0; i < instructions.length(); i++) {
                char nextChar = instructions.charAt(i);

                int nextIdx = waypointPatternColors.indexOf(nextChar);

                if (nextIdx != -1) {
                    int distanceMoved = (nextIdx - currentPosIdx + sizePattern) % sizePattern;

                    if (distanceMoved == 0) { distanceMoved = sizePattern; }

                    totalDistanceRobot += distanceMoved;
                    currentPosIdx = nextIdx;
                }
            }
            System.out.println("Total distance traveled: " + totalDistanceRobot);

        } catch (IOException e) {
            System.err.println("Error al leer el archivo: " + e.getMessage());
        } catch (Exception e) {
            System.err.println("Ocurrió un error inesperado: " + e.getMessage());
        }
    }
}
