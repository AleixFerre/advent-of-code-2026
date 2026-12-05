export async function day5_alt() {
  // Credits to Arnau @zooky12
  const path = 'day-5/input.txt';
  const file: string = await Bun.file(path).text();
  const iterations = 3;

  const buttonArr: Fn[] = file.split(' ').map(button => makeFunction(button));
  const solutions = new Map<number, boolean>();
  solutions.set(0, false);

  for (let i = 0; i < iterations; i++) {
    // Do X iterations
    [...solutions]
      .filter(a => !a[1])
      .forEach(solution => {
        // iterate each unexplored number
        buttonArr.forEach(buttonFunction => {
          // iterate each button
          let result = buttonFunction(solution[0]); // execute button
          if (!solutions.has(result)) {
            // test if it has been seen
            solutions.set(result, false); // add number to set
          }
        });
        solutions.set(solution[0], true);
      });
  }
  console.log([...solutions].reduce((val, solution) => solution[0] + val, 0));
}

type Fn = (x: number) => number;
//Posible functions
const makeAppend =
  (n: number): Fn =>
  x =>
    x * 10 + n;
const makeMult =
  (n: number): Fn =>
  x =>
    x * n;
const makeDiv =
  (n: number): Fn =>
  x =>
    Math.trunc(x / n);
const replace =
  (n: number, m: number): Fn =>
  x =>
    Number(x.toString().replaceAll(n.toString(), m.toString()));
const octal = (x: number) => Number(x.toString(8));
const bksp = (x: number) => Math.trunc(x / 10);

const makeFunction = (button: string): Fn => {
  switch (true) {
    case /\[\d\]/.test(button): //Append button
      return makeAppend(Number(button.match(/\d/g)));

    case /\[\*\d\]/.test(button): //Multiplication button
      return makeMult(Number(button.match(/\d/g)));

    case /\[\/\d\]/.test(button): //Division button
      return makeDiv(Number(button.match(/\d/g)));

    case /\[\d->\d\]/.test(button): //Replace button
      return replace(
        Number(button.match(/\d/g)?.[0]),
        Number(button.match(/\d/g)?.[1])
      );

    case /\[oct\]/.test(button): //Octal button
      return octal;

    case /\[bksp\]/.test(button): //Backspace button
      return bksp;

    default:
      console.log('BUTTON NOT FOUND');
      break;
  }
};
