export async function day5_2_alt() {
    // Credits to Arnau @zooky12
    const path = "day-5/input.txt";
    const file:string = await Bun.file(path).text();
    const maxNumber = 10000;

    const buttonArr:Fn[] = file.split(" ").map(button => makeFunction(button))
    const solutions = new Set<number>();
    const exploredSolutions = new Set<number>();
    solutions.add(0);

    solutions.forEach(solution => { // iterate each unexplored number
        buttonArr.forEach(buttonFunction => { // iterate each button
            let result = buttonFunction(solution); // execute button
            if (!exploredSolutions.has(result) && result < maxNumber){ // test if it has been seen or if its over limit
                solutions.add(result) // add number to set
            }
        })
        exploredSolutions.add(solution); // check number as explored
        solutions.delete(solution);
    })
    console.log([...exploredSolutions].reduce((val,solution)=>solution+val,0));
}


type Fn = (x: number) => number;

//Posible buttons
const makeAppend = (n: number): Fn => (x) => x * 10 + n;
const makeMult = (n: number): Fn => (x) => x * n;
const makeDiv = (n: number): Fn => (x) => Math.trunc(x / n);
const replace = (n: number,m:number): Fn => (x) => Number(x.toString().replaceAll(n.toString(),m.toString()));
const octal =  (x:number) => Number(x.toString(8));
const bksp = (x:number) => Math.trunc(x / 10);


const makeFunction = (button: string): Fn => {
    switch (true) {
        case /\[\d\]/.test(button): //Append button
            return makeAppend(Number(button.match(/\d/g)));

        case /\[\*\d\]/.test(button): //Multiplication button
            return makeMult(Number(button.match(/\d/g)));

        case /\[\/\d\]/.test(button): //Division button
            return makeDiv(Number(button.match(/\d/g)));

        case /\[\d->\d\]/.test(button): //Replace button
            return replace(Number(button.match(/\d/g)?.[0]),Number(button.match(/\d/g)?.[1]));

        case /\[oct\]/.test(button): //Octal button
            return octal;

        case /\[bksp\]/.test(button): //Backspace button
            return bksp;

        default:
            console.log("BUTTON NOT FOUND");
            break;
    }
};
