export async function day7_alt() {
    // Credits to Arnau @zooky12
    const path = "day-7/input.txt";
    const file = String(await Bun.file(path).text()).trim();
    const input = file.split("\n");
    const positions = new Map<string,Instruction>();
    const addPosition = (name:string,posF:PosFn,found:boolean=false):Instruction=>{
        const aux = positions.get(name);
        if(!aux)positions.set(name,new Instruction([posF],found));
        else if (found) {
            aux.posF=[posF];
            aux.found=true;
        }
        else if (aux.found) return positions.get(name)!;
        else aux.posF.push(posF);
        return positions.get(name)!;
    }
    const fillIfEmpty = (name:string):Instruction => {
        const aux = positions.get(name);
        if(!aux) positions.set(name,new Instruction([]));
        return positions.get(name)!;
    }
    const readInstruction=(instruction:string)=>{
        const aux = instruction.split(" ");
        switch (true) {
            case /at/.test(instruction):
                addPosition(aux[0],posAt(Position.fromString(aux[3])),true);
                break;
            case /from/.test(instruction):
                const pos = Position.fromString(aux[2]);
                const insA = fillIfEmpty(aux[4]);
                const insB = addPosition(aux[0],posFrom(insA.getPosition,pos));
                //addPosition(aux[4],posFrom(insB.getPosition,pos.invert()));
                break;
            case /between/.test(instruction):
                const insC = fillIfEmpty(aux[3]);
                const insD = fillIfEmpty(aux[5]);
                const insE = addPosition(aux[0],posBetween(insD.getPosition,insC.getPosition));
                //addPosition(aux[3],posMirror(insD.getPosition,insE.getPosition));
                //addPosition(aux[5],posMirror(insC.getPosition,insE.getPosition));
                break;
            default:
                break;
        }
    }

    input.forEach(instruction=>readInstruction(instruction));

    console.log(positions.get("SHOVEL")!.getPosition().toString());

}
class Instruction{
    constructor(public posF:PosFn[],public found:boolean=false){}
    getPosition = ():Position=>{
        if(this.found) return this.posF[0]();
        else {
            //console.log(this.posF.length);
            if(this.posF.length<=0){console.log("MECORRO!");return new Position(0,0);}
            const auxF = this.posF.shift();
            this.posF.push(auxF!);
            const aux = auxF!();
            this.posF = [posAt(aux)];
            this.found = true;
            //console.log("-"+aux.toString());
            return aux;
        }
        //console.log("CALCULATING");
    }
}

type PosFn = () => Position;
const posAt = (pos: Position): PosFn => () => pos;
const posFrom = (pos: PosFn,dis: Position): PosFn => () => pos().add(dis);
const posBetween = (posA:PosFn,posB:PosFn): PosFn => () => {
    //console.log("EXECUTING BETWEEN");
    return (posA().add(posB())).divide(2);}
const posMirror = (pos:PosFn,mid:PosFn): PosFn => () => {
    //console.log("EXECUTING MIRROR");
    return mid().add((mid().subtract(pos())));
}

class Position {
    constructor(public x: number,public y: number) {}
    add(other: Position): Position {
        return new Position(this.x + other.x,this.y + other.y);
    }
    invert(){
        return new Position(-this.x, -this.y);
    }
    subtract(other: Position): Position {
        return new Position(this.x - other.x,this.y - other.y);
    }
    multiply(scalar: number): Position {
        return new Position(this.x * scalar,this.y * scalar);
    }
    divide(scalar: number): Position {
        return new Position(this.x / scalar,this.y / scalar);
    }
    toString(): string {
        return `${this.x},${this.y}`;
    }
    static fromString = (s:string)=>{
        const aux = s.split(",");
        return(new Position(Number(aux[0]),Number(aux[1])));
    }
}
