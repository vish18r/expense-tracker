export const grid={gutter:20,step:8,header:56,row:56,icon:40,radius:20} as const;
export function layoutMetrics(width:number,fontScale:number,bottom:number){
 const compact=width/fontScale<330;
 return {compact,contentWidth:Math.max(0,width-2*grid.gutter),bottom:bottom+24,
  tabBottom:Math.max(10,bottom)+64+12+46+16,
  rowHeight:Math.max(grid.row,Math.ceil((fontScale*24+24)/8)*8)};
}
