import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import ReactDOM from 'react-dom/client';

const EMPTY = 0;
function deepCopy(g) { return g.map(r => [...r]); }

function getCandidates(grid, r, c) {
  if (grid[r][c] !== EMPTY) return new Set();
  const used = new Set();
  for (let i = 0; i < 9; i++) { used.add(grid[r][i]); used.add(grid[i][c]); }
  const br = Math.floor(r/3)*3, bc = Math.floor(c/3)*3;
  for (let i = br; i < br+3; i++) for (let j = bc; j < bc+3; j++) used.add(grid[i][j]);
  const s = new Set();
  for (let n = 1; n <= 9; n++) if (!used.has(n)) s.add(n);
  return s;
}

// ============================================================
// SCHWÄBISCH
// ============================================================
const boxNames = ["obe links","obe Midde","obe rechts","Midde links","genau in dr Midde","Midde rechts","unde links","unde Midde","unde rechts"];
const encouragements = ["Sauber! 👏","Des isch fei gscheid!","Jawoll, so goht des!","Bassd scho!","Ha, genau!","Wunderbar gmacht!","So isch es richtig!","Du bisch en Fuchs!","Läuft bei dir!","Oifach guad!","So ka mr's macha!","Alle Achtung!"];
const wrongMessages = ["Hmmm, des stimmt net ganz... Gugge nochmal!","Oi oi oi, des passt net. Probier's nochmal!","Nee, des isch es net. Schau dir Zeile ond Spalte nochmal a.","Heiligs Blechle, des goht net da na! 🙈","Net ganz, aber koi Stress — mir lernet ja!","Do hots e Häggle... des isch net richtig."];
const hintIntros = ["Gugge mol da → ","Pass uff, jetzt kommt's → ","Also, guck her → ","Do schau → ","I zeig dr was → "];
function rp(a) { return a[Math.floor(Math.random()*a.length)]; }

// ============================================================
// STRATEGIES
// ============================================================
function findNakedSingle(grid) {
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    if (grid[r][c] !== EMPTY) continue;
    const cands = getCandidates(grid, r, c);
    if (cands.size === 1) {
      const val = [...cands][0];
      return { row:r, col:c, value:val, strategy:"Naked Single",
        explanation:`${rp(hintIntros)}Zeile ${r+1}, Spalte ${c+1} — do ka bloß noch die ${val} na! Alle andere Zahle send scho in dr Zeile, Spalte oder em Kästle drin. Des nennt mr an **Naked Single**.`,
        highlight:[{r,c,type:"target"}] };
    }
  }
  return null;
}

function findHiddenSingle(grid) {
  const units = [
    {name:"Kästle",en:"box",get:(i)=>{const br=Math.floor(i/3)*3,bc=(i%3)*3,c=[];for(let r=br;r<br+3;r++)for(let j=bc;j<bc+3;j++)c.push([r,j]);return c;}},
    {name:"Zeile",en:"row",get:(i)=>Array.from({length:9},(_,j)=>[i,j])},
    {name:"Spalte",en:"col",get:(i)=>Array.from({length:9},(_,j)=>[j,i])},
  ];
  for (const {name,en,get} of units) for (let idx=0;idx<9;idx++) {
    const cells=get(idx);
    for (let n=1;n<=9;n++) {
      if (cells.some(([r,c])=>grid[r][c]===n)) continue;
      const pos=cells.filter(([r,c])=>grid[r][c]===EMPTY&&getCandidates(grid,r,c).has(n));
      if (pos.length===1) {
        const [r,c]=pos[0];
        const label=en==="box"?`em Kästle ${boxNames[idx]}`:en==="row"?`dr Zeile ${r+1}`:`dr Spalte ${c+1}`;
        return { row:r, col:c, value:n, strategy:"Hidden Single",
          explanation:`${rp(hintIntros)}In ${label} ka die ${n} bloß an oi Stelle na — ond des isch Zeile ${r+1}, Spalte ${c+1}. Des isch a **Hidden Single**.`,
          highlight:[{r,c,type:"target"}, ...cells.filter(([cr,cc])=>!(cr===r&&cc===c)).map(([cr,cc])=>({r:cr,c:cc,type:"unit"}))] };
      }
    }
  }
  return null;
}

function findCrossHatch(grid) {
  const freq=Array(10).fill(0);
  for(let r=0;r<9;r++)for(let c=0;c<9;c++)if(grid[r][c]!==EMPTY)freq[grid[r][c]]++;
  const order=Array.from({length:9},(_,i)=>i+1).filter(n=>freq[n]<9).sort((a,b)=>freq[b]-freq[a]);
  for (const n of order) for (let box=0;box<9;box++) {
    const br=Math.floor(box/3)*3,bc=(box%3)*3;
    let has=false;
    for(let i=br;i<br+3;i++)for(let j=bc;j<bc+3;j++)if(grid[i][j]===n)has=true;
    if(has)continue;
    const pos=[];
    for(let i=br;i<br+3;i++)for(let j=bc;j<bc+3;j++)if(grid[i][j]===EMPTY&&getCandidates(grid,i,j).has(n))pos.push([i,j]);
    if(pos.length===1){
      const [r,c]=pos[0];
      return { row:r, col:c, value:n, strategy:"Cross-Hatching",
        explanation:`${rp(hintIntros)}Die ${n} kommt scho ${freq[n]}× vor. Em Kästle ${boxNames[box]} fehlt se no — bloß Zeile ${r+1}, Spalte ${c+1} bleibt übrig. Des isch **Cross-Hatching**!`,
        highlight:[{r,c,type:"target"}] };
    }
  }
  return null;
}

