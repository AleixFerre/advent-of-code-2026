public class AOC26_D2_P2 {

    public static List<Character> waypointPatternColors = Arrays.asList('r', 'o', 'y', 'g', 'b', 'v');
    public static int sizePattern = waypointPatternColors.size();

    public static void main(String[] args){
        try {

            Path path = Paths.get("/home/joel/Escriptori/AdventOfCode/AOC26/Inputs/D2_Input.txt");

            String instructions = Files.readString(path).trim();
            StringBuilder sb = new StringBuilder(instructions);

            long totalDistanceRobot = 0;
            int currentPosIdx = 0;

            while(instructions.length() > 0) {

                for (int ranking = 1; ranking <= sizePattern; ranking++) {

                    int posBestInRanking = instructions.indexOf(charAtMaxDistanceAtRanking(waypointPatternColors.get(currentPosIdx), ranking));

                    if(posBestInRanking != -1){

                        int nextPos = waypointPatternColors.indexOf(instructions.charAt(posBestInRanking));

                        int distanceMoved = (nextPos - currentPosIdx + sizePattern) % sizePattern;
                        if (distanceMoved == 0) { distanceMoved = sizePattern; }

                        totalDistanceRobot += distanceMoved;
                        currentPosIdx = nextPos;

                        sb.deleteCharAt(posBestInRanking);
                        instructions = sb.toString();

                        break;
                    }
                }
            }

            System.out.println("Total distance traveled: " + totalDistanceRobot);

        } catch (IOException e) {
            System.err.println("Error al leer el archivo: " + e.getMessage());
        } catch (Exception e) {
            System.err.println("Ocurrió un error inesperado: " + e.getMessage());
        }
    }

    public static char charAtMaxDistanceAtRanking(Character c, int nextBestPos){

        int currentPosIdx = waypointPatternColors.indexOf(c);

        return waypointPatternColors.get((currentPosIdx - nextBestPos  + sizePattern + 1) % sizePattern);
    }
}
