export async function day10_alt() {
    // Credits to Arnau @zooky12
    const path = "day-10/input.txt";
    const file = String(await Bun.file(path).text()).trim();
    const wall = "#";
    const Maping = {
        "#":-1,
        "@":-2,
        "S":0,
        ".":-3
    } as const;
    const splitColumns=(laverinths:string):number[][][]=>{
        const laverinthLines = laverinths.split("\n");
        const separations = [0];
        for(let i = 1; i<laverinthLines[1].length-1; i++){
            if(laverinthLines[1][i]===wall){
                if(!laverinthLines.find(line=>line[i]!=="#")){
                    separations.push(i);
                }
            }
        }
        separations.push(laverinthLines[1].length-1);
        const separatedLaverinths:number[][][] = [];
        for(let i = 1; i < separations.length; i++){
            separatedLaverinths[i-1] = laverinthLines.map(
                s=>s.slice(separations[i-1],separations[i]+1)
                .split("").map(s=>Maping[s as keyof typeof Maping]));
        }
        return separatedLaverinths;
    }

    const nextSteps=(pos:[number,number]):[number,number][]=>{
        return [[pos[0]-1,pos[1]],[pos[0],pos[1]+1],[pos[0]+1,pos[1]],[pos[0],pos[1]-1]];
    }
    const solveMaze=(laverinth:number[][]):number=>{
        const candidates:[number,number][] = [[laverinth.length-2,laverinth[0].length-2]];
        const exit:[number,number] = [1,1];
        let step = 0;

        while(laverinth[exit[0]][exit[1]] === -2){
            step++;
            [...candidates].forEach(candidate=>{
                candidates.shift();
                nextSteps(candidate).forEach(neighbour=>{
                    const neighbourValue = laverinth[neighbour[0]][neighbour[1]]
                    if(neighbourValue !== -1
                        && (neighbourValue > step || neighbourValue < -1)
                    ){
                        laverinth[neighbour[0]][neighbour[1]] = step;
                        candidates.push(neighbour);
                    }
                })
            })
        }
        return step;
    }

    const input = file.split("\n\n");
    const maps=input.map(laverinths=>splitColumns(laverinths));
    const solution = maps.reduce((mult,maps)=>mult*maps.reduce((add,map)=>solveMaze(map)+add,0),1);
    //const solution = solveMaze(maps[2][1]);
    console.log(solution);
    //maps.forEach(maps=>{maps.forEach(map=>{map.forEach(line=>console.log(line));console.log()});console.log("---------------------------")});
}
