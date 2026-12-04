// Times a Java solution the way the reviews' `timeMs` is measured: the median
// of many runs on the real input, after a JIT warm-up.
//
// Copy this file to the scratchpad as JavaBench.java (never into the repo),
// paste the solution's methods where marked, unchanged, and make run(path)
// call them on `path`. Joel's files hard-code a path on his machine and often
// do the work in main: only swap that path for `path` and move main's body
// into run(); never touch the algorithm. Whatever it prints is captured and
// its last line is reported as the answer.
//
// Run it with the JDK's single-file launcher (no javac step), from the repo root:
//   "/c/Program Files/Java/jdk-21/bin/java" <scratchpad>/JavaBench.java day-N/input.txt [warmup=200] [runs=50]
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.function.*;
import java.util.stream.*;

public class JavaBench {

    // ==== The solution's code, pasted unchanged (classes become static nested ones) ====

    // ==== Run it on `path`, printing the answer as the solution does ====
    static void run(String path) throws Exception {
        throw new UnsupportedOperationException("Call the pasted solution on `path` here");
    }

    public static void main(String[] args) throws Exception {
        String path = args[0];
        int warmup = args.length > 1 ? Integer.parseInt(args[1]) : 200;
        int runs = args.length > 2 ? Integer.parseInt(args[2]) : 50;

        PrintStream console = System.out;
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        System.setOut(new PrintStream(captured, true));
        double[] times = new double[runs];
        try {
            for (int i = 0; i < warmup; i++) run(path);
            for (int i = 0; i < runs; i++) {
                captured.reset();
                long start = System.nanoTime();
                run(path);
                times[i] = (System.nanoTime() - start) / 1e6;
            }
        } finally {
            System.setOut(console);
        }

        String[] lines = captured.toString().trim().split("\\R");
        Arrays.sort(times);
        double median = runs % 2 == 1 ? times[runs / 2] : (times[runs / 2 - 1] + times[runs / 2]) / 2;
        System.out.printf("answer  %s%n", lines[lines.length - 1]);
        System.out.printf(Locale.ROOT, "median  %.3f ms (min %.3f, max %.3f; %d runs after %d warm-up)%n", median, times[0], times[runs - 1], runs, warmup);
    }
}
