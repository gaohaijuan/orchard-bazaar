export const H = `(()=>{ if (globalThis.__ph) return 'ok'; const K=innerWidth/cc.view.getVisibleSize().width; const VH=cc.view.getVisibleSize().height;
 const page=()=>gsDebug.ui.current.page;
 const ropesNode=()=>{let r; const w=(n)=>{ if(n.name==='ropes') r=n; n.children.forEach(w)}; w(cc.director.getScene()); return r;};
 const css=(n)=>[n.worldPosition.x*K,(VH-n.worldPosition.y)*K];
 globalThis.__ph={ page, css,
   rope:(i)=>ropesNode().children.find(n=>n.name==='rope'+i),
   cell:(i,k)=>{const r=__ph.rope(i); const f=r&&r.children.find(n=>n.name==='f'+k); return f?css(f):(r?css(r):null)},
   ropeTop:(i)=>{const r=__ph.rope(i); const p=r.children.find(n=>n.name==='pot'); return css(p)},
   solver:null };
 return System.import('chunks:///_virtual/solver.ts').then(m=>{__ph.solver=m; return 'loaded'}); })()`;
export async function hint(ev, budget = 4000) { return ev(`__ph.solver.hint(__ph.page().s, ${budget})`); }
export async function busy(ev) { return ev(`__ph.page().board.busy`); }