// Strategy 4: Naked Pairs
function findNakedPair(grid) {
  const units = [
    {name:"Zeile",en:"row",get:(i)=>Array.from({length:9},(_,j)=>[i,j])},
    {name:"Spalte",en:"col",get:(i)=>Array.from({length:9},(_,j)=>[j,i])},
    {name:"Kästle",en:"box",get:(i)=>{const br=Math.floor(i/3)*3,bc=(i%3)*3,c=[];for(let r=br;r<br+3;r++)for(let j=bc;j<bc+3;j++)c.push([r,j]);return c;}},
  ];
  for (const {name,en,get} of units) for (let idx=0;idx<9;idx++) {
    const cells=get(idx);
    const emptyCells=cells.filter(([r,c])=>grid[r][c]===EMPTY);
    // Find cells with exactly 2 candidates
    const pairs=emptyCells.map(([r,c])=>({r,c,cands:getCandidates(grid,r,c)})).filter(x=>x.cands.size===2);
    for (let i=0;i<pairs.length;i++) for (let j=i+1;j<pairs.length;j++) {
      const a=pairs[i],b=pairs[j];
      const aArr=[...a.cands],bArr=[...b.cands];
      if(aArr[0]===bArr[0]&&aArr[1]===bArr[1]) {
        // Found a naked pair — can we eliminate from other cells?
        const [n1,n2]=aArr;
        for (const [r,c] of emptyCells) {
          if((r===a.r&&c===a.c)||(r===b.r&&c===b.c))continue;
          const cc=getCandidates(grid,r,c);
          if(cc.has(n1)&&cc.size===1) continue; // would be naked single
          if(cc.has(n2)&&cc.size===1) continue;
          // If removing the pair values leaves exactly 1 candidate, we found a move
          const remaining=new Set(cc);
          remaining.delete(n1); remaining.delete(n2);
          if(remaining.size===1 && (cc.has(n1)||cc.has(n2))) {
            const val=[...remaining][0];
            const label=en==="box"?`em Kästle ${boxNames[idx]}`:en==="row"?`dr Zeile ${r+1}`:`dr Spalte ${c+1}`;
            return { row:r, col:c, value:val, strategy:"Naked Pair",
              explanation:`${rp(hintIntros)}In ${label} bildet ${n1} ond ${n2} a **Naked Pair** — die zwei Zahle ghöret in die Felder (${a.r+1},${a.c+1}) ond (${b.r+1},${b.c+1}). Des heißt in Zeile ${r+1}, Spalte ${c+1} bleibt nur noch die ${val} übrig!`,
              highlight:[{r,c,type:"target"},{r:a.r,c:a.c,type:"pair"},{r:b.r,c:b.c,type:"pair"}] };
          }
        }
      }
    }
  }
  return null;
}

function getHint(grid) {
  return findNakedSingle(grid) || findHiddenSingle(grid) || findCrossHatch(grid) || findNakedPair(grid) || null;
}

// Check if solvable with given strategy set
function isSolvableWith(puzzle, strategies) {
  const g = deepCopy(puzzle);
  let maxIter = 200;
  while (maxIter-- > 0) {
    let hasEmpty = false;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (g[r][c] === EMPTY) { hasEmpty = true; break; }
    if (!hasEmpty) return true;
    let h = null;
    for (const fn of strategies) { h = fn(g); if (h) break; }
    if (!h) return false;
    g[h.row][h.col] = h.value;
  }
  return false;
}

// Strategy sets per difficulty — each tier requires genuinely harder thinking
const STRATS_LEICHT = [findNakedSingle]; // only "last number standing"
const STRATS_MITTEL = [findNakedSingle, findHiddenSingle, findCrossHatch];
const STRATS_SCHWER = [findNakedSingle, findHiddenSingle, findCrossHatch, findNakedPair];

function getStratsForDifficulty(diff) {
  return diff === "leicht" ? STRATS_LEICHT : diff === "mittel" ? STRATS_MITTEL : STRATS_SCHWER;
}

// Backward compat wrapper
function isSolvableWithStrategies(puzzle) {
  return isSolvableWith(puzzle, STRATS_SCHWER);
}

// ============================================================
// GENERATOR
// ============================================================
function hasUniqueSolution(grid) {
  const g=deepCopy(grid); let count=0;
  function solve(){
    if(count>1)return;
    for(let r=0;r<9;r++)for(let c=0;c<9;c++){
      if(g[r][c]!==EMPTY)continue;
      const ca=getCandidates(g,r,c);
      for(const n of ca){g[r][c]=n;solve();if(count>1)return;g[r][c]=EMPTY;}
      return;
    }
    count++;
  }
  solve(); return count===1;
}

