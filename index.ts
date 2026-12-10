import { day1 } from './day-1/day1-1-aleix';
import { day1_alt } from './day-1/day1-1-arnau';
import { day1_alt2 } from './day-1/day1-1-joel';
import { day1_reference } from './day-1/day1-1-reference';
import { day1_2 } from './day-1/day1-2-aleix';
import { day1_2_alt } from './day-1/day1-2-arnau';
import { day1_2_alt2 } from './day-1/day1-2-joel';
import { day1_2_reference } from './day-1/day1-2-reference';
import { day2 } from './day-2/day2-1-aleix';
import { day2_alt } from './day-2/day2-1-arnau';
import { day2_alt2 } from './day-2/day2-1-joel';
import { day2_reference } from './day-2/day2-1-reference';
import { day2_2 } from './day-2/day2-2-aleix';
import { day2_2_alt } from './day-2/day2-2-arnau';
import { day2_2_alt2 } from './day-2/day2-2-joel';
import { day2_2_reference } from './day-2/day2-2-reference';
import { day3 } from './day-3/day3-1-aleix';
import { day3_alt } from './day-3/day3-1-arnau';
import { day3_alt2 } from './day-3/day3-1-joel';
import { day3_reference } from './day-3/day3-1-reference';
import { day3_2 } from './day-3/day3-2-aleix';
import { day3_2_alt } from './day-3/day3-2-arnau';
import { day3_2_alt2 } from './day-3/day3-2-joel';
import { day3_2_reference } from './day-3/day3-2-reference';
import { day4 } from './day-4/day4-1-aleix';
import { day4_2 } from './day-4/day4-2-aleix';
import { day4_alt } from './day-4/day4-1-arnau';
import { day4_2_alt } from './day-4/day4-2-arnau';
import { day4_alt2 } from './day-4/day4-1-joel';
import { day4_2_alt2 } from './day-4/day4-2-joel';
import { day4_reference } from './day-4/day4-1-reference';
import { day4_2_reference } from './day-4/day4-2-reference';
import { day5 } from './day-5/day5-1-aleix';
import { day5_2 } from './day-5/day5-2-aleix';
import { day5_alt } from './day-5/day5-1-arnau';
import { day5_2_alt } from './day-5/day5-2-arnau';
import { day5_alt2 } from './day-5/day5-1-joel';
import { day5_2_alt2 } from './day-5/day5-2-joel';
import { day5_reference } from './day-5/day5-1-reference';
import { day5_2_reference } from './day-5/day5-2-reference';
import { day6 } from './day-6/day6-1-aleix';
import { day6_2 } from './day-6/day6-2-aleix';
import { day6_alt } from './day-6/day6-1-arnau';
import { day6_2_alt } from './day-6/day6-2-arnau';
import { day6_reference } from './day-6/day6-1-reference';
import { day6_2_reference } from './day-6/day6-2-reference';
import { day7 } from './day-7/day7-1-aleix';
import { day7_alt } from './day-7/day7-1-arnau';
import { day8 } from './day-8/day8-1-aleix';
import { day8_2 } from './day-8/day8-2-aleix';
import { day8_alt } from './day-8/day8-1-arnau';
import { day8_2_alt } from './day-8/day8-2-arnau';
import { day8_alt2 } from './day-8/day8-1-joel';
import { day9_alt } from './day-9/day9-1-arnau';
import { day10_alt } from './day-10/day10-1-arnau';
import { day10_2_alt } from './day-10/day10-2-arnau';
import { day7_reference } from './day-7/day7-1-reference';
import { day8_reference } from './day-8/day8-1-reference';
import { day8_2_reference } from './day-8/day8-2-reference';
import { day9_reference } from './day-9/day9-1-reference';
import { day10_reference } from './day-10/day10-1-reference';
import { day10_2_reference } from './day-10/day10-2-reference';

const daysFunctions: Function[][] = [
  [
    day1,
    day1_2,
    day1_alt,
    day1_2_alt,
    day1_alt2,
    day1_2_alt2,
    day1_reference,
    day1_2_reference,
  ],
  [
    day2,
    day2_2,
    day2_alt,
    day2_2_alt,
    day2_alt2,
    day2_2_alt2,
    day2_reference,
    day2_2_reference,
  ],
  [
    day3,
    day3_2,
    day3_2_alt,
    day3_2_alt2,
    day3_alt,
    day3_alt2,
    day3_reference,
    day3_2_reference,
  ],
  [
    day4,
    day4_2,
    day4_alt,
    day4_2_alt,
    day4_alt2,
    day4_2_alt2,
    day4_reference,
    day4_2_reference,
  ],
  [
    day5,
    day5_2,
    day5_alt,
    day5_2_alt,
    day5_alt2,
    day5_2_alt2,
    day5_reference,
    day5_2_reference,
  ],
  [
    day6,
    day6_2,
    day6_alt,
    day6_2_alt,
    day6_reference,
    day6_2_reference,
  ],
  [day7, day7_alt, day7_reference],
  [day8, day8_2, day8_alt, day8_2_alt, day8_alt2, day8_reference, day8_2_reference],
  [day9_alt, day9_reference],
  [day10_alt, day10_2_alt, day10_reference, day10_2_reference],
];

const dayStr = Bun.env.DAY!;
const desiredDay = parseInt(dayStr) - 1;

const TOTAL_TIME_LABEL = 'Total time to complete';
console.time(TOTAL_TIME_LABEL);

if (0 <= desiredDay && desiredDay < daysFunctions.length) {
  await computeDay(desiredDay);
} else {
  await computeAllDays();
}
console.timeEnd(TOTAL_TIME_LABEL);

async function computeAllDays() {
  console.log('Computing all days');

  for (let i = 0; i < daysFunctions.length; i++) {
    console.log(`Results of Day ${i + 1}`);
    await computeDay(i);
  }
}

async function computeDay(index: number) {
  console.log(`\n--- Results of Day ${index + 1} --- \n`);
  for (let i = 0; i < daysFunctions[index].length; i++) {
    const DAY_TIMESTAMP = 'Duration P' + (i + 1);
    console.log(`-- Calculating problem ${i + 1} --`);
    console.time(DAY_TIMESTAMP);
    await daysFunctions[index][i]();
    console.timeEnd(DAY_TIMESTAMP);
  }
}
