export async function day9_alt() {
    // Credits to Arnau @zooky12
    const path = "day-9/input.txt";
    const file = String(await Bun.file(path).text()).trim();

    const length = (file.match(/\n/g)??"").length;
    const width = file.indexOf("\n")||1;
    const input = file.replaceAll("\n","");

    const Connections = {
        ".": 0b0000,
        "#": -1,
        "F": 0b0110,
        "7": 0b0011,
        "L": 0b1100,
        "J": 0b1001,
        "|": 0b1010,
        "-": 0b0101,
    } as const;
    type Connection = typeof Connections[keyof typeof Connections];
    const Values = {
        0b0110: 5,
        0b0011: 7,
        0b1100: 11,
        0b1001: 13,
        0b1010: 2,
        0b0101: 3,
    } as const;
    type Value = typeof Values[keyof typeof Values];

    const findNeighbours = (pos:number):number[]=>{
        const neighbours:number[] = [];
        const x = Math.trunc(pos/width);
        const y = pos%width;
        if(x!==0)neighbours.push(pos-width);
        if(x!==length)neighbours.push(pos+1);
        if(y!==width)neighbours.push(pos+width);
        if(y!==0)neighbours.push(pos-1);
        return neighbours;
    }
    const lookAround = (pos:number):[Connection,Connection,Connection,Connection] => {
        const x = Math.trunc(pos/width);
        const y = pos%width;
        const N = x===0?-1:mainboard[pos-width];
        const S = x===length?-1:mainboard[pos+width];
        const E = y===width-1?-1:mainboard[pos+1];
        const W = y===0?-1:mainboard[pos-1];
        //console.log(pos,x,y,[N,E,S,W])
        return [N,E,S,W];
    }
    const blockOrConnect = (tile:Connection,dir:number):number=>{
        if(tile === -1) return -1;
        if(tile === 0) return 0;
        return (tile & (1 << 3-dir)) === 0 ? -1:1;
    }
    const blocksAndConnects = (pos:number):[number,number,number,number]=>{
        const neighbours = lookAround(pos);
        return [blockOrConnect(neighbours[0],2),
                blockOrConnect(neighbours[1],3),
                blockOrConnect(neighbours[2],0),
                blockOrConnect(neighbours[3],1)]
    }
    const candidateBinarization = (conns:[number,number,number,number]):Connection=>{
        const limitTypeBlocked = conns.reduce((add,c)=>c===-1?add+1:add,0)===2;
        const bits = limitTypeBlocked?((conns[3]===-1?0:1)+(conns[2]===-1?0:1)*2+
                    (conns[1]===-1?0:1)*4+(conns[0]===-1?0:1)*8):
                    (conns[3]===1?1:0)+(conns[2]===1?1:0)*2+
                    (conns[1]===1?1:0)*4+(conns[0]===1?1:0)*8;
        if(Object.values(Connections).includes(bits as Connection)){
            return bits as Connection;
        }
        return 0;
    }
    const isCandidate = (conns:[number,number,number,number]):boolean=>{
        let c = 0;
        let b = 0;
        conns.forEach(conn=>{conn===1?c++:conn===0?0:b++});
        return (c===2||b===2)
    }
    const setCandidate = (pos:number)=>{
        if(mainboard[pos]!==0)return;
        const conns = blocksAndConnects(pos);
        if(!isCandidate(conns))return;
        mainboard[pos] = candidateBinarization(conns);
        findNeighbours(pos).forEach(neigbour=>{
            setCandidate(neigbour);
        })
    }
    const printTimeValue = (n: number, pos: number): number => {
        if (!(n in Values)) return 0;
        const x = Math.trunc(pos / width);
        const y = pos % width;
        return (1 + x + y * 1000) * Values[n as keyof typeof Values];
    };

    const mainboard = [...input].map(a => Connections[a as keyof typeof Connections]);
    mainboard.forEach((_,i)=>{setCandidate(i)});
    const printTime = mainboard.reduce((add,n,i)=>add+printTimeValue(n,i),0)
    console.log(printTime);
}