function generateFullGrid() {
  const grid=Array.from({length:9},()=>Array(9).fill(EMPTY));
  function fill(pos){
    if(pos===81)return true;
    const r=Math.floor(pos/9),c=pos%9;
    const nums=[1,2,3,4,5,6,7,8,9];
    for(let i=nums.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[nums[i],nums[j]]=[nums[j],nums[i]];}
    for(const n of nums){if(getCandidates(grid,r,c).has(n)){grid[r][c]=n;if(fill(pos+1))return true;grid[r][c]=EMPTY;}}
    return false;
  }
  fill(0); return grid;
}

function generatePuzzle(difficulty) {
  // Leicht: lots of givens, naked singles only — pure "what's missing?" logic
  // Mittel: fewer givens, need to scan rows/cols/boxes — hidden singles + cross-hatching
  // Schwer: fewest givens, need pair elimination — genuinely hard
  const target = difficulty==="leicht"?45:difficulty==="mittel"?33:25;
  const strats = getStratsForDifficulty(difficulty);
  let attempts = 0;
  while (attempts < 12) {
    attempts++;
    const full=generateFullGrid();
    const puzzle=deepCopy(full);
    const positions=[];
    for(let r=0;r<9;r++)for(let c=0;c<9;c++)positions.push([r,c]);
    for(let i=positions.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[positions[i],positions[j]]=[positions[j],positions[i]];}
    let given=81;
    for(const [r,c] of positions){
      if(given<=target)break;
      const backup=puzzle[r][c];
      puzzle[r][c]=EMPTY;
      if(hasUniqueSolution(puzzle)){given--;}
      else{puzzle[r][c]=backup;}
    }
    // Verify solvable with THIS difficulty's strategy set
    if(isSolvableWith(puzzle, strats)){
      // For mittel/schwer: also verify it actually NEEDS the harder strategies
      // (otherwise it plays like an easier level)
      if(difficulty==="mittel") {
        // Should NOT be solvable with only leicht strategies
        if(!isSolvableWith(puzzle, STRATS_LEICHT)) return {puzzle,solution:full,given};
        // If it is solvable with leicht, try to remove more cells
        for(const [r,c] of positions){
          if(puzzle[r][c]===EMPTY)continue;
          if(given<=target-3)break;
          const backup=puzzle[r][c];
          puzzle[r][c]=EMPTY;
          if(hasUniqueSolution(puzzle)&&isSolvableWith(puzzle,strats)){
            given--;
            if(!isSolvableWith(puzzle,STRATS_LEICHT)) return {puzzle,solution:full,given};
          } else { puzzle[r][c]=backup; }
        }
        return {puzzle,solution:full,given};
      }
      if(difficulty==="schwer") {
        if(!isSolvableWith(puzzle, STRATS_MITTEL)) return {puzzle,solution:full,given};
      }
      return {puzzle,solution:full,given};
    }
  }
  // Fallback: conservative generation
  const full=generateFullGrid();
  const puzzle=deepCopy(full);
  const positions=[];
  for(let r=0;r<9;r++)for(let c=0;c<9;c++)positions.push([r,c]);
  for(let i=positions.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[positions[i],positions[j]]=[positions[j],positions[i]];}
  let given=81;
  const safeTarget=Math.min(target,40);
  for(const [r,c] of positions){
    if(given<=safeTarget)break;
    const backup=puzzle[r][c];
    puzzle[r][c]=EMPTY;
    if(hasUniqueSolution(puzzle)&&isSolvableWith(puzzle,strats)){given--;}
    else{puzzle[r][c]=backup;}
  }
  return {puzzle,solution:full,given};
}

// ============================================================
// COLORS
// ============================================================
// Colours come from CSS variables in index.html (light paper by day, night when the phone is dark),
// the same family look as the other Sunflower World apps.
const C = {
  bg:"var(--bg)", surface:"var(--surface)", gridLine:"var(--grid-line)",
  gridBold:"var(--grid-bold)", cellBg:"var(--cell-bg)", cellGiven:"var(--cell-given)",
  cellUser:"var(--cell-user)", cellError:"var(--cell-error)", cellSelected:"var(--cell-selected)",
  accent:"var(--accent)", accentDim:"var(--accent-dim)", text:"var(--text)",
  textDim:"var(--text-dim)", hint:"var(--hint)", swabian:"var(--swabian)", pair:"var(--pair)",
};

