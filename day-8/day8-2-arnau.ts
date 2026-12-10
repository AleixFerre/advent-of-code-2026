export async function day8_2_alt() {
    // Credits to Arnau @zooky12
    const path = "day-8/input.txt";
    const file = String(await Bun.file(path).text()).trim();
    const input = file.split("\n");
    const sequence = input[0].split(" ")[1];
    const start = Number(input[1].split(" ")[2])+100000000000000;
    const length = Number(input[2].split(" ")[2]);
    let solution = "";

    const inverseTriangularNumber = (n:number) => {
        return ((Math.sqrt(n*8+1)-1)/2);
    }
    const findOriginalLeter=(n:number,originalSequenceLength:number):number=>{
        if(n<=originalSequenceLength) return n-1;
        const aproxLeterPos = inverseTriangularNumber(n-originalSequenceLength-1)
        const truncAprox = Math.trunc(aproxLeterPos)
        const reminder = Math.trunc((aproxLeterPos-truncAprox)*(aproxLeterPos+1))-1;
        const leterPos = (truncAprox*2)-reminder;
        return findOriginalLeter(leterPos,originalSequenceLength);
    }

    for(let i = start; i<(length+start); i++){
        solution += sequence[findOriginalLeter(i,sequence.length)];
    }
    console.log(solution);
}
