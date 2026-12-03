import { day1 } from './day-1/day1';
import { day1_2 } from './day-1/day1-2';
import { day1_alt } from './day-1/day1-alt';
import { day1_2_alt } from './day-1/day1-2-alt';
import { day1_alt2 } from './day-1/day1-alt2';
import { day1_2_alt2 } from './day-1/day1-2-alt2';
import { day2 } from './day-2/day2';
import { day2_2 } from './day-2/day2-2';
import { day2_2_alt } from './day-2/day2-2-alt';
import { day2_alt } from './day-2/day2-alt';
import { day2_alt2 } from './day-2/day2-alt2';
import { day2_2_alt2 } from './day-2/day2-2-alt2';
import { day3 } from './day-3/day3';
import { day3_alt } from './day-3/day3-alt';
import { day3_alt2 } from './day-3/day3-alt2';
import { day3_2 } from './day-3/day3-2';
import { day3_2_alt } from './day-3/day3-2-alt';
import { day3_2_alt2 } from './day-3/day3-2-alt2';

const daysFunctions: Function[][] = [
  [day1, day1_2, day1_alt, day1_2_alt, day1_alt2, day1_2_alt2],
  [day2, day2_2, day2_alt, day2_2_alt, day2_alt2, day2_2_alt2],
  [day3, day3_2, day3_2_alt, day3_2_alt2, day3_alt, day3_alt2],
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