// ============================================================
// CELL COMPONENT
// ============================================================
function Cell({ r, c, val, isGiven, hasError, sel, sameUnit, sameNum, hlType, candidates, manualNotes, highlightsOn, onClick }) {
  let bgColor = C.cellBg;
  if (hlType === "target") bgColor = "color-mix(in srgb, var(--hint) 20%, transparent)";
  else if (hlType === "pair") bgColor = "color-mix(in srgb, var(--pair) 15%, transparent)";
  else if (hlType === "unit") bgColor = "color-mix(in srgb, var(--accent) 6%, transparent)";
  else if (sel) bgColor = C.cellSelected;
  else if (highlightsOn && sameNum && val !== EMPTY) bgColor = "color-mix(in srgb, var(--accent) 10%, transparent)";
  else if (highlightsOn && sameUnit) bgColor = "color-mix(in srgb, var(--accent) 3%, transparent)";

  const hasNotes = manualNotes && manualNotes.size > 0;
  const showCands = candidates && candidates.size > 0;
  const notesToShow = hasNotes ? manualNotes : showCands ? candidates : null;

  return (
    <div onClick={onClick} onTouchEnd={(e)=>{e.preventDefault();onClick();}}
      style={{
        display:"flex", alignItems:"center", justifyContent:"center",
        background:bgColor,
        borderRight:c===8?"none":(c%3===2)?`2px solid ${C.gridBold}`:`0.5px solid ${C.gridLine}`,
        borderBottom:r===8?"none":(r%3===2)?`2px solid ${C.gridBold}`:`0.5px solid ${C.gridLine}`,
        position:"relative",
        fontSize:notesToShow?"0.5rem":"clamp(1rem, 5vw, 1.6rem)",
        fontWeight:isGiven?700:500,
        color:hasError?C.cellError:isGiven?C.cellGiven:hlType==="target"?C.hint:hlType==="pair"?C.pair:C.cellUser,
        lineHeight:1, touchAction:"manipulation", transition:"background 0.1s",
      }}>
      {val !== EMPTY ? val : notesToShow ? (
        <div style={{
          display:"grid", gridTemplateColumns:"repeat(3,1fr)", gridTemplateRows:"repeat(3,1fr)",
          width:"88%", height:"88%", alignItems:"center", justifyItems:"center",
          fontSize:"clamp(0.35rem, 1.8vw, 0.55rem)", color: hasNotes ? C.swabian : C.textDim, lineHeight:1,
        }}>
          {[1,2,3,4,5,6,7,8,9].map(n => (
            <span key={n} style={{opacity:notesToShow.has(n)?0.8:0}}>{n}</span>
          ))}
        </div>
      ) : null}
      {sel && <div style={{position:"absolute",inset:1,border:`2px solid ${C.accent}`,borderRadius:2,pointerEvents:"none"}}/>}
    </div>
  );
}

