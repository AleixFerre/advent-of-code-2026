import { MinPriorityQueue } from "@datastructures-js/priority-queue";
export async function day10_2_alt() {
    // Credits to Arnau @zooky12
    const path = "day-10/input.txt";
    const file = String(await Bun.file(path).text()).trim();
    const wall = "#";
    type State = {
        positions: [number,number][];
        cost: number;
        steps: number;
    };
    function stateKey(positions: State["positions"]): string {
        return JSON.stringify(positions);
    }
    function addState(state: State,visited:Map<string,number>,queue:MinPriorityQueue<State>) {
        const key = stateKey(state.positions);

        if (visited.has(key)&&(visited.get(key)!<=state.cost)) return;

        visited.set(key,state.cost);
        queue.enqueue(state);
    }
    const Maping = {
        "#":-1,
        "@":-2,
        "S":0,
        ".":-3
    } as const;
    const splitColumns=(mazes:string):number[][][]=>{
        const mazeLines = mazes.split("\n");
        const separations = [0];
        for(let i = 1; i<mazeLines[1].length-1; i++){
            if(mazeLines[1][i]===wall){
                if(!mazeLines.find(line=>line[i]!=="#")){
                    separations.push(i);
                }
            }
        }
        separations.push(mazeLines[1].length-1);
        const separatedmazes:number[][][] = [];
        for(let i = 1; i < separations.length; i++){
            separatedmazes[i-1] = mazeLines.map(
                s=>s.slice(separations[i-1],separations[i]+1)
                .split("").map(s=>Maping[s as keyof typeof Maping]));
        }
        return separatedmazes;
    }


    const nextSteps=(pos:[number,number]):[number,number][]=>{
        return [[pos[0]-1,pos[1]],[pos[0],pos[1]+1],[pos[0]+1,pos[1]],[pos[0],pos[1]-1]];
    }
    const evaluateMaze=(maze:number[][])=>{
        const candidates:[number,number][] = [[maze.length-2,maze[0].length-2]];
        const exit:[number,number] = [1,1];
        let step = 0;

        while(candidates.length!=0){
            step++;
            [...candidates].forEach(candidate=>{
                candidates.shift();
                nextSteps(candidate).forEach(neighbour=>{
                    const neighbourValue = maze[neighbour[0]][neighbour[1]]
                    if(neighbourValue !== -1
                        && (neighbourValue > step || neighbourValue < -1)
                    ){
                        maze[neighbour[0]][neighbour[1]] = step;
                        candidates.push(neighbour);
                    }
                })
            })
        }
    }
    const moveInMaze=(maze:number[][],pos:[number,number],dir:number):[number,number]=>{
        const displacement = dir===1?[-1,0]:dir===2?[0,1]:dir===3?[1,0]:[0,-1];
        const nextStep:[number,number] = [pos[0]+displacement[0],pos[1]+displacement[1]];
        return maze[nextStep[0]][nextStep[1]] === -1? pos:nextStep;
    }

    const formatCadidate=(positions:[number,number][],mazes:number[][][],steps:number):State=>{
        const evaluation = Math.max(...positions.map((pos,i)=>mazes[i][pos[0]][pos[1]]));
        return {positions:positions,cost:(evaluation + steps),steps:steps};
    }
    const solveMultipleMazes=(mazes:number[][][]):number=>{
        const candidates = new MinPriorityQueue<State>(
            (state: State) => state.cost
        );
        const visited = new Map<string,number>();
        addState(formatCadidate(mazes.map(_=>[1,1]),mazes,0),visited,candidates);
        while(!candidates.isEmpty()){
            const candidate = candidates.dequeue()!;
            const key = stateKey(candidate.positions);
            for(let dir = 0; dir < 4; dir++){
                const nextCandidate = formatCadidate(candidate.positions.map((pos,i)=>moveInMaze(mazes[i],pos,dir)),mazes,candidate.steps+1);
                if(nextCandidate.steps===nextCandidate.cost){
                    return nextCandidate.steps;
                }
                addState(nextCandidate, visited, candidates);
            }
        }
        return 0;
    }

    const input = file.split("\n\n");
    const maps=input.map(mazes=>splitColumns(mazes));
    maps.forEach(mazes=>mazes.forEach(maze=>evaluateMaze(maze)));
    //const solution = maps.map((mazes)=>solveMultipleMazes(mazes));
    const solution = maps.reduce((mult,mazes)=>solveMultipleMazes(mazes)*mult,1);
    console.log(solution);
    //maps.forEach(maps=>{maps.forEach(map=>{map.forEach(line=>console.log(line));console.log()});console.log("---------------------------")});
}
