// Do not use localeCompare for protocol-visible ordering: host locales differ.
export const compareText=(a,b)=>String(a)<String(b)?-1:String(a)>String(b)?1:0;