// ============================================================
// SETTINGS PANEL
// ============================================================
function SettingsPanel({ highlightsOn, setHighlightsOn, noteMode, setNoteMode, gridScale, setGridScale, onClose }) {
  return (
    <div style={{
      position:"fixed", inset:0, background:"rgba(0,0,0,0.7)", zIndex:100,
      display:"flex", alignItems:"center", justifyContent:"center",
      touchAction:"manipulation",
    }} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:C.surface, borderRadius:"24px", padding:"20px",
        width:"min(85vw, 360px)", border:`1px solid ${C.gridLine}`,
        boxShadow:"0 10px 40px rgba(0,0,0,0.5)",
      }}>
        <h2 style={{fontFamily:"Fraunces, Georgia, serif",fontWeight:400,fontSize:"1.5rem",color:C.text,marginBottom:"16px"}}>
          Eistellunga
        </h2>

        {/* Highlights toggle */}
        <div style={{marginBottom:"14px"}}>
          <div style={{fontSize:"0.92rem",color:C.text,marginBottom:"6px",fontWeight:600}}>
            Markierunge
          </div>
          <div style={{display:"flex",gap:"6px"}}>
            {[{key:true,label:"🎯 Assisted",desc:"Zeile/Spalte/Zahl markiert"},{key:false,label:"🧠 Training",desc:"Koi Hilfe, du musch selber gugge!"}].map(({key,label,desc})=>(
              <button key={String(key)} onClick={()=>setHighlightsOn(key)} style={{
                flex:1, padding:"8px 6px", borderRadius:"12px",
                background:highlightsOn===key?"color-mix(in srgb, var(--swabian) 15%, transparent)":C.cellBg,
                border:`1px solid ${highlightsOn===key?C.swabian:C.gridLine}`,
                color:highlightsOn===key?C.swabian:C.textDim,
                fontSize:"0.88rem", textAlign:"center",
              }}>
                <div style={{fontWeight:700}}>{label}</div>
                <div style={{fontSize:"0.78rem",marginTop:"3px",opacity:0.7}}>{desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Note mode */}
        <div style={{marginBottom:"14px"}}>
          <div style={{fontSize:"0.92rem",color:C.text,marginBottom:"6px",fontWeight:600}}>
            Notize-Modus
          </div>
          <div style={{display:"flex",gap:"6px"}}>
            {[
              {key:"off",label:"Aus",desc:"Koi Notize"},
              {key:"manual",label:"✏️ Selbst",desc:"Du schreibsch selber"},
              {key:"auto",label:"🤖 Vorlage",desc:"Auto-berechnet"},
            ].map(({key,label,desc})=>(
              <button key={key} onClick={()=>setNoteMode(key)} style={{
                flex:1, padding:"8px 4px", borderRadius:"12px",
                background:noteMode===key?"color-mix(in srgb, var(--accent) 12%, transparent)":C.cellBg,
                border:`1px solid ${noteMode===key?C.accent:C.gridLine}`,
                color:noteMode===key?C.accent:C.textDim,
                fontSize:"0.85rem", textAlign:"center",
              }}>
                <div style={{fontWeight:700}}>{label}</div>
                <div style={{fontSize:"0.75rem",marginTop:"2px",opacity:0.7}}>{desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Grid scale */}
        <div style={{marginBottom:"16px"}}>
          <div style={{fontSize:"0.92rem",color:C.text,marginBottom:"6px",fontWeight:600}}>
            Rätselgröße
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
            <span style={{fontSize:"0.88rem",color:C.textDim}}>A</span>
            <input type="range" min="80" max="100" value={gridScale}
              onChange={e=>setGridScale(Number(e.target.value))}
              style={{flex:1, accentColor:C.accent, height:"20px"}} />
            <span style={{fontSize:"0.85rem",color:C.textDim}}>A</span>
          </div>
          <div style={{textAlign:"center",fontSize:"0.78rem",color:C.textDim,marginTop:"2px"}}>
            {gridScale}%
          </div>
        </div>

        <button onClick={onClose} style={{
          width:"100%", padding:"10px", borderRadius:"12px",
          background:C.accentDim, color:C.accent,
          fontSize:"0.95rem", fontWeight:700,
        }}>Fertig</button>
      </div>
    </div>
  );
}

// ============================================================
// MAIN APP
// ============================================================
function App() {
  const [game, setGame] = useState(null);
  const [userGrid, setUserGrid] = useState(null);
  const [selected, setSelected] = useState(null);
  const [hint, setHint] = useState(null);
  const [messages, setMessages] = useState([
    {text:"Grüß Gott! I bin dein Sudoku-Meischter Kimchi. 🎓 Fang a neues Schpiel a! Drück uff a Feld, gib a Zahl ei, oder frag mi um an **Hinweis**. Über ⚙️ kasch du eischtelle ob Markierunge a oder aus send — im **Trainingsmodus** muß dein Kopf selber schaffe!"}
  ]);
  const [errors, setErrors] = useState(new Set());
  const [generating, setGenerating] = useState(false);
  const [difficulty, setDifficulty] = useState("mittel");
  const [hintsUsed, setHintsUsed] = useState(0);
  const [moveCount, setMoveCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [solved, setSolved] = useState(false);

  // Settings
  const [highlightsOn, setHighlightsOn] = useState(true);
  const [noteMode, setNoteMode] = useState("off"); // "off" | "manual" | "auto"
  const [gridScale, setGridScale] = useState(88);
  const [showSettings, setShowSettings] = useState(false);
  const [isNoteInput, setIsNoteInput] = useState(false); // for manual note toggle

  // Manual notes: [r][c] => Set of numbers
  const [manualNotes, setManualNotes] = useState(() =>
    Array.from({length:9}, ()=> Array.from({length:9}, ()=> new Set()))
  );

  const messagesEndRef = useRef(null);
  // scroll only the message box, not the whole page
  useEffect(()=>{const box=messagesEndRef.current?.closest(".msgs"); if(box) box.scrollTo({top:box.scrollHeight,behavior:"smooth"});},[messages]);

  // Prevent pull-to-refresh
  useEffect(()=>{
    const prevent=(e)=>{if(e.target.closest('.msgs'))return;e.preventDefault();};
    document.addEventListener('touchmove',prevent,{passive:false});
    return ()=>document.removeEventListener('touchmove',prevent);
  },[]);

  // Keyboard
  useEffect(()=>{
    const handler=(e)=>{
      if(!selected||!game||solved)return;
      const n=parseInt(e.key);
      if(n>=1&&n<=9)handleNumber(n);
      if(e.key==="Backspace"||e.key==="Delete"||e.key==="0")handleNumber(0);
      if(e.key==="ArrowUp"&&selected.r>0)setSelected({r:selected.r-1,c:selected.c});
      if(e.key==="ArrowDown"&&selected.r<8)setSelected({r:selected.r+1,c:selected.c});
      if(e.key==="ArrowLeft"&&selected.c>0)setSelected({r:selected.r,c:selected.c-1});
      if(e.key==="ArrowRight"&&selected.c<8)setSelected({r:selected.r,c:selected.c+1});
      if(e.key==="h"||e.key==="H")requestHint();
      if(e.key==="n"||e.key==="N")setIsNoteInput(p=>!p);
    };
    window.addEventListener("keydown",handler);
    return ()=>window.removeEventListener("keydown",handler);
  });

  const addMsg = useCallback((text)=>{
    setMessages(prev=>{const next=[...prev,{text}];return next.length>30?next.slice(-20):next;});
  },[]);

  const startGame = useCallback((diff)=>{
    setGenerating(true); setDifficulty(diff);
    setTimeout(()=>{
      const {puzzle,solution,given}=generatePuzzle(diff);
      setGame({puzzle:deepCopy(puzzle),solution,given,original:deepCopy(puzzle)});
      setUserGrid(deepCopy(puzzle));
      setSelected(null);setHint(null);setErrors(new Set());
      setHintsUsed(0);setMoveCount(0);setStreak(0);setSolved(false);setIsNoteInput(false);
      setManualNotes(Array.from({length:9},()=>Array.from({length:9},()=>new Set())));
      const dl=diff==="leicht"?"leichtes":diff==="mittel"?"mittleres":"schweres";
      const tips={
        leicht:"Des isch zum Aufwärme — such dir Zeile, Spalte oder Kästle wo bloß noch oi Zahl fehlt. Des send **Naked Singles**, die oifachschte Strategie!",
        mittel:"Jetzt musch du scho genauer gugge! **Hidden Singles** ond **Cross-Hatching** — welche Zahl kommt am häufigschte vor? Zeile ond Spalte abchecke!",
        schwer:"Des wird knackig! Du brauchsch au **Naked Pairs** — wenn zwei Felder sich zwei Zahle deile, blockiert des de Rest!",
      };
      setMessages([{text:`Auf geht's! 🎯 A ${dl} Puzzle — ${given} Zahle vorgegebe, ${81-given} musch du finde. ${tips[diff]}`}]);
      setGenerating(false);
    },80);
  },[]);

  const handleCellClick = useCallback((r,c)=>{
    if(!game||solved)return;
    setSelected({r,c}); setHint(null);
    if(navigator.vibrate)navigator.vibrate(5);
  },[game,solved]);

  const checkComplete = useCallback((grid,sol)=>{
    for(let i=0;i<9;i++)for(let j=0;j<9;j++)if(grid[i][j]!==sol[i][j])return false;
    return true;
  },[]);

  const handleNumber = useCallback((n)=>{
    if(!selected||!game||!userGrid||solved)return;
    const {r,c}=selected;
    if(game.original[r][c]!==EMPTY)return;

    // MANUAL NOTE MODE
    if(isNoteInput && noteMode==="manual" && n!==0) {
      if(userGrid[r][c]!==EMPTY) return; // can't note a filled cell
      setManualNotes(prev=>{
        const next=prev.map(row=>row.map(s=>new Set(s)));
        if(next[r][c].has(n)) next[r][c].delete(n);
        else next[r][c].add(n);
        return next;
      });
      if(navigator.vibrate)navigator.vibrate(3);
      return;
    }

    const newGrid=deepCopy(userGrid);
    const newErrors=new Set(errors);

    if(n===0){
      newGrid[r][c]=EMPTY; newErrors.delete(`${r},${c}`);
    } else {
      newGrid[r][c]=n; setMoveCount(prev=>prev+1);
      // Clear manual notes for this cell
      setManualNotes(prev=>{const next=prev.map(row=>row.map(s=>new Set(s)));next[r][c]=new Set();return next;});
      if(game.solution[r][c]!==n){
        newErrors.add(`${r},${c}`); setStreak(0);
        if(navigator.vibrate)navigator.vibrate([20,30,20]);
        if(Math.random()<0.35)addMsg(rp(wrongMessages));
      } else {
        newErrors.delete(`${r},${c}`);
        if(navigator.vibrate)navigator.vibrate(3);
        setStreak(prev=>{const s=prev+1;if(s>0&&s%5===0)addMsg(`${rp(encouragements)} ${s} richtige in Folge! 🔥`);return s;});
      }
    }
    setErrors(newErrors); setUserGrid(newGrid);

    if(n!==0&&checkComplete(newGrid,game.solution)){
      setSolved(true);
      if(navigator.vibrate)navigator.vibrate([50,50,50,50,100]);
      addMsg(`Heiligs Blechle! 🎉🎉🎉 Du hosch es gschafft! ${hintsUsed===0?"Ganz ohne Hinweis — Respekt!":"Mit "+hintsUsed+" Hinweis"+(hintsUsed>1?"e":"")+" — trotzdem sauber!"} Na los, nächschtes Rätsel!`);
    }
  },[selected,game,userGrid,errors,hintsUsed,solved,addMsg,checkComplete,isNoteInput,noteMode]);

  const requestHint = useCallback(()=>{
    if(!userGrid||!game||solved)return;
    const cleanGrid=deepCopy(userGrid);
    for(let r=0;r<9;r++)for(let c=0;c<9;c++)
      if(game.original[r][c]===EMPTY&&cleanGrid[r][c]!==EMPTY&&game.solution[r][c]!==cleanGrid[r][c])
        cleanGrid[r][c]=EMPTY;
    const h=getHint(cleanGrid);
    if(h){
      setHint(h);setHintsUsed(prev=>prev+1);setSelected({r:h.row,c:h.col});
      addMsg(`💡 ${h.explanation}`);
    } else {
      addMsg("Hmm, i find grad nix. Gugge ob du falsche Zahle drin hosch (die rote!) — die blockieret manchmal alles.");
    }
  },[userGrid,game,solved,addMsg]);

  const applyHint = useCallback(()=>{
    if(!hint||!userGrid||!game)return;
    const newGrid=deepCopy(userGrid);
    newGrid[hint.row][hint.col]=hint.value;
    setUserGrid(newGrid);
    const ne=new Set(errors);ne.delete(`${hint.row},${hint.col}`);setErrors(ne);
    // Clear notes for that cell
    setManualNotes(prev=>{const n=prev.map(row=>row.map(s=>new Set(s)));n[hint.row][hint.col]=new Set();return n;});
    const applied=hint; setHint(null);
    addMsg(`So, ${applied.value} isch gsetzt! ✓ Check drumrum — des isch dr **Ripple-Effekt**!`);
    if(checkComplete(newGrid,game.solution)){
      setSolved(true);
      if(navigator.vibrate)navigator.vibrate([50,50,50,50,100]);
      addMsg(`Heiligs Blechle! 🎉🎉🎉 Fertig!`);
    }
  },[hint,userGrid,game,errors,addMsg,checkComplete]);

  const getCellHighlight=(r,c)=>{if(!hint)return null;for(const h of hint.highlight)if(h.r===r&&h.c===c)return h.type;return null;};
  const isSelected=(r,c)=>selected&&selected.r===r&&selected.c===c;
  const isSameRowColBox=(r,c)=>{
    if(!selected)return false;
    return r===selected.r||c===selected.c||(Math.floor(r/3)===Math.floor(selected.r/3)&&Math.floor(c/3)===Math.floor(selected.c/3));
  };
  const isSameNumber=(r,c)=>{
    if(!selected||!userGrid)return false;
    const sv=userGrid[selected.r][selected.c];
    return sv!==EMPTY&&userGrid[r][c]===sv;
  };

  const numberCounts=useMemo(()=>{
    const c=Array(10).fill(0);
    if(userGrid)for(let r=0;r<9;r++)for(let c2=0;c2<9;c2++)if(userGrid[r][c2]!==EMPTY)c[userGrid[r][c2]]++;
    return c;
  },[userGrid]);

  const gw = `min(${gridScale}vw, ${Math.round(gridScale*4.5)}px)`;

  return (
    <div style={{
      height:"100dvh", width:"100vw",
      display:"flex", flexDirection:"column", alignItems:"center",
      justifyContent:"flex-start",
      padding:`env(safe-area-inset-top, 6px) 8px env(safe-area-inset-bottom, 6px) 8px`,
      overflow:"hidden", gap:"6px",
    }}>
      {showSettings && <SettingsPanel
        highlightsOn={highlightsOn} setHighlightsOn={setHighlightsOn}
        noteMode={noteMode} setNoteMode={setNoteMode}
        gridScale={gridScale} setGridScale={setGridScale}
        onClose={()=>setShowSettings(false)} />}

      {/* Header */}
      <div style={{display:"flex", alignItems:"center", justifyContent:"space-between", width:gw, flexShrink:0}}>
        <div>
          <h1 style={{
            fontFamily:"Fraunces, 'Noto Serif SC', Georgia, serif", fontSize:"clamp(1.25rem, 5.4vw, 1.6rem)", fontWeight:400, margin:0,
            color:C.text, lineHeight:1.1,
          }}>数独 Sudoku-Meischter</h1>
          <p style={{fontSize:"0.8rem",color:C.textDim,margin:0}}>
            schwäbisch denke · logisch löse
          </p>
        </div>
        <button onClick={()=>setShowSettings(true)} style={{
          background:C.surface, borderRadius:"12px", width:"44px", height:"44px", display:"grid", placeItems:"center",
          color:C.text, border:`1px solid ${C.gridLine}`,
        }} aria-label="Eistellunga"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg></button>
      </div>

      {/* Grid */}
      <div style={{
        width:gw, aspectRatio:"1",
        display:"grid", gridTemplateColumns:"repeat(9,1fr)", gridTemplateRows:"repeat(9,1fr)",
        border:`2px solid ${C.gridBold}`, borderRadius:"12px", overflow:"hidden",
        boxShadow:"var(--grid-shadow)", flexShrink:0,
      }}>
        {Array.from({length:81}).map((_,idx)=>{
          const r=Math.floor(idx/9),c=idx%9;
          const val=userGrid?userGrid[r][c]:0;
          const isGiven=game?game.original[r][c]!==EMPTY:false;
          return <Cell key={idx} r={r} c={c} val={val} isGiven={isGiven}
            hasError={errors.has(`${r},${c}`)}
            sel={isSelected(r,c)} sameUnit={isSameRowColBox(r,c)}
            sameNum={isSameNumber(r,c)} hlType={getCellHighlight(r,c)}
            candidates={noteMode==="auto"&&userGrid&&val===EMPTY?getCandidates(userGrid,r,c):null}
            manualNotes={noteMode==="manual"&&val===EMPTY?manualNotes[r][c]:null}
            highlightsOn={highlightsOn}
            onClick={()=>handleCellClick(r,c)}
          />;
        })}
      </div>

      {/* Number Pad */}
      <div style={{
        display:"grid", gridTemplateColumns:"repeat(10,1fr)", gap:"3px",
        width:gw, flexShrink:0,
      }}>
        {[1,2,3,4,5,6,7,8,9].map(n=>{
          const done=numberCounts[n]>=9;
          return (
            <button key={n} onClick={()=>handleNumber(n)} style={{
              height:"clamp(36px, 8.5vw, 46px)",
              background:done?"transparent":isNoteInput?"color-mix(in srgb, var(--swabian) 8%, transparent)":C.surface,
              border:`1px solid ${done?"transparent":isNoteInput?C.swabian:C.accentDim}`,
              borderRadius:"10px", color:done?C.textDim:isNoteInput?C.swabian:C.accent,
              fontSize:"clamp(0.85rem, 4vw, 1.2rem)", fontWeight:600,
              opacity:done?0.2:1, touchAction:"manipulation",
            }}>{n}</button>
          );
        })}
        <button onClick={()=>handleNumber(0)} style={{
          height:"clamp(36px, 8.5vw, 46px)",
          background:C.surface, border:`1px solid ${C.gridLine}`,
          borderRadius:"10px", color:C.textDim,
          fontSize:"clamp(0.7rem, 3vw, 0.9rem)", touchAction:"manipulation",
        }}>✕</button>
      </div>

      {/* Action Buttons */}
      <div style={{display:"flex", gap:"4px", width:gw, flexShrink:0}}>
        <button onClick={requestHint} disabled={!game||solved} style={{
          flex:3, padding:"9px 0",
          background:game&&!solved?C.accent:C.surface,
          borderRadius:"12px", color:game&&!solved?"var(--on-accent)":C.textDim,
          fontSize:"0.92rem", fontWeight:700,
          opacity:game&&!solved?1:0.4, touchAction:"manipulation",
        }}>💡 Hinweis</button>
        {hint && <button onClick={applyHint} style={{
          flex:2, padding:"9px 0",
          background:"color-mix(in srgb, var(--hint) 22%, var(--surface))", border:"1px solid var(--hint)",
          borderRadius:"12px", color:C.hint,
          fontSize:"0.92rem", fontWeight:700, touchAction:"manipulation",
        }}>✓ Eisetze</button>}
        {noteMode==="manual" && (
          <button onClick={()=>setIsNoteInput(p=>!p)} style={{
            flex:2, padding:"9px 0",
            background:isNoteInput?"color-mix(in srgb, var(--swabian) 15%, transparent)":C.surface,
            border:`1px solid ${isNoteInput?C.swabian:C.gridLine}`,
            borderRadius:"12px", color:isNoteInput?C.swabian:C.textDim,
            fontSize:"0.88rem", fontWeight:isNoteInput?700:400, touchAction:"manipulation",
          }}>{isNoteInput?"✏️ Notiz an":"✏️ Notiz"}</button>
        )}
      </div>

      {/* Spacer to prevent mis-taps */}
      <div style={{height:"4px", flexShrink:0}}/>

      {/* Teacher Messages */}
      <div className="msgs" style={{
        width:gw, flex:"1 1 auto",
        background:C.surface, borderRadius:"18px",
        border:`1px solid color-mix(in srgb, var(--swabian) 15%, transparent)`,
        overflowY:"auto", minHeight:0, touchAction:"pan-y",
      }}>
        {messages.map((msg,i)=>(
          <div key={i} style={{
            padding:"8px 12px",
            borderBottom:i<messages.length-1?`1px solid color-mix(in srgb, var(--swabian) 8%, transparent)`:"none",
            fontSize:"clamp(0.88rem, 3.6vw, 0.98rem)", lineHeight:1.5,
          }}>
            <span style={{color:C.swabian,fontWeight:800,fontSize:"0.85rem"}}>Meischter: </span>
            {msg.text.split("**").map((part,j)=>
              j%2===1?<strong key={j} style={{color:C.accent}}>{part}</strong>:<span key={j}>{part}</span>
            )}
          </div>
        ))}
        <div ref={messagesEndRef}/>
      </div>

      {/* New Game + Stats */}
      <div style={{width:gw, flexShrink:0, paddingBottom:"2px"}}>
        <div style={{display:"flex", gap:"4px", marginBottom:"3px"}}>
          {[{key:"leicht",label:"Leicht",emoji:"🌱"},{key:"mittel",label:"Mittel",emoji:"🔥"},{key:"schwer",label:"Schwer",emoji:"💀"}].map(({key,label,emoji})=>(
            <button key={key} onClick={()=>startGame(key)} disabled={generating} style={{
              flex:1, padding:"9px 0",
              background:difficulty===key&&game?"color-mix(in srgb, var(--swabian) 12%, transparent)":C.surface,
              border:`1px solid ${difficulty===key&&game?C.swabian:C.gridLine}`,
              borderRadius:"12px", color:difficulty===key&&game?C.swabian:C.textDim,
              fontSize:"0.9rem", fontWeight:700,
              touchAction:"manipulation",
            }}>{generating&&difficulty===key?"⏳":`${emoji} ${label}`}</button>
          ))}
        </div>
        {game&&<div style={{
          display:"flex", justifyContent:"center", gap:"12px",
          fontSize:"0.75rem", color:C.textDim,
        }}>
          <span>Züg {moveCount}</span>
          <span>Hinweis {hintsUsed}</span>
          <span>Serie {streak}🔥</span>
          <span>Vorgabe {game.given}</span>
          {!highlightsOn&&<span>🧠</span>}
        </div>}
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
