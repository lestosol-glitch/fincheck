import { useState, useEffect, useRef } from "react";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc, onSnapshot } from "firebase/firestore";

// ============================================================
// FIREBASE CONFIG
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyCaEhyb7xQmNduTv42ibsHmSBTnW7fFTC8",
  authDomain: "fincheck-e0517.firebaseapp.com",
  projectId: "fincheck-e0517",
  storageBucket: "fincheck-e0517.firebasestorage.app",
  messagingSenderId: "555315515742",
  appId: "1:555315515742:web:f5e6a85bcc736d45de3fcf",
};
const fbApp = initializeApp(firebaseConfig);
const db    = getFirestore(fbApp);
const DATA_DOC = doc(db, "fincheck", "shared");

// ============================================================
// UTILITÁRIOS
// ============================================================
const AUTH_KEY = "fincheck_auth";
const COLORS = ["#1D9E75","#E24B4A","#185FA5","#BA7517","#534AB7","#D85A30","#D4537E","#639922","#888780","#0F6E56","#993C1D","#3C3489"];

function defaultData() {
  return {
    transactions: [],
    categories: ["Alimentação","Transporte","Aluguel","Lazer","Saúde","Educação","Salário","Dividendos","Outros"],
    limit: null,
    caixinhas: [],
    fiis: [],
    compromissos: [], // { id, nome, valor, pago: { "2026-08": true, ... } }
    planejados: [],   // { id, nome, valor, mes: "2026-11", pago: false }
    wise: { transactions: [] },
    desafio52: { semanas: {} },
    darkMode: false,
  };
}

async function loadDataFromFirestore() {
  try {
    const snap = await getDoc(DATA_DOC);
    if (snap.exists()) return { ...defaultData(), ...snap.data() };
    return defaultData();
  } catch { return defaultData(); }
}

async function saveDataToFirestore(d) {
  try { await setDoc(DATA_DOC, d); } catch (e) { console.error("Firestore save error:", e); }
}

function hashPin(pin) {
  let h = 0;
  for (let i = 0; i < pin.length; i++) { h = ((h << 5) - h) + pin.charCodeAt(i); h |= 0; }
  return String(h);
}
function loadAuth() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || { hash: null }; }
  catch { return { hash: null }; }
}
function saveAuth(hash) { localStorage.setItem(AUTH_KEY, JSON.stringify({ hash })); }
function clearAuth()    { localStorage.removeItem(AUTH_KEY); }

// PIN é local (cada um tem o seu); dados financeiros são no Firestore (compartilhados)

function fmt(n)    { return "€ "  + Number(n).toLocaleString("pt-PT", { minimumFractionDigits:2, maximumFractionDigits:2 }); }
function fmtBRL(n) { return "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits:2, maximumFractionDigits:2 }); }
function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const day = String(d.getDate()).padStart(2,"0");
  return y + "-" + m + "-" + day;
}
function currentMonthKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  return y + "-" + m;
}
function monthKey(d)       { return d ? d.slice(0,7) : ""; }
function monthLabel(mk) {
  if (!mk) return "";
  const [y,m] = mk.split("-");
  return ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"][parseInt(m)-1] + "/" + y;
}

// ============================================================
// TEMAS
// ============================================================
function getTheme(dark) {
  return dark ? {
    bg:"#111827", bg2:"#1F2937", card:"#1F2937", border:"#374151",
    text:"#F9FAFB", textMuted:"#9CA3AF", input:"#374151", inputText:"#F9FAFB", metric:"#374151",
  } : {
    bg:"#F9FAFB", bg2:"#F3F4F6", card:"#FFFFFF", border:"#E5E7EB",
    text:"#111827", textMuted:"#6B7280", input:"#FFFFFF", inputText:"#111827", metric:"#F8F8F8",
  };
}

// ============================================================
// CAMPO PIN NUMÉRICO
// ============================================================
function PinInput({ value, onChange, autoFocus=false, onEnter, T }) {
  return (
    <input
      type="tel"
      inputMode="numeric"
      pattern="[0-9]*"
      placeholder="••••••••"
      value={value}
      onChange={e => onChange(e.target.value.replace(/\D/g, ""))}
      onKeyDown={e => e.key === "Enter" && onEnter && onEnter()}
      autoFocus={autoFocus}
      style={{ ...iStyle(T), fontSize:22, letterSpacing:6, textAlign:"center", WebkitTextSecurity:"disc" }}
    />
  );
}

// ============================================================
// TELA DE LOGIN / BLOQUEIO
// ============================================================
function AuthScreen({ onLogin, dark }) {
  const T    = getTheme(dark);
  const auth = loadAuth();
  const isNew = !auth.hash;

  const [pin, setPin]       = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError]   = useState("");
  const [showReset, setShowReset] = useState(false);

  function handleSubmit() {
    if (pin.length < 4) { setError("O PIN deve ter pelo menos 4 dígitos."); return; }
    if (isNew) {
      if (pin !== confirm) { setError("Os PINs não coincidem."); return; }
      saveAuth(hashPin(pin)); onLogin();
    } else {
      if (hashPin(pin) !== auth.hash) { setError("PIN incorreto. Tente novamente."); setPin(""); return; }
      onLogin();
    }
  }

  function handleReset() {
    if (!window.confirm("Isso apaga TODOS os dados e remove o PIN. Tem certeza?")) return;
    saveDataToFirestore(defaultData()).then(() => { clearAuth(); window.location.reload(); });
  }

  return (
    <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:T.bg, padding:20 }}>
      <div style={{ width:"100%", maxWidth:340, background:T.card, borderRadius:20, padding:32, border:`0.5px solid ${T.border}` }}>
        <div style={{ textAlign:"center", marginBottom:28 }}>
          <div style={{ fontSize:40, marginBottom:8 }}>💰</div>
          <div style={{ fontSize:24, fontWeight:700, color:T.text }}>Finanças do Casal</div>
          <div style={{ fontSize:13, color:T.textMuted, marginTop:4 }}>
            {isNew ? "Crie um PIN para proteger o app" : "Digite seu PIN para entrar"}
          </div>
        </div>

        <FG label={isNew ? "Novo PIN (mínimo 4 dígitos)" : "PIN"} T={T}>
          <PinInput value={pin} onChange={v=>{setPin(v);setError("");}} autoFocus T={T} onEnter={handleSubmit}/>
        </FG>

        {isNew && (
          <FG label="Confirmar PIN" T={T}>
            <PinInput value={confirm} onChange={v=>{setConfirm(v);setError("");}} T={T} onEnter={handleSubmit}/>
          </FG>
        )}

        {error && <div style={{ background:"#FCEBEB", border:"0.5px solid #E24B4A", borderRadius:8, padding:"8px 12px", fontSize:13, color:"#E24B4A", marginBottom:12 }}>{error}</div>}

        <button onClick={handleSubmit} style={{ width:"100%", padding:13, background:"#1D9E75", color:"#fff", border:"none", borderRadius:10, fontSize:15, fontWeight:600, cursor:"pointer", marginBottom:16 }}>
          {isNew ? "Criar PIN e entrar" : "Entrar"}
        </button>

        {!isNew && (
          <div style={{ textAlign:"center" }}>
            <button onClick={() => setShowReset(!showReset)} style={{ background:"none", border:"none", fontSize:12, color:T.textMuted, cursor:"pointer", textDecoration:"underline" }}>
              Esqueci meu PIN
            </button>
            {showReset && (
              <div style={{ marginTop:12, background:T.bg2, borderRadius:10, padding:14, fontSize:13, color:T.textMuted }}>
                ⚠️ Resetar apaga todos os dados do app.
                <button onClick={handleReset} style={{ display:"block", width:"100%", marginTop:10, padding:9, background:"#E24B4A", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:"pointer" }}>
                  Resetar e apagar tudo
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================
export default function App() {
  const [page, setPage]           = useState("dashboard");
  const [data, setData]           = useState(defaultData);
  const [loading, setLoading]     = useState(true);
  const [quickOpen, setQuickOpen] = useState(false);
  const [loggedIn, setLoggedIn]   = useState(false);
  const [bannerFechado, setBannerFechado] = useState(false);
  const isSyncing = useRef(false);
  const [usuario, setUsuarioState] = useState(() => { try { return localStorage.getItem("fincheck_usuario") || ""; } catch { return ""; } });
  function escolherUsuario(u) { try { localStorage.setItem("fincheck_usuario", u); } catch {} setUsuarioState(u); }

  const dark = data.darkMode || false;
  const T    = getTheme(dark);

  // Carrega dados do Firestore na montagem e escuta mudanças em tempo real
  useEffect(() => {
    const unsub = onSnapshot(DATA_DOC, (snap) => {
      const remote = snap.exists() ? snap.data() : null;
      const remoteTemDados = !!remote && (remote.transactions || []).length > 0;

      // Migração única: se a nuvem está vazia e este navegador ainda tem os dados
      // antigos (localStorage "fincheck_data"), sobe esses dados para o Firestore.
      // Nunca sobrescreve uma nuvem que já tem lançamentos.
      if (!remoteTemDados) {
        try {
          if (!localStorage.getItem("fincheck_migrado")) {
            const local = JSON.parse(localStorage.getItem("fincheck_data"));
            if (local && (local.transactions || []).length > 0) {
              setData({ ...defaultData(), ...local });
              setLoading(false);
              return;
            }
          }
        } catch {}
      }

      if (remoteTemDados) {
        try { localStorage.setItem("fincheck_migrado", "1"); } catch {}
      }
      if (remote) setData({ ...defaultData(), ...remote });
      setLoading(false);
    }, () => { setLoading(false); });
    return () => unsub();
  }, []);

  // Salva no Firestore sempre que data muda (exceto durante sincronização)
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => { saveDataToFirestore(data); }, 500);
    return () => clearTimeout(timer);
  }, [data, loading]);

  // Carimba o autor (D/L) nos lançamentos novos criados por este aparelho
  function stampAutor(prev, next) {
    if (!usuario || !next || !next.transactions) return next;
    const ids = new Set((prev.transactions||[]).map(t => t.id));
    const txs = next.transactions.map(t => (t.autor || ids.has(t.id)) ? t : { ...t, autor: usuario });
    return { ...next, transactions: txs };
  }

  function updateData(fn) {
    setData(prev => stampAutor(prev, fn({
      ...prev,
      transactions: [...prev.transactions],
      categories:   [...prev.categories],
      caixinhas:    [...(prev.caixinhas||[])],
      fiis:         [...(prev.fiis||[])],
      compromissos: [...(prev.compromissos||[])],
      planejados:   [...(prev.planejados||[])],
      wise:         { ...(prev.wise||{}), transactions: [...((prev.wise||{}).transactions||[])] },
    })));
  }

  if (loading) {
    const T2 = getTheme(false);
    return (
      <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:T2.bg, flexDirection:"column", gap:14 }}>
        <div style={{ fontSize:36 }}>💰</div>
        <div style={{ fontSize:18, fontWeight:600, color:T2.text }}>Finanças do Casal</div>
        <div style={{ fontSize:13, color:T2.textMuted }}>Carregando dados…</div>
      </div>
    );
  }

  function toggleDark() { updateData(d => { d.darkMode = !d.darkMode; return d; }); }

  // Mostra tela de bloqueio se não autenticado
  if (!loggedIn) return <AuthScreen onLogin={() => setLoggedIn(true)} dark={dark} />;

  // Primeira vez neste aparelho: quem é você?
  if (!usuario) {
    const btn = { width:"100%", padding:16, borderRadius:12, border:`0.5px solid ${T.border}`, background:T.card, color:T.text, fontSize:16, fontWeight:600, cursor:"pointer", marginBottom:10 };
    return (
      <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:T.bg, padding:20, boxSizing:"border-box" }}>
        <div style={{ width:"100%", maxWidth:340, textAlign:"center" }}>
          <div style={{ fontSize:36, marginBottom:8 }}>👫</div>
          <div style={{ fontSize:20, fontWeight:700, color:T.text, marginBottom:4 }}>Quem está usando?</div>
          <div style={{ fontSize:12, color:T.textMuted, marginBottom:18 }}>Os lançamentos ficam marcados com a sua letra no Histórico. Dá para trocar em Alertas.</div>
          <button style={btn} onClick={()=>escolherUsuario("L")}>L — Leandro</button>
          <button style={btn} onClick={()=>escolherUsuario("D")}>D — Débora</button>
        </div>
      </div>
    );
  }

  const hoje = new Date();
  const mesBackup = (() => { try { return localStorage.getItem("fincheck_backup_mes") || ""; } catch { return ""; } })();
  const mostrarBackup = hoje.getDate() === 1 && mesBackup !== currentMonthKey() && !bannerFechado;

  const pages  = ["dashboard","add","history","compromissos","poupanca","investimentos","categories","settings"];
  const icons  = ["▦","＋","☰","📌","🐖","📈","◈","⚙"];
  const labels = ["Início","Registrar","Histórico","Fixas","Poupança","Investimentos","Categorias","Alertas"];

  return (
    <div style={{ maxWidth:680, margin:"0 auto", padding:"16px 10px", fontFamily:"system-ui,sans-serif", fontSize:14, color:T.text, background:T.bg, minHeight:"100vh", overflowX:"hidden", boxSizing:"border-box", width:"100%" }}>

      {/* HEADER — sem botão de sair */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
        <div>
          <div style={{ fontSize:22, fontWeight:600, color:T.text }}>Finanças do Casal</div>
          <div style={{ fontSize:12, color:T.textMuted, marginTop:2 }}>{monthLabel(currentMonthKey())}</div>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <button onClick={toggleDark} style={{ background:"none", border:`0.5px solid ${T.border}`, borderRadius:8, padding:"4px 10px", cursor:"pointer", fontSize:16, color:T.text }}>
            {dark ? "☀️" : "🌙"}
          </button>
          <div style={{ fontSize:11, background:T.metric, border:`0.5px solid ${T.border}`, borderRadius:8, padding:"4px 10px", color:T.textMuted }}>v1.7</div>
        </div>
      </div>

      {mostrarBackup && (
        <div style={{ background:"#FFF4DC", border:"0.5px solid #BA7517", borderRadius:12, padding:"10px 12px", marginBottom:12, display:"flex", alignItems:"center", gap:10, color:"#5A3A00" }}>
          <div style={{ flex:1, fontSize:13, fontWeight:600 }}>🔔 Não se esqueça do backup!</div>
          <button onClick={()=>{ baixarBackup(data); setBannerFechado(true); }} style={{ padding:"7px 12px", background:"#BA7517", color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:600, cursor:"pointer" }}>Fazer backup</button>
          <button onClick={()=>setBannerFechado(true)} style={{ background:"none", border:"none", fontSize:16, cursor:"pointer", color:"#5A3A00" }}>✕</button>
        </div>
      )}

      {/* BOTÃO RÁPIDO */}
      <button onClick={() => setQuickOpen(true)} style={{ width:"100%", padding:"12px", background:"#1D9E75", color:"#fff", border:"none", borderRadius:12, fontSize:15, fontWeight:600, cursor:"pointer", marginBottom:14, display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
        ⚡ Registrar gasto rápido
      </button>
      {quickOpen && <QuickAdd data={data} updateData={updateData} T={T} onClose={() => setQuickOpen(false)} />}

      {/* NAV */}
      <nav style={{ display:"flex", gap:3, background:T.bg2, border:`0.5px solid ${T.border}`, borderRadius:12, padding:4, marginBottom:16, overflowX:"auto" }}>
        {pages.map((p,i) => (
          <button key={p} onClick={() => setPage(p)} style={{ flex:"0 0 auto", padding:"7px 8px", border:page===p?`0.5px solid ${T.border}`:"none", borderRadius:8, background:page===p?T.card:"transparent", cursor:"pointer", fontSize:10, fontWeight:500, color:page===p?T.text:T.textMuted, display:"flex", flexDirection:"column", alignItems:"center", gap:2 }}>
            <span style={{ fontSize:14 }}>{icons[i]}</span>
            <span style={{ whiteSpace:"nowrap" }}>{labels[i]}</span>
          </button>
        ))}
      </nav>

      {page==="dashboard"  && <Dashboard  data={data} T={T} updateData={updateData} />}
      {page==="add"        && <AddTransaction data={data} updateData={updateData} T={T} />}
      {page==="history"    && <History    data={data} updateData={updateData} T={T} />}
      {page==="investimentos" && <Investimentos data={data} updateData={updateData} T={T} />}
      {page==="poupanca"   && <Poupanca   data={data} updateData={updateData} T={T} />}
      {page==="categories" && <Categories data={data} updateData={updateData} T={T} />}
      {page==="compromissos" && <Compromissos data={data} updateData={updateData} T={T} />}
      {page==="settings"   && <Settings   data={data} updateData={updateData} T={T} usuario={usuario} setUsuario={escolherUsuario} />}
    </div>
  );
}


// ============================================================
// HELPERS — planejados e backup
// ============================================================
function nextMonthKey(mk) {
  const [y, m] = mk.split("-").map(Number);
  const d = new Date(y, m, 1); // m já é "mês seguinte" (0-based)
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
// Marca/desmarca um planejado e cria/remove o gasto real no Histórico (muta d)
function togglePlanejadoD(d, id) {
  const idStr = String(id);
  const p = (d.planejados || []).find(x => String(x.id) === idStr);
  if (!p) return d;
  const novoPago = !p.pago;
  d.planejados = d.planejados.map(x => String(x.id) === idStr ? { ...x, pago: novoPago } : x);
  if (novoPago) {
    d.transactions = [...(d.transactions || []), {
      id: Date.now() + Math.floor(Math.random() * 9999),
      type: "expense", value: p.valor, category: "Planejados", description: p.nome,
      date: todayStr(), _fromPlanejado: idStr, _mesPago: p.mes,
    }];
  } else {
    d.transactions = (d.transactions || []).filter(t => !(String(t._fromPlanejado) === idStr));
  }
  return d;
}
// Joga um planejado ainda não pago para o mês seguinte (muta d)
function movePlanejadoD(d, id) {
  const idStr = String(id);
  d.planejados = (d.planejados || []).map(x =>
    String(x.id) === idStr && !x.pago ? { ...x, mes: nextMonthKey(x.mes) } : x);
  return d;
}

function csvCell(v) { return '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"'; }
function numBR(n) { return String(Number(n || 0)).replace(".", ","); }
function dataBR(d) { return d ? d.split("-").reverse().join("/") : ""; }

// Backup completo: todas as abas em um único CSV (seções separadas por linha em branco)
function buildBackupCsv(data) {
  const L = [];
  const sec = (titulo, cab, linhas) => {
    L.push([csvCell("## " + titulo)].join(";"));
    L.push(cab.map(csvCell).join(";"));
    linhas.forEach(r => L.push(r.map(csvCell).join(";")));
    L.push("");
  };
  sec("LANCAMENTOS", ["Data","Tipo","Categoria","Descricao","Valor (EUR)","Autor"],
    [...(data.transactions||[])].sort((a,b)=>a.date.localeCompare(b.date)).map(t =>
      [dataBR(t.date), t.type==="income"?"Entrada":"Saida", t.category, t.description||"", numBR(t.value), t.autor||""]));
  sec("CATEGORIAS", ["Categoria"], [...(data.categories||[])].sort((a,b)=>a.localeCompare(b,"pt")).map(c=>[c]));
  sec("FIXAS", ["Nome","Valor (EUR)","Meses pagos"],
    (data.compromissos||[]).map(c => [c.nome, numBR(c.valor), Object.keys(c.pago||{}).filter(k=>c.pago[k]).join(" ")]));
  sec("PLANEJADOS", ["Nome","Valor (EUR)","Mes","Pago"],
    (data.planejados||[]).map(p => [p.nome, numBR(p.valor), p.mes, p.pago?"Sim":"Nao"]));
  sec("WISE", ["Data","Tipo","Valor","Descricao"],
    ((data.wise||{}).transactions||[]).map(w => [dataBR(w.data), w.tipo, numBR(w.valor), w.desc||""]));
  sec("DESAFIO 52", ["Inicio","Semana","Deposito (EUR)","Feito"],
    Object.keys((data.desafio52||{}).semanas||{}).sort((a,b)=>a-b).map(n => {
      const w = data.desafio52.semanas[n];
      return [(data.desafio52||{}).inicio||"", n, w.valor!==undefined&&w.valor!==null?numBR(w.valor):"auto", w.feito?"Sim":"Nao"];
    }));
  sec("CAIXINHAS", ["Nome","Valor atual (R$)","Investido (R$)","Mes","Rendimento (R$)"],
    (data.caixinhas||[]).flatMap(c => {
      const h = c.historico||[];
      return h.length ? h.map(x => [c.nome, numBR(c.valor), numBR(c.investido||c.valor), x.mes, numBR(x.valor)])
                       : [[c.nome, numBR(c.valor), numBR(c.investido||c.valor), "", ""]];
    }));
  sec("FIIs", ["Dados (JSON)"], (data.fiis||[]).map(f => [JSON.stringify(f)]));
  return "\uFEFF" + L.join("\n");
}
function baixarBackup(data) {
  const blob = new Blob([buildBackupCsv(data)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "backup_financas_casal_" + todayStr() + ".csv"; a.click();
  URL.revokeObjectURL(url);
  try { localStorage.setItem("fincheck_backup_mes", currentMonthKey()); } catch {}
}

// ============================================================
// QUICK ADD
// ============================================================
function QuickAdd({ data, updateData, T, onClose }) {
  const [value,setValue]=useState(""),[category,setCategory]=useState(data.categories[0]||""),[description,setDescription]=useState(""),[saved,setSaved]=useState(false);
  function handleSave(){const val=parseFloat(value);if(!val||val<=0){alert("Digite um valor.");return;}updateData(d=>{d.transactions.push({id:Date.now(),type:"expense",value:val,date:todayStr(),category,description});return d;});setSaved(true);setTimeout(()=>{setSaved(false);setValue("");setDescription("");},1500);}
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"flex-end" }}>
      <div style={{ width:"100%",maxWidth:680,margin:"0 auto",background:T.card,borderRadius:"16px 16px 0 0",padding:20 }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
          <div style={{ fontSize:15,fontWeight:600,color:T.text }}>⚡ Gasto rápido</div>
          <button onClick={onClose} style={{ background:"none",border:"none",fontSize:20,cursor:"pointer",color:T.textMuted }}>✕</button>
        </div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10 }}>
          <div><label style={{ fontSize:12,color:T.textMuted,display:"block",marginBottom:4 }}>Valor (€)</label><input autoFocus style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" value={value} onChange={e=>setValue(e.target.value)}/></div>
          <div><label style={{ fontSize:12,color:T.textMuted,display:"block",marginBottom:4 }}>Categoria</label><select style={iStyle(T)} value={category} onChange={e=>setCategory(e.target.value)}>{[...data.categories].sort((a,b)=>a.localeCompare(b,'pt')).map(c=><option key={c} value={c}>{c}</option>)}</select></div>
        </div>
        <div style={{ marginBottom:12 }}><label style={{ fontSize:12,color:T.textMuted,display:"block",marginBottom:4 }}>Descrição (opcional)</label><input style={iStyle(T)} type="text" placeholder="Ex: café, uber..." value={description} onChange={e=>setDescription(e.target.value)}/></div>
        <button onClick={handleSave} style={{ width:"100%",padding:12,background:"#1D9E75",color:"#fff",border:"none",borderRadius:10,fontSize:15,fontWeight:600,cursor:"pointer" }}>{saved?"✓ Salvo!":"Salvar gasto"}</button>
      </div>
    </div>
  );
}

// ============================================================
// DASHBOARD
// ============================================================
function Dashboard({ data, T, updateData }) {
  const mk = currentMonthKey();
  const [showPendentes, setShowPendentes] = useState(false);

  // Totais do mês atual
  const txMes   = data.transactions.filter(t => monthKey(t.date) === mk);
  const totalInMes  = txMes.filter(t => t.type === "income").reduce((s,t) => s + t.value, 0);
  const expense = txMes.filter(t => t.type === "expense").reduce((s,t) => s + t.value, 0);

  // Saldo geral = todas entradas − todas saídas (igual ao Histórico sem filtro)
  const totalInGeral  = data.transactions.filter(t => t.type === "income").reduce((s,t) => s + t.value, 0);
  const totalOutGeral = data.transactions.filter(t => t.type === "expense").reduce((s,t) => s + t.value, 0);
  const saldoGeral    = totalInGeral - totalOutGeral;

  // Compromissos + Planejados do mês — para o card Pendentes
  const compromissos  = data.compromissos || [];
  const planejadosMes = (data.planejados || []).filter(p => p.mes === mk);

  // Lista unificada para o modal (fixas + planejados do mês)
  // Ordenar: não pagos primeiro, pagos no final; dentro de cada grupo: alfabético
  const todasPendencias = [
    ...compromissos.map(c => ({ ...c, _tipo: "fixa" })),
    ...planejadosMes.map(p => ({ ...p, nome: p.nome, valor: p.valor, _tipo: "planejado",
      pago: { [mk]: !!p.pago } })),
  ].sort((a, b) => {
    const pagoA = !!(a.pago && a.pago[mk]);
    const pagoB = !!(b.pago && b.pago[mk]);
    if (pagoA !== pagoB) return pagoA ? 1 : -1; // não pagos primeiro
    return a.nome.localeCompare(b.nome, "pt");
  });

  const pendentes     = todasPendencias.filter(c => !(c.pago && c.pago[mk]));
  const totalPendente = pendentes.reduce((s,c) => s + c.valor, 0);

  // Quantos itens no total (para mostrar no card mesmo sem pendentes)
  const totalItens = todasPendencias.length;

  const overLimit = data.limit && expense > data.limit;

  function togglePago(item) {
    const pagoAtual = !!(item.pago && item.pago[mk]);
    const itemIdStr = String(item.id);

    updateData(d => {
      if (item._tipo === "fixa") {
        // 1. Atualiza o flag pago da fixa
        d.compromissos = (d.compromissos||[]).map(x =>
          String(x.id) === itemIdStr
            ? { ...x, pago: { ...(x.pago||{}), [mk]: !pagoAtual } }
            : x
        );
        // 2. Cria ou remove a transação correspondente
        if (!pagoAtual) {
          // marcando como pago → cria transação de saída no histórico
          d.transactions = [...(d.transactions||[]), {
            id: Date.now() + Math.floor(Math.random()*9999),
            type: "expense",
            value: item.valor,
            category: item.category || "Fixas",
            description: item.nome,
            date: todayStr(),
            _fromFixa: itemIdStr,
            _mesPago: mk,
          }];
        } else {
          // desmarcando → remove a transação criada para esta fixa neste mês
          d.transactions = (d.transactions||[]).filter(t =>
            !(String(t._fromFixa) === itemIdStr && t._mesPago === mk)
          );
        }
      } else {
        // planejado
        togglePlanejadoD(d, item.id);
      }
      return d;
    });
  }

  // Gráfico pizza — saídas do mês atual por categoria
  const byCategory = {};
  txMes.filter(t => t.type === "expense").forEach(t => {
    byCategory[t.category] = (byCategory[t.category] || 0) + t.value;
  });
  const catLabels = Object.keys(byCategory);
  const catValues = Object.values(byCategory);
  const catTotal  = catValues.reduce((a,b) => a + b, 0);

  // Gráfico barras — últimos 6 meses
  const last6 = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setMonth(d.getMonth() - i);
    const mk2 = d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0");
    const txs = data.transactions.filter(t => monthKey(t.date) === mk2);
    last6.push({
      label:   monthLabel(mk2),
      income:  txs.filter(t => t.type === "income").reduce((s,t) => s + t.value, 0),
      expense: txs.filter(t => t.type === "expense").reduce((s,t) => s + t.value, 0),
    });
  }
  const maxBar = Math.max(...last6.map(m => Math.max(m.income, m.expense)), 1);

  return (
    <div>
      {overLimit && <div style={{ background:"#FAEEDA",border:"0.5px solid #BA7517",borderRadius:8,padding:"10px 14px",marginBottom:12,fontSize:13,color:"#BA7517" }}>⚠ Atenção: limite de gastos do mês ultrapassado!</div>}

      {/* TOTAIS — mês atual + pendentes clicável + saldo geral */}
      <ST T={T}>Movimentações — {monthLabel(mk)}</ST>
      <div style={g3}>
        <MC label="Total entradas" value={fmt(totalInMes)} color="#1D9E75" T={T}/>
        <div onClick={()=>totalItens>0&&setShowPendentes(true)}
          style={{ background:T.metric, borderRadius:10, padding:"10px 8px", textAlign:"center", minWidth:0,
            cursor:totalItens>0?"pointer":"default",
            border:totalItens>0?`1.5px solid #F59E0B`:`0.5px solid ${T.border}`,
            transition:"opacity .15s" }}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
            Pendentes{totalItens>0?" 👆":""}
          </div>
          <div style={{ fontSize:15, fontWeight:700, color: totalPendente>0?"#F59E0B":"#1D9E75", wordBreak:"break-all" }}>
            {fmt(totalPendente)}
          </div>
          {pendentes.length>0&&<div style={{ fontSize:9,color:"#92400E",marginTop:2 }}>{pendentes.length} item{pendentes.length!==1?"s":""}</div>}
        </div>
        <div style={{ background:T.metric, borderRadius:10, padding:"10px 8px", textAlign:"center", minWidth:0, border:`0.5px solid ${T.border}` }}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Saldo acumulado</div>
          <div style={{ fontSize:15, fontWeight:700, color: saldoGeral>=0?"#185FA5":"#E24B4A", wordBreak:"break-all" }}>{fmt(saldoGeral)}</div>
          <div style={{ fontSize:9, color:T.textMuted, marginTop:2 }}>todos os períodos</div>
        </div>
      </div>

      {/* MODAL PENDENTES */}
      {showPendentes && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.55)",zIndex:900,display:"flex",alignItems:"flex-end",justifyContent:"center" }}
          onClick={()=>setShowPendentes(false)}>
          <div onClick={e=>e.stopPropagation()} style={{ width:"100%",maxWidth:480,background:T.card,borderRadius:"18px 18px 0 0",padding:20,maxHeight:"75vh",overflowY:"auto",border:`0.5px solid ${T.border}` }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
              <div style={{ fontSize:15,fontWeight:700,color:T.text }}>📌 Pendentes — {monthLabel(mk)}</div>
              <button onClick={()=>setShowPendentes(false)} style={{ background:"none",border:"none",fontSize:20,cursor:"pointer",color:T.textMuted }}>✕</button>
            </div>
            {todasPendencias.length===0 ? (
              <div style={{ textAlign:"center",color:T.textMuted,padding:20 }}>Nenhuma despesa fixa ou planejamento cadastrado.</div>
            ) : todasPendencias.map(c => {
              const pago = c.pago && c.pago[mk];
              return (
                <div key={c._tipo+c.id} style={{ display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 0",borderBottom:`0.5px solid ${T.border}` }}>
                  <div style={{ display:"flex",alignItems:"center",gap:10 }}>
                    <div onClick={()=>togglePago(c)}
                      style={{ width:22,height:22,borderRadius:5,border:`2px solid ${pago?"#1D9E75":"#F59E0B"}`,background:pago?"#1D9E75":"transparent",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0 }}>
                      {pago&&<span style={{ color:"#fff",fontSize:13,lineHeight:1 }}>✓</span>}
                    </div>
                    <div>
                      <div style={{ fontSize:14,color:pago?T.textMuted:T.text,textDecoration:pago?"line-through":"none",fontWeight:500 }}>{c.nome}</div>
                      <div style={{ fontSize:10,color:T.textMuted }}>{c._tipo==="planejado"?"🗓 Planejado":"📌 Fixa"}</div>
                    </div>
                  </div>
                  <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                    <div style={{ fontSize:14,fontWeight:700,color:pago?"#1D9E75":"#E24B4A" }}>{pago?"✓ Pago":`− ${fmt(c.valor)}`}</div>
                    {c._tipo==="planejado" && !pago && (
                      <button title="Jogar para o próximo mês" onClick={()=>{ updateData(d=>movePlanejadoD(d,c.id)); }}
                        style={{ background:"none",border:`0.5px solid ${T.border}`,borderRadius:6,cursor:"pointer",fontSize:15,padding:"2px 8px",color:T.textMuted }}>→</button>
                    )}
                  </div>
                </div>
              );
            })}
            <div style={{ marginTop:14,padding:"10px 14px",background:T.bg2,borderRadius:10,display:"flex",justifyContent:"space-between" }}>
              <span style={{ fontSize:12,color:T.textMuted }}>Total pendente</span>
              <span style={{ fontSize:14,fontWeight:700,color:"#F59E0B" }}>{fmt(totalPendente)}</span>
            </div>
          </div>
        </div>
      )}

      {/* GRÁFICO PIZZA */}
      <Card T={T}>
        <ST T={T}>Gastos por categoria — mês atual</ST>
        {catLabels.length===0 ? <Emp T={T}>Nenhuma saída registrada ainda.</Emp> : (
          <>
            <DonutChart values={catValues}/>
            <div style={{ display:"flex",flexWrap:"wrap",gap:10,marginTop:8,fontSize:12,color:T.textMuted }}>
              {catLabels.map((l,i)=>(
                <span key={l} style={{ display:"flex",alignItems:"center",gap:4 }}>
                  <span style={{ width:10,height:10,borderRadius:2,background:COLORS[i%COLORS.length],display:"inline-block" }}/>
                  {l} {Math.round(catValues[i]/catTotal*100)}%
                </span>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* GRÁFICO BARRAS */}
      <Card T={T}>
        <ST T={T}>Evolução mensal — últimos 6 meses</ST>
        <div style={{ display:"flex",gap:6,alignItems:"flex-end",height:120,marginBottom:8 }}>
          {last6.map((m,i)=>(
            <div key={i} style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:2 }}>
              <div style={{ width:"100%",display:"flex",gap:2,alignItems:"flex-end",height:100 }}>
                <div style={{ flex:1,background:"#1D9E75",borderRadius:"4px 4px 0 0",height:`${m.income/maxBar*100}%`,minHeight:m.income>0?4:0 }}/>
                <div style={{ flex:1,background:"#E24B4A",borderRadius:"4px 4px 0 0",height:`${m.expense/maxBar*100}%`,minHeight:m.expense>0?4:0 }}/>
              </div>
              <div style={{ fontSize:9,color:T.textMuted,textAlign:"center" }}>{m.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display:"flex",gap:16,fontSize:11,color:T.textMuted }}>
          <span style={{ display:"flex",alignItems:"center",gap:4 }}><span style={{ width:10,height:10,background:"#1D9E75",borderRadius:2,display:"inline-block" }}/>Entradas</span>
          <span style={{ display:"flex",alignItems:"center",gap:4 }}><span style={{ width:10,height:10,background:"#E24B4A",borderRadius:2,display:"inline-block" }}/>Saídas</span>
        </div>
      </Card>
    </div>
  );
}

function DonutChart({ values }) {
  const size=200,cx=100,cy=100,r=70,ir=42,total=values.reduce((a,b)=>a+b,0);
  let angle=-Math.PI/2;
  const slices=values.map((v,i)=>{const a=(v/total)*2*Math.PI,end=angle+a,p=`M${cx+r*Math.cos(angle)} ${cy+r*Math.sin(angle)} A${r} ${r} 0 ${a>Math.PI?1:0} 1 ${cx+r*Math.cos(end)} ${cy+r*Math.sin(end)} L${cx+ir*Math.cos(end)} ${cy+ir*Math.sin(end)} A${ir} ${ir} 0 ${a>Math.PI?1:0} 0 ${cx+ir*Math.cos(angle)} ${cy+ir*Math.sin(angle)}Z`;angle=end;return{p,color:COLORS[i%COLORS.length]};});
  return <svg viewBox="0 0 200 200" width="100%" style={{ maxHeight:180 }}>{slices.map((s,i)=><path key={i} d={s.p} fill={s.color} stroke="white" strokeWidth="2"/>)}</svg>;
}

// ============================================================
// REGISTRAR
// ============================================================
function AddTransaction({ data, updateData, T }) {
  const [type,setType]=useState("income"),[value,setValue]=useState(""),[date,setDate]=useState(todayStr()),[category,setCategory]=useState(data.categories[0]||""),[description,setDescription]=useState(""),[recurring,setRecurring]=useState(false),[fixa,setFixa]=useState(false),[saved,setSaved]=useState(false);

  function handleSave(){
    const val=parseFloat(value);
    if(!val||val<=0||!date||!category){alert("Preencha valor, data e categoria.");return;}
    updateData(d=>{
      d.transactions.push({id:Date.now(),type,value:val,date,category,description,recurring});
      // Se marcou como fixa E é saída, adiciona aos compromissos automaticamente
      if(fixa && type==="expense"){
        const nome = description.trim() || category;
        const jaExiste = (d.compromissos||[]).some(c => c.nome === nome && Math.abs(c.valor - val) < 0.01);
        if(!jaExiste){
          d.compromissos = [...(d.compromissos||[]), { id: Date.now()+1, nome, valor: val, pago: {} }];
        }
      }
      return d;
    });
    setValue("");setDescription("");setRecurring(false);setFixa(false);setSaved(true);setTimeout(()=>setSaved(false),2500);
  }

  return (
    <Card T={T}><ST T={T}>Nova transação</ST>
      <div style={{ marginBottom:10 }}><label style={{ fontSize:12,color:T.textMuted,display:"block",marginBottom:4 }}>Tipo</label><div style={{ display:"flex",gap:6 }}><button onClick={()=>{setType("income");setFixa(false);}} style={{ ...tBtn,...(type==="income"?{background:"#E1F5EE",color:"#085041",borderColor:"#1D9E75"}:{background:T.input,color:T.textMuted,borderColor:T.border})}}>+ Entrada</button><button onClick={()=>setType("expense")} style={{ ...tBtn,...(type==="expense"?{background:"#FCEBEB",color:"#501313",borderColor:"#E24B4A"}:{background:T.input,color:T.textMuted,borderColor:T.border})}}>− Saída</button></div></div>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
        <FG label="Valor (€)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={value} onChange={e=>setValue(e.target.value)}/></FG>
        <FG label="Data" T={T}><input style={iStyle(T)} type="date" value={date} onChange={e=>setDate(e.target.value)}/></FG>
        <FG label="Categoria" T={T}><select style={iStyle(T)} value={category} onChange={e=>setCategory(e.target.value)}>{[...data.categories].sort((a,b)=>a.localeCompare(b,'pt')).map(c=><option key={c} value={c}>{c}</option>)}</select></FG>
        <FG label="Descrição (opcional)" T={T}><input style={iStyle(T)} type="text" placeholder="Ex: supermercado" value={description} onChange={e=>setDescription(e.target.value)}/></FG>
      </div>
      {type==="expense" && (
        <div style={{ display:"flex",alignItems:"center",gap:8,marginTop:10,padding:"10px 12px",background:"#FFF8E1",borderRadius:8,border:"0.5px solid #F59E0B" }}>
          <input type="checkbox" id="fixa" checked={fixa} onChange={e=>setFixa(e.target.checked)} style={{ width:18,height:18,cursor:"pointer",accentColor:"#F59E0B" }}/>
          <label htmlFor="fixa" style={{ fontSize:13,color:"#92400E",cursor:"pointer",fontWeight:500 }}>📌 Despesa fixa mensal (adiciona aos Pendentes)</label>
        </div>
      )}
      <button onClick={handleSave} style={{ width:"100%",padding:10,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:500,cursor:"pointer",marginTop:10 }}>Salvar transação</button>
      {saved&&<div style={{ textAlign:"center",fontSize:12,marginTop:8,color:"#1D9E75" }}>✓ Transação salva!{fixa?" Adicionada aos Pendentes.":""}</div>}
    </Card>
  );
}

// ============================================================
// HISTÓRICO
// ============================================================
function History({ data, updateData, T }) {
  const [fType,setFType]=useState(""),[fCat,setFCat]=useState(""),[fMonth,setFMonth]=useState(""),[editTx,setEditTx]=useState(null);
  const months=[...new Set(data.transactions.map(t=>monthKey(t.date)))].sort().reverse();
  let txs=[...data.transactions].sort((a,b)=>b.date.localeCompare(a.date));
  if(fType)txs=txs.filter(t=>t.type===fType);if(fCat)txs=txs.filter(t=>t.category===fCat);if(fMonth)txs=txs.filter(t=>monthKey(t.date)===fMonth);
  function deleteTx(id){updateData(d=>{d.transactions=d.transactions.filter(t=>t.id!==id);return d;});}
  function saveEdit(u){updateData(d=>{d.transactions=d.transactions.map(t=>t.id===u.id?u:t);return d;});setEditTx(null);}

  // Totais das transações filtradas
  const totalEntradas = txs.filter(t=>t.type==="income").reduce((s,t)=>s+t.value,0);
  const totalSaidas   = txs.filter(t=>t.type==="expense").reduce((s,t)=>s+t.value,0);

  // Exportar para CSV (abre direto no Excel)
  function exportarExcel() {
    if (txs.length===0) { alert("Nenhuma transação para exportar."); return; }
    const header = ["Data","Tipo","Categoria","Descrição","Valor (€)"];
    const rows = txs.map(t => [
      t.date.split("-").reverse().join("/"),
      t.type==="income" ? "Entrada" : "Saída",
      t.category,
      t.description || "",
      (t.type==="expense" ? "-" : "") + t.value.toFixed(2).replace(".",",")
    ]);
    const totalRow = ["","","","Total entradas:", totalEntradas.toFixed(2).replace(".",",")];
    const totalRow2= ["","","","Total saídas:",  "-"+totalSaidas.toFixed(2).replace(".",",")];
    const totalRow3= ["","","","Saldo filtrado:", (totalEntradas-totalSaidas).toFixed(2).replace(".",",")];
    const csv = [header,...rows,[""],totalRow,totalRow2,totalRow3]
      .map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";"))
      .join("\n");
    // BOM para Excel reconhecer UTF-8
    const blob = new Blob(["\uFEFF"+csv], { type:"text/csv;charset=utf-8;" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url;
    const filtro = fMonth ? `_${fMonth}` : `_todos`;
    a.download = `fincheck${filtro}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <Card T={T}>
        <ST T={T}>Filtros</ST>
        <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:10 }}>
          <select style={{ ...iStyle(T),flex:1 }} value={fType} onChange={e=>setFType(e.target.value)}><option value="">Todos os tipos</option><option value="income">Entradas</option><option value="expense">Saídas</option></select>
          <select style={{ ...iStyle(T),flex:1 }} value={fCat} onChange={e=>setFCat(e.target.value)}><option value="">Todas categorias</option>{[...data.categories].sort((a,b)=>a.localeCompare(b,'pt')).map(c=><option key={c} value={c}>{c}</option>)}</select>
          <select style={{ ...iStyle(T),flex:1 }} value={fMonth} onChange={e=>setFMonth(e.target.value)}><option value="">Todos os meses</option>{months.map(m=><option key={m} value={m}>{monthLabel(m)}</option>)}</select>
        </div>
        {/* TOTAIS DO FILTRO */}
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,marginBottom:10 }}>
          <div style={{ background:T.metric,borderRadius:8,padding:"8px 6px",textAlign:"center" }}><div style={{ fontSize:10,color:T.textMuted,marginBottom:2 }}>Entradas</div><div style={{ fontSize:12,fontWeight:600,color:"#1D9E75" }}>{fmt(totalEntradas)}</div></div>
          <div style={{ background:T.metric,borderRadius:8,padding:"8px 6px",textAlign:"center" }}><div style={{ fontSize:10,color:T.textMuted,marginBottom:2 }}>Saídas</div><div style={{ fontSize:12,fontWeight:600,color:"#E24B4A" }}>{fmt(totalSaidas)}</div></div>
          <div style={{ background:T.metric,borderRadius:8,padding:"8px 6px",textAlign:"center" }}><div style={{ fontSize:10,color:T.textMuted,marginBottom:2 }}>Saldo</div><div style={{ fontSize:12,fontWeight:600,color:(totalEntradas-totalSaidas)>=0?"#185FA5":"#E24B4A" }}>{(fType||fCat||fMonth)?fmt(totalEntradas-totalSaidas):"-"}</div></div>
        </div>
        {/* BOTÃO EXPORTAR */}
        <button onClick={exportarExcel} style={{ width:"100%",padding:"9px",background:"#1D9E75",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
          📥 Exportar para Excel ({txs.length} registos)
        </button>
      </Card>
      {editTx&&<EditModal tx={editTx} data={data} T={T} onSave={saveEdit} onClose={()=>setEditTx(null)}/>}
      <div>{txs.length===0?<Emp T={T}>Nenhuma transação encontrada.</Emp>:txs.map(t=><TxItem key={t.id} tx={t} T={T} onDelete={()=>deleteTx(t.id)} onEdit={()=>setEditTx({...t})}/>)}</div>
    </div>
  );
}

function EditModal({ tx, data, T, onSave, onClose }) {
  const [type,setType]=useState(tx.type),[value,setValue]=useState(String(tx.value)),[date,setDate]=useState(tx.date),[category,setCategory]=useState(tx.category),[description,setDescription]=useState(tx.description||"");
  function handleSave(){const val=parseFloat(value);if(!val||val<=0||!date||!category){alert("Preencha todos os campos.");return;}onSave({...tx,type,value:val,date,category,description});}
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center",padding:16 }}>
      <div style={{ width:"100%",maxWidth:400,background:T.card,borderRadius:16,padding:20 }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}><div style={{ fontSize:15,fontWeight:600,color:T.text }}>✏️ Editar transação</div><button onClick={onClose} style={{ background:"none",border:"none",fontSize:20,cursor:"pointer",color:T.textMuted }}>✕</button></div>
        <div style={{ display:"flex",gap:6,marginBottom:12 }}><button onClick={()=>setType("income")} style={{ ...tBtn,...(type==="income"?{background:"#E1F5EE",color:"#085041",borderColor:"#1D9E75"}:{background:T.input,color:T.textMuted,borderColor:T.border})}}>+ Entrada</button><button onClick={()=>setType("expense")} style={{ ...tBtn,...(type==="expense"?{background:"#FCEBEB",color:"#501313",borderColor:"#E24B4A"}:{background:T.input,color:T.textMuted,borderColor:T.border})}}>− Saída</button></div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12 }}>
          <FG label="Valor (€)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)}/></FG>
          <FG label="Data" T={T}><input style={iStyle(T)} type="date" value={date} onChange={e=>setDate(e.target.value)}/></FG>
          <FG label="Categoria" T={T}><select style={iStyle(T)} value={category} onChange={e=>setCategory(e.target.value)}>{[...data.categories].sort((a,b)=>a.localeCompare(b,'pt')).map(c=><option key={c} value={c}>{c}</option>)}</select></FG>
          <FG label="Descrição" T={T}><input style={iStyle(T)} type="text" value={description} onChange={e=>setDescription(e.target.value)}/></FG>
        </div>
        <button onClick={handleSave} style={{ width:"100%",padding:10,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:500,cursor:"pointer" }}>Salvar alterações</button>
      </div>
    </div>
  );
}

// ============================================================
// CAIXINHAS
// ============================================================
// ============================================================
// MODAL CAIXINHA — edição com histórico mensal
// ============================================================
function ModalCaixinha({ caixinha, T, onSave, onClose }) {
  const isNew = !caixinha;
  const [nome,     setNome]     = useState(caixinha?.nome || "");
  const [investido,setInvestido]= useState(caixinha ? String(caixinha.investido || caixinha.valor) : "");
  const [valorAtual,setValorAtual]= useState(caixinha ? String(caixinha.valor) : "");
  const [meta,     setMeta]     = useState(caixinha ? String(caixinha.meta || "") : "");
  const [dataCriacao,setDataCriacao]= useState(caixinha?.dataCriacao || todayStr());
  // Campos para lançar novo mês
  const [mesRend,  setMesRend]  = useState(todayStr().slice(0,7)); // YYYY-MM
  const [valorRend,setValorRend]= useState("");
  const historico = caixinha?.historico || [];

  function handleSave() {
    if (!nome.trim()) { alert("Preencha o nome."); return; }
    const inv = parseFloat(investido) || 0;
    const val = parseFloat(valorAtual) || inv;
    onSave({
      id: caixinha?.id || Date.now(),
      nome: nome.trim(),
      valor: val,
      investido: inv,
      meta: parseFloat(meta) || 0,
      dataCriacao,
      historico: caixinha?.historico || [],
    });
  }

  function handleAddRend() {
    const v = parseFloat(valorRend);
    if (!v || v <= 0 || !mesRend) { alert("Preencha mês e valor rendido."); return; }
    // Evita duplicar o mesmo mês
    if (historico.find(h => h.mes === mesRend)) {
      if (!window.confirm(`Já existe lançamento para ${monthLabel(mesRend)}. Substituir?`)) return;
      const novoHist = historico.filter(h => h.mes !== mesRend);
      novoHist.push({ mes: mesRend, valor: v });
      const totalRend = novoHist.reduce((s, h) => s + h.valor, 0);
      const novoValor = parseFloat(investido) + totalRend;
      onSave({ ...caixinha, historico: novoHist, valor: novoValor });
      return;
    }
    const novoHist = [...historico, { mes: mesRend, valor: v }];
    const totalRend = novoHist.reduce((s, h) => s + h.valor, 0);
    const novoValor = parseFloat(investido||caixinha.investido||caixinha.valor) + totalRend;
    onSave({ ...caixinha, historico: novoHist, valor: novoValor });
  }

  function handleDelRend(mes) {
    const novoHist = historico.filter(h => h.mes !== mes);
    const totalRend = novoHist.reduce((s, h) => s + h.valor, 0);
    const novoValor = parseFloat(caixinha.investido || caixinha.valor) + totalRend;
    onSave({ ...caixinha, historico: novoHist, valor: novoValor });
  }

  const totalRendido = historico.reduce((s, h) => s + h.valor, 0);
  const inv = parseFloat(investido) || 0;
  const rentPct = inv > 0 ? ((totalRendido / inv) * 100).toFixed(2) : 0;

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.6)", zIndex:999, display:"flex", alignItems:"center", justifyContent:"center", padding:12, overflowY:"auto" }}>
      <div style={{ width:"100%", maxWidth:420, background:T.card, borderRadius:18, padding:20, border:`0.5px solid ${T.border}`, maxHeight:"90vh", overflowY:"auto" }}>

        {/* HEADER */}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <div style={{ fontSize:16, fontWeight:700, color:T.text }}>{isNew ? "🐷 Nova caixinha" : `🐷 ${caixinha.nome}`}</div>
          <button onClick={onClose} style={{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:T.textMuted }}>✕</button>
        </div>

        {/* CAMPOS BASE */}
        <FG label="Nome" T={T}>
          <input style={iStyle(T)} type="text" placeholder="Ex: Minha Reserva..." value={nome} onChange={e=>setNome(e.target.value)}/>
        </FG>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
          <FG label="Valor investido (R$)" T={T}>
            <input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={investido} onChange={e=>setInvestido(e.target.value)}/>
          </FG>
          <FG label="Data de criação" T={T}>
            <input style={iStyle(T)} type="month" value={dataCriacao.slice(0,7)} onChange={e=>setDataCriacao(e.target.value+"-01")}/>
          </FG>
          <FG label="Meta (R$) — opcional" T={T}>
            <input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={meta} onChange={e=>setMeta(e.target.value)}/>
          </FG>
        </div>

        {/* RESUMO se já tem histórico */}
        {!isNew && totalRendido > 0 && (
          <div style={{ background:"#E1F5EE", border:"0.5px solid #1D9E75", borderRadius:10, padding:"10px 14px", marginBottom:12 }}>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, textAlign:"center" }}>
              <div><div style={{ fontSize:10, color:"#085041", marginBottom:2 }}>Investido</div><div style={{ fontSize:13, fontWeight:700, color:"#085041" }}>{fmtBRL(inv)}</div></div>
              <div><div style={{ fontSize:10, color:"#085041", marginBottom:2 }}>Total rendido</div><div style={{ fontSize:13, fontWeight:700, color:"#1D9E75" }}>{fmtBRL(totalRendido)}</div></div>
              <div><div style={{ fontSize:10, color:"#085041", marginBottom:2 }}>Rentab.</div><div style={{ fontSize:13, fontWeight:700, color:"#1D9E75" }}>{rentPct}%</div></div>
            </div>
          </div>
        )}

        {/* LANÇAR RENDIMENTO MENSAL */}
        {!isNew && (
          <div style={{ background:T.bg2, borderRadius:10, padding:14, marginBottom:12 }}>
            <div style={{ fontSize:12, fontWeight:600, color:T.textMuted, textTransform:"uppercase", letterSpacing:".05em", marginBottom:10 }}>📅 Lançar rendimento do mês</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:8 }}>
              <FG label="Mês" T={T}>
                <input style={iStyle(T)} type="month" value={mesRend} onChange={e=>setMesRend(e.target.value)}/>
              </FG>
              <FG label="Valor rendido (R$)" T={T}>
                <input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={valorRend} onChange={e=>setValorRend(e.target.value)}/>
              </FG>
            </div>
            <button onClick={handleAddRend} style={{ width:"100%", padding:9, background:"#1D9E75", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:"pointer" }}>
              ✓ Confirmar rendimento
            </button>
          </div>
        )}

        {/* HISTÓRICO DE RENDIMENTOS */}
        {!isNew && historico.length > 0 && (
          <div style={{ marginBottom:12 }}>
            <div style={{ fontSize:12, fontWeight:600, color:T.textMuted, textTransform:"uppercase", letterSpacing:".05em", marginBottom:8 }}>Histórico mensal</div>
            {[...historico].sort((a,b)=>a.mes.localeCompare(b.mes)).map(h => (
              <div key={h.mes} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:`0.5px solid ${T.border}` }}>
                <div style={{ fontSize:13, color:T.text, fontWeight:500 }}>{monthLabel(h.mes)}</div>
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <div style={{ fontSize:13, fontWeight:600, color:"#1D9E75" }}>{fmtBRL(h.valor)}</div>
                  <button onClick={()=>handleDelRend(h.mes)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:12 }}>✕</button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ display:"flex", gap:8, marginTop:4 }}>
          <button onClick={handleSave} style={{ flex:2, padding:11, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:10, fontSize:14, fontWeight:600, cursor:"pointer" }}>
            Salvar dados
          </button>
          <button onClick={onClose} style={{ ...bSm(T), flex:1 }}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// CAIXINHAS
// ============================================================
function Caixinhas({ data, updateData, T }) {
  const caixinhas = data.caixinhas || [];
  const [modal, setModal] = useState(null);

  // Inicializa com os dados reais do Nubank se ainda não existirem
  useEffect(() => {
    if (caixinhas.length > 0) return; // já tem dados
    const inicial = [
      { id:1, nome:"Minha Carteira",    investido:1000.00,  valor:1033.35, meta:0, dataCriacao:"2026-01-01",
        historico:[{mes:"2026-01",valor:0.43},{mes:"2026-02",valor:7.80},{mes:"2026-03",valor:9.62},{mes:"2026-04",valor:8.83},{mes:"2026-05",valor:6.67}] },
      { id:2, nome:"Minha Reserva",     investido:7000.00,  valor:7303.11, meta:0, dataCriacao:"2026-01-01",
        historico:[{mes:"2026-01",valor:11.58},{mes:"2026-02",valor:70.13},{mes:"2026-03",valor:83.11},{mes:"2026-04",valor:79.25},{mes:"2026-05",valor:59.04}] },
      { id:3, nome:"Resgatar em Julho", investido:3500.00,  valor:3650.67, meta:0, dataCriacao:"2026-01-01",
        historico:[{mes:"2026-01",valor:3.88},{mes:"2026-02",valor:37.07},{mes:"2026-03",valor:41.18},{mes:"2026-04",valor:39.28},{mes:"2026-05",valor:29.26}] },
      { id:4, nome:"Paz Mental",        investido:2765.00,  valor:3016.32, meta:0, dataCriacao:"2026-01-01",
        historico:[{mes:"2026-01",valor:125.35},{mes:"2026-02",valor:30.08},{mes:"2026-03",valor:35.25},{mes:"2026-04",valor:33.62},{mes:"2026-05",valor:25.14}] },
    ];
    updateData(d => { d.caixinhas = inicial; return d; });
  }, []);

  function handleSave(c) {
    updateData(d => {
      const exists = d.caixinhas.find(x => x.id === c.id);
      if (exists) d.caixinhas = d.caixinhas.map(x => x.id === c.id ? c : x);
      else d.caixinhas.push(c);
      return d;
    });
    setModal(null);
  }

  function handleDelete(id) {
    if (!window.confirm("Apagar esta caixinha?")) return;
    updateData(d => { d.caixinhas = d.caixinhas.filter(c => c.id !== id); return d; });
  }

  const total = caixinhas.reduce((s, c) => s + c.valor, 0);
  const totalInvestido = caixinhas.reduce((s, c) => s + (c.investido || c.valor), 0);
  const totalRendido = caixinhas.reduce((s, c) => s + (c.historico||[]).reduce((a,h)=>a+h.valor,0), 0);
  const rentGeral = totalInvestido > 0 ? ((totalRendido/totalInvestido)*100).toFixed(2) : 0;

  return (
    <div>
      {modal && <ModalCaixinha caixinha={modal==="nova"?null:modal} T={T} onSave={handleSave} onClose={()=>setModal(null)}/>}

      {/* RESUMO GERAL */}
      <Card T={T}>
        <ST T={T}>Total guardado</ST>
        <div style={{ fontSize:28, fontWeight:700, color:"#534AB7", marginBottom:4 }}>{fmtBRL(total)}</div>
        <div style={{ fontSize:12, color:T.textMuted, marginBottom:10 }}>{caixinhas.length} caixinha{caixinhas.length!==1?"s":""}</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:10 }}>
          <div style={{ background:T.metric, borderRadius:8, padding:"8px 6px", textAlign:"center" }}>
            <div style={{ fontSize:10, color:T.textMuted, marginBottom:2 }}>Investido</div>
            <div style={{ fontSize:12, fontWeight:600, color:"#185FA5" }}>{fmtBRL(totalInvestido)}</div>
          </div>
          <div style={{ background:T.metric, borderRadius:8, padding:"8px 6px", textAlign:"center" }}>
            <div style={{ fontSize:10, color:T.textMuted, marginBottom:2 }}>Total rendido</div>
            <div style={{ fontSize:12, fontWeight:600, color:"#1D9E75" }}>{fmtBRL(totalRendido)}</div>
          </div>
          <div style={{ background:T.metric, borderRadius:8, padding:"8px 6px", textAlign:"center" }}>
            <div style={{ fontSize:10, color:T.textMuted, marginBottom:2 }}>Rentab. geral</div>
            <div style={{ fontSize:12, fontWeight:600, color:"#1D9E75" }}>{rentGeral}%</div>
          </div>
        </div>
      </Card>

      {/* LISTA */}
      {caixinhas.map(c => {
        const hist = [...(c.historico||[])].sort((a,b)=>a.mes.localeCompare(b.mes));
        const totalRend = hist.reduce((s,h)=>s+h.valor,0);
        const inv = c.investido || c.valor;
        const rentPct = inv > 0 ? ((totalRend/inv)*100).toFixed(2) : 0;
        const pct = c.meta > 0 ? Math.min(100, Math.round(c.valor/c.meta*100)) : null;
        const ultimoMes = hist.length > 0 ? hist[hist.length-1] : null;

        return (
          <Card key={c.id} T={T}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:15, fontWeight:600, color:T.text }}>🐷 {c.nome}</div>
                <div style={{ fontSize:22, fontWeight:700, color:"#534AB7", marginTop:2 }}>{fmtBRL(c.valor)}</div>
                <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>Investido: {fmtBRL(inv)}</div>
              </div>
              <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                <button style={bSm(T)} onClick={() => setModal(c)}>Editar</button>
                <button style={{ ...bSm(T), color:"#E24B4A", borderColor:"#E24B4A" }} onClick={() => handleDelete(c.id)}>✕</button>
              </div>
            </div>

            {/* MÉTRICAS */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6, marginBottom:8 }}>
              <div style={{ background:T.metric, borderRadius:8, padding:"7px 8px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:T.textMuted, marginBottom:2 }}>Total rendido</div>
                <div style={{ fontSize:12, fontWeight:600, color:"#1D9E75" }}>{fmtBRL(totalRend)}</div>
              </div>
              <div style={{ background:T.metric, borderRadius:8, padding:"7px 8px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:T.textMuted, marginBottom:2 }}>Rentab.</div>
                <div style={{ fontSize:12, fontWeight:600, color:"#1D9E75" }}>{rentPct}%</div>
              </div>
              <div style={{ background:T.metric, borderRadius:8, padding:"7px 8px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:T.textMuted, marginBottom:2 }}>Últ. mês</div>
                <div style={{ fontSize:12, fontWeight:600, color:"#BA7517" }}>{ultimoMes ? fmtBRL(ultimoMes.valor) : "—"}</div>
              </div>
            </div>

            {/* MINI GRÁFICO DE BARRAS */}
            {hist.length > 1 && (
              <div style={{ marginTop:16, marginBottom:0, paddingTop:12, borderTop:"0.5px solid #E5E7EB" }}>
                <div style={{ fontSize:9, color:T.textMuted, marginBottom:4 }}></div>
                <div style={{ display:"flex", gap:3, alignItems:"flex-end", height:40 }}>
                  {hist.map(h => {
                    const max = Math.max(...hist.map(x=>x.valor),1);
                    return (
                      <div key={h.mes} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:2 }}>
                        <div style={{ width:"100%", background:"#1D9E75", borderRadius:"3px 3px 0 0", height:`${(h.valor/max)*32}px`, minHeight:3 }} title={`${monthLabel(h.mes)}: ${fmtBRL(h.valor)}`}/>
                        <div style={{ fontSize:8, color:T.textMuted, whiteSpace:"nowrap" }}>{monthLabel(h.mes).split("/")[0]}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {pct !== null && (
              <div>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, color:T.textMuted, marginBottom:4 }}><span>Progresso da meta</span><span>{pct}%</span></div>
                <div style={{ background:T.bg2, borderRadius:99, height:8, overflow:"hidden" }}>
                  <div style={{ width:`${pct}%`, height:"100%", background:pct>=100?"#1D9E75":"#534AB7", borderRadius:99 }}/>
                </div>
              </div>
            )}
          </Card>
        );
      })}

      <button onClick={() => setModal("nova")} style={{ width:"100%", padding:10, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer", marginTop:4 }}>
        + Nova caixinha
      </button>
    </div>
  );
}

// ============================================================
// FIIs — com rendimentos, adicionar cotas e histórico
// ============================================================
function FIIs({ data, updateData, T }) {
  const fiis = data.fiis || [];
  const [showForm, setShowForm]         = useState(false);
  const [editId, setEditId]             = useState(null);
  const [activeTab, setActiveTab]       = useState(null); // id do FII com painel aberto
  const [modalType, setModalType]       = useState(null); // "rendimento" | "cotas"

  // Campos FII base
  const [codigo, setCodigo]             = useState("");
  const [cotas, setCotas]               = useState("");
  const [precoMedio, setPrecoMedio]     = useState("");
  const [precoAtual, setPrecoAtual]     = useState("");
  const [ultimoDividendo, setUltimoDividendo] = useState("");

  // Campos adicionar cotas
  const [addCotas, setAddCotas]         = useState("");
  const [addPreco, setAddPreco]         = useState("");
  const [addData, setAddData]           = useState(todayStr());

  // Campos rendimento
  const [rendData, setRendData]         = useState(todayStr());
  const [rendValor, setRendValor]       = useState("");
  const [rendLancar, setRendLancar]     = useState(true);

  function handleSave() {
    if (!codigo.trim()||!cotas||!precoMedio||!precoAtual) { alert("Preencha código, cotas, preço médio e preço atual."); return; }
    const fii = { id:editId||Date.now(), codigo:codigo.trim().toUpperCase(), cotas:parseFloat(cotas), precoMedio:parseFloat(precoMedio), precoAtual:parseFloat(precoAtual), ultimoDividendo:parseFloat(ultimoDividendo)||0, rendimentos: editId ? (fiis.find(f=>f.id===editId)?.rendimentos||[]) : [] };
    updateData(d=>{ if(editId) d.fiis=d.fiis.map(f=>f.id===editId?fii:f); else d.fiis.push(fii); return d; });
    resetForm();
  }

  function resetForm() { setCodigo("");setCotas("");setPrecoMedio("");setPrecoAtual("");setUltimoDividendo("");setShowForm(false);setEditId(null); }

  function handleEdit(f) { setEditId(f.id);setCodigo(f.codigo);setCotas(String(f.cotas));setPrecoMedio(String(f.precoMedio));setPrecoAtual(String(f.precoAtual));setUltimoDividendo(String(f.ultimoDividendo||""));setShowForm(true); }

  function handleDelete(id) { if(!window.confirm("Apagar este FII?"))return; updateData(d=>{d.fiis=d.fiis.filter(f=>f.id!==id);return d;}); }

  // ADICIONAR COTAS — recalcula preço médio ponderado
  function handleAddCotas(fii) {
    const novasCotas = parseFloat(addCotas);
    const novoPreco  = parseFloat(addPreco);
    if (!novasCotas||novasCotas<=0||!novoPreco||novoPreco<=0) { alert("Preencha quantidade e preço."); return; }
    const totalCotas  = fii.cotas + novasCotas;
    const novoMedio   = ((fii.cotas * fii.precoMedio) + (novasCotas * novoPreco)) / totalCotas;
    updateData(d=>{ d.fiis=d.fiis.map(f=>f.id===fii.id?{...f,cotas:totalCotas,precoMedio:parseFloat(novoMedio.toFixed(2))}:f); return d; });
    setAddCotas("");setAddPreco("");setModalType(null);
  }

  // LANÇAR RENDIMENTO
  function handleRendimento(fii) {
    const valor = parseFloat(rendValor);
    if (!valor||valor<=0||!rendData) { alert("Preencha data e valor por cota."); return; }
    const total = parseFloat((fii.cotas * valor).toFixed(2));
    const rend  = { id:Date.now(), data:rendData, valorCota:valor, total };
    updateData(d=>{
      d.fiis = d.fiis.map(f => {
        if (f.id !== fii.id) return f;
        const rendimentos = [...(f.rendimentos||[]), rend];
        return { ...f, ultimoDividendo:valor, rendimentos };
      });
      // Lançar como entrada no histórico de transações
      if (rendLancar) {
        d.transactions.push({ id:Date.now()+1, type:"income", value:total, date:rendData, category:"Dividendos", description:`Dividendo ${fii.codigo}`, recurring:false });
      }
      return d;
    });
    setRendValor("");setModalType(null);
  }

  const totalP = fiis.reduce((s,f)=>s+f.cotas*f.precoAtual,0);
  const totalI = fiis.reduce((s,f)=>s+f.cotas*f.precoMedio,0);
  const lucroT = totalP - totalI;
  const anoAtual = new Date().getFullYear().toString();
  const totalDivAno = fiis.reduce((s,f)=>{
    return s+(f.rendimentos||[]).filter(r=>r.data.startsWith(anoAtual)).reduce((a,r)=>a+r.total,0);
  },0);

  return (
    <div>
      {/* RESUMO */}
      <Card T={T}>
        <ST T={T}>Resumo da carteira</ST>
        <div style={g3}>
          <MC label="Patrimônio" value={fmtBRL(totalP)} color="#BA7517" T={T}/>
          <MC label="Investido"  value={fmtBRL(totalI)} color="#185FA5" T={T}/>
          <MC label="Lucro/Prej." value={fmtBRL(lucroT)} color={lucroT>=0?"#1D9E75":"#E24B4A"} T={T}/>
        </div>
        <div style={{ padding:"10px 12px",background:"#FAEEDA",borderRadius:8,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
          <span style={{ fontSize:13,color:"#BA7517",fontWeight:500 }}>💰 Dividendos recebidos {anoAtual}</span>
          <span style={{ fontSize:15,fontWeight:700,color:"#BA7517" }}>{fmtBRL(totalDivAno)}</span>
        </div>
      </Card>

      {/* LISTA DE FIIs */}
      {fiis.map(f => {
        const totalDivRecebidos = (f.rendimentos||[]).reduce((s,r)=>s+r.total,0);
        const isOpen = activeTab === f.id;

        return (
          <Card key={f.id} T={T}>
            {/* CABEÇALHO — código + botões Editar e Excluir */}
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontSize:18,fontWeight:700,color:T.text }}>{f.codigo}</div>
              <div style={{ display:"flex",gap:6 }}>
                <button style={bSm(T)} onClick={()=>handleEdit(f)}>✏️ Editar</button>
                <button style={{ ...bSm(T),color:"#E24B4A",borderColor:"#E24B4A" }} onClick={()=>handleDelete(f.id)}>✕</button>
              </div>
            </div>

            {/* QUADRO DE RESUMO */}
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12 }}>
              <div style={{ background:T.metric,borderRadius:10,padding:"10px 12px" }}>
                <div style={{ fontSize:10,color:T.textMuted,marginBottom:4,textTransform:"uppercase",fontWeight:600 }}>Cotas</div>
                <div style={{ fontSize:20,fontWeight:700,color:T.text }}>{f.cotas}</div>
                <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Médio: {fmtBRL(f.precoMedio)}</div>
              </div>
              <div style={{ background:"#FAEEDA",borderRadius:10,padding:"10px 12px" }}>
                <div style={{ fontSize:10,color:"#BA7517",marginBottom:4,textTransform:"uppercase",fontWeight:600 }}>Dividendos recebidos</div>
                <div style={{ fontSize:20,fontWeight:700,color:"#BA7517" }}>{fmtBRL(totalDivRecebidos)}</div>
                <div style={{ fontSize:11,color:"#BA7517",marginTop:2 }}>{(f.rendimentos||[]).length} lançamento{(f.rendimentos||[]).length!==1?"s":""}</div>
              </div>
            </div>

            {/* BOTÃO INCLUIR + VER HISTÓRICO */}
            <div style={{ display:"flex",gap:8,marginBottom: isOpen ? 12 : 0 }}>
              <button onClick={()=>{ setActiveTab(isOpen&&modalType==="incluir"?null:f.id); setModalType("incluir"); }} style={{ flex:2,padding:"9px 0",border:`0.5px solid ${modalType==="incluir"&&isOpen?"#1D9E75":T.border}`,borderRadius:8,background:modalType==="incluir"&&isOpen?"#E1F5EE":T.card,color:modalType==="incluir"&&isOpen?"#085041":T.text,cursor:"pointer",fontSize:13,fontWeight:600 }}>
                ＋ Incluir
              </button>
              <button onClick={()=>{ setActiveTab(isOpen&&modalType==="historico"?null:f.id); setModalType("historico"); }} style={{ flex:1,padding:"9px 0",border:`0.5px solid ${modalType==="historico"&&isOpen?"#185FA5":T.border}`,borderRadius:8,background:modalType==="historico"&&isOpen?"#E6F1FB":T.card,color:modalType==="historico"&&isOpen?"#185FA5":T.text,cursor:"pointer",fontSize:13,fontWeight:600 }}>
                📋 Histórico
              </button>
            </div>

            {/* PAINEL INCLUIR — escolha entre cotas ou dividendo */}
            {isOpen && modalType==="incluir" && (
              <div style={{ background:T.bg2,borderRadius:10,padding:14,marginBottom:8 }}>
                <div style={{ fontSize:13,fontWeight:600,color:T.text,marginBottom:12 }}>O que deseja incluir em {f.codigo}?</div>

                {/* SUB-TABS */}
                <div style={{ display:"flex",gap:6,marginBottom:14 }}>
                  <button onClick={()=>setModalType("cotas")} style={{ flex:1,padding:8,border:`0.5px solid ${T.border}`,borderRadius:8,background:T.card,color:T.text,cursor:"pointer",fontSize:13,fontWeight:500 }}>
                    📈 Nova compra de cotas
                  </button>
                  <button onClick={()=>setModalType("rendimento")} style={{ flex:1,padding:8,border:`0.5px solid ${T.border}`,borderRadius:8,background:T.card,color:T.text,cursor:"pointer",fontSize:13,fontWeight:500 }}>
                    💰 Dividendo recebido
                  </button>
                </div>
                <button onClick={()=>{ setActiveTab(null); setModalType(null); }} style={{ ...bSm(T),width:"100%",textAlign:"center" }}>Cancelar</button>
              </div>
            )}

            {/* PAINEL COMPRA DE COTAS */}
            {isOpen && modalType==="cotas" && (
              <div style={{ background:T.bg2,borderRadius:10,padding:14,marginBottom:8 }}>
                <div style={{ fontSize:13,fontWeight:600,color:T.text,marginBottom:10 }}>📈 Nova compra de cotas — {f.codigo}</div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10 }}>
                  <FG label="Qtd. de cotas" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="Ex: 10" min="0" value={addCotas} onChange={e=>setAddCotas(e.target.value)}/></FG>
                  <FG label="Preço pago/cota (R$)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={addPreco} onChange={e=>setAddPreco(e.target.value)}/></FG>
                </div>
                {addCotas&&addPreco&&(
                  <div style={{ background:T.metric,borderRadius:8,padding:"8px 12px",marginBottom:10,fontSize:12,color:T.textMuted }}>
                    Novo total: <strong style={{ color:T.text }}>{f.cotas + parseFloat(addCotas||0)} cotas</strong> · Novo preço médio: <strong style={{ color:T.text }}>{fmtBRL(((f.cotas*f.precoMedio)+(parseFloat(addCotas||0)*parseFloat(addPreco||0)))/(f.cotas+parseFloat(addCotas||0)))}</strong>
                  </div>
                )}
                <div style={{ display:"flex",gap:8 }}>
                  <button onClick={()=>handleAddCotas(f)} style={{ flex:2,padding:9,background:"#185FA5",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:600,cursor:"pointer" }}>Confirmar compra</button>
                  <button onClick={()=>setModalType("incluir")} style={{ ...bSm(T),flex:1 }}>← Voltar</button>
                </div>
              </div>
            )}

            {/* PAINEL DIVIDENDO */}
            {isOpen && modalType==="rendimento" && (
              <div style={{ background:T.bg2,borderRadius:10,padding:14,marginBottom:8 }}>
                <div style={{ fontSize:13,fontWeight:600,color:T.text,marginBottom:10 }}>💰 Dividendo recebido — {f.codigo}</div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10 }}>
                  <FG label="Data do pagamento" T={T}><input style={iStyle(T)} type="date" value={rendData} onChange={e=>setRendData(e.target.value)}/></FG>
                  <FG label="Valor por cota (R$)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.001" value={rendValor} onChange={e=>setRendValor(e.target.value)}/></FG>
                </div>
                {rendValor&&(
                  <div style={{ background:"#FAEEDA",borderRadius:8,padding:"8px 12px",marginBottom:10,fontSize:13,color:"#BA7517",fontWeight:500 }}>
                    Total a receber: <strong style={{ fontSize:15 }}>{fmtBRL(f.cotas*parseFloat(rendValor||0))}</strong>
                    <div style={{ fontSize:11,fontWeight:400,marginTop:2 }}>{f.cotas} cotas × {fmtBRL(parseFloat(rendValor))}/cota</div>
                  </div>
                )}
                <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:12 }}>
                  <input type="checkbox" id={`lancar${f.id}`} checked={rendLancar} onChange={e=>setRendLancar(e.target.checked)} style={{ width:16,height:16,cursor:"pointer" }}/>
                  <label htmlFor={`lancar${f.id}`} style={{ fontSize:13,color:T.textMuted,cursor:"pointer" }}>Lançar como entrada no histórico de gastos</label>
                </div>
                <div style={{ display:"flex",gap:8 }}>
                  <button onClick={()=>handleRendimento(f)} style={{ flex:2,padding:9,background:"#BA7517",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:600,cursor:"pointer" }}>Confirmar</button>
                  <button onClick={()=>setModalType("incluir")} style={{ ...bSm(T),flex:1 }}>← Voltar</button>
                </div>
              </div>
            )}

            {/* PAINEL HISTÓRICO DE RENDIMENTOS */}
            {isOpen && modalType==="historico" && (
              <div style={{ background:T.bg2,borderRadius:10,padding:14 }}>
                <div style={{ fontSize:13,fontWeight:600,color:T.text,marginBottom:12 }}>📋 Histórico de rendimentos — {f.codigo}</div>
                {(f.rendimentos||[]).length===0 ? (
                  <div style={{ textAlign:"center",color:T.textMuted,fontSize:13,padding:16 }}>Nenhum rendimento lançado ainda.</div>
                ) : (
                  <>
                    {/* CABEÇALHO TABELA */}
                    <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4,marginBottom:6,padding:"0 4px" }}>
                      {["Data","Cód.","R$/cota","Total"].map(h=>(
                        <div key={h} style={{ fontSize:10,fontWeight:600,color:T.textMuted,textTransform:"uppercase" }}>{h}</div>
                      ))}
                    </div>
                    {/* LINHAS */}
                    {[...(f.rendimentos||[])].sort((a,b)=>b.data.localeCompare(a.data)).map((r,i)=>(
                      <div key={r.id} style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4,padding:"8px 4px",borderTop:`0.5px solid ${T.border}`,background:i%2===0?T.metric+"44":"transparent",borderRadius:4 }}>
                        <div style={{ fontSize:12,color:T.text }}>{r.data.split("-").reverse().join("/")}</div>
                        <div style={{ fontSize:12,fontWeight:600,color:T.text }}>{f.codigo}</div>
                        <div style={{ fontSize:12,color:T.textMuted }}>{fmtBRL(r.valorCota)}</div>
                        <div style={{ fontSize:12,fontWeight:600,color:"#BA7517" }}>{fmtBRL(r.total)}</div>
                      </div>
                    ))}
                    {/* TOTAIS */}
                    <div style={{ marginTop:12,padding:"10px 4px",borderTop:`1.5px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                      <div style={{ fontSize:12,fontWeight:600,color:T.textMuted }}>{(f.rendimentos||[]).length} lançamento{(f.rendimentos||[]).length!==1?"s":""}</div>
                      <div style={{ fontSize:14,fontWeight:700,color:"#BA7517" }}>Total: {fmtBRL((f.rendimentos||[]).reduce((s,r)=>s+r.total,0))}</div>
                    </div>
                    {/* EXPORTAR */}
                    <button onClick={()=>{
                      const rends=[...(f.rendimentos||[])].sort((a,b)=>b.data.localeCompare(a.data));
                      const header=["Data","Código","Valor/cota (R$)","Total (R$)"];
                      const rows=rends.map(r=>[r.data.split("-").reverse().join("/"),f.codigo,String(r.valorCota).replace(".",","),String(r.total.toFixed(2)).replace(".",",")]);
                      const total=["","","Total:",rends.reduce((s,r)=>s+r.total,0).toFixed(2).replace(".",",")];
                      const csv=[header,...rows,[],total].map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";")).join("\n");
                      const blob=new Blob(["﻿"+csv],{type:"text/csv;charset=utf-8;"});
                      const url=URL.createObjectURL(blob);
                      const a=document.createElement("a");a.href=url;a.download=`historico_${f.codigo}.csv`;a.click();URL.revokeObjectURL(url);
                    }} style={{ width:"100%",marginTop:10,padding:9,background:"#1D9E75",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:600,cursor:"pointer" }}>
                      📥 Exportar histórico para Excel
                    </button>
                  </>
                )}
                <button onClick={()=>setModalType(null)} style={{ ...bSm(T),width:"100%",marginTop:8,textAlign:"center" }}>Fechar</button>
              </div>
            )}
          </Card>
        );
      })}

      {/* FORMULÁRIO NOVO/EDITAR FII — modal */}
      {(showForm||editId)&&(
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
          <div style={{ background:T.card,borderRadius:14,padding:24,width:"90%",maxWidth:400,boxShadow:"0 8px 32px rgba(0,0,0,.25)",position:"relative" }}>
            <button onClick={resetForm} style={{ position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,cursor:"pointer",color:T.textMuted,lineHeight:1 }}>✕</button>
            <ST T={T}>{editId?"Editar FII":"Adicionar FII"}</ST>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
              <div style={{ gridColumn:"1/-1" }}><FG label="Código (ex: HGLG11)" T={T}><input style={iStyle(T)} type="text" placeholder="XXXX11" maxLength={7} value={codigo} onChange={e=>setCodigo(e.target.value.toUpperCase())}/></FG></div>
              <FG label="Qtd. de cotas" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0" min="0" value={cotas} onChange={e=>setCotas(e.target.value)}/></FG>
              <FG label="Preço médio (R$)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={precoMedio} onChange={e=>setPrecoMedio(e.target.value)}/></FG>
              <FG label="Preço atual (R$)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={precoAtual} onChange={e=>setPrecoAtual(e.target.value)}/></FG>
              <FG label="Último dividendo/cota (R$)" T={T}><input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.001" value={ultimoDividendo} onChange={e=>setUltimoDividendo(e.target.value)}/></FG>
            </div>
            <div style={{ display:"flex",gap:8,marginTop:8 }}>
              <button onClick={handleSave} style={{ flex:2,padding:10,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:500,cursor:"pointer" }}>Salvar</button>
              <button style={{ ...bSm(T),flex:1 }} onClick={resetForm}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
      {!showForm&&!editId&&<button onClick={()=>setShowForm(true)} style={{ width:"100%",padding:10,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:500,cursor:"pointer",marginTop:4 }}>+ Adicionar FII</button>}
    </div>
  );
}

// ============================================================
// COMPROMISSOS FIXOS
// ============================================================
function Compromissos({ data, updateData, T }) {
  const compromissos = data.compromissos || [];
  const planejados   = data.planejados   || [];
  const mk = currentMonthKey();

  // --- aba ativa: "fixas" ou "planejados"
  const [aba, setAba]         = useState("fixas");

  // --- form fixas
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId]     = useState(null);
  const [nome, setNome]         = useState("");
  const [valor, setValor]       = useState("");

  // --- form planejados
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editPlanId, setEditPlanId]     = useState(null);
  const [planNome, setPlanNome]         = useState("");
  const [planValor, setPlanValor]       = useState("");
  const [planMes, setPlanMes]           = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth()+1);
    return d.toISOString().slice(0,7);
  });

  // ── FIXAS ──
  function handleSave() {
    const v = parseFloat(valor);
    if (!nome.trim() || !v || v <= 0) { alert("Preencha nome e valor."); return; }
    updateData(d => {
      const lista = d.compromissos || [];
      if (editId) {
        d.compromissos = lista.map(c => c.id === editId ? { ...c, nome: nome.trim(), valor: v } : c);
      } else {
        d.compromissos = [...lista, { id: Date.now(), nome: nome.trim(), valor: v, pago: {} }].sort((a,b)=>a.nome.localeCompare(b.nome,"pt"));
      }
      return d;
    });
    setNome(""); setValor(""); setShowForm(false); setEditId(null);
  }
  function handleEdit(c) { setEditId(c.id); setNome(c.nome); setValor(String(c.valor)); setShowForm(true); }
  function handleDelete(id) {
    if (!window.confirm("Apagar este compromisso?")) return;
    updateData(d => { d.compromissos = (d.compromissos||[]).filter(c => c.id !== id); return d; });
  }
  function togglePago(c) {
    const pagoAtual = !!(c.pago && c.pago[mk]);
    const idStr = String(c.id);
    updateData(d => {
      d.compromissos = (d.compromissos||[]).map(x =>
        String(x.id) === idStr ? { ...x, pago: { ...(x.pago||{}), [mk]: !pagoAtual } } : x
      );
      if (!pagoAtual) {
        d.transactions = [...(d.transactions||[]), {
          id: Date.now() + Math.floor(Math.random()*9999),
          type: "expense",
          value: c.valor,
          category: c.category || "Fixas",
          description: c.nome,
          date: todayStr(),
          _fromFixa: idStr,
          _mesPago: mk,
        }];
      } else {
        d.transactions = (d.transactions||[]).filter(t =>
          !(String(t._fromFixa) === idStr && t._mesPago === mk)
        );
      }
      return d;
    });
  }

  // ── PLANEJADOS ──
  function handleSavePlan() {
    const v = parseFloat(planValor);
    if (!planNome.trim() || !v || v <= 0 || !planMes) { alert("Preencha nome, valor e mês."); return; }
    updateData(d => {
      const lista = d.planejados || [];
      if (editPlanId) {
        d.planejados = lista.map(p => p.id === editPlanId ? { ...p, nome: planNome.trim(), valor: v, mes: planMes } : p);
      } else {
        d.planejados = [...lista, { id: Date.now(), nome: planNome.trim(), valor: v, mes: planMes, pago: false }];
      }
      return d;
    });
    setPlanNome(""); setPlanValor(""); setShowPlanForm(false); setEditPlanId(null);
  }
  function handleEditPlan(p) { setEditPlanId(p.id); setPlanNome(p.nome); setPlanValor(String(p.valor)); setPlanMes(p.mes); setShowPlanForm(true); }
  function handleDeletePlan(id) {
    if (!window.confirm("Apagar este planejamento?")) return;
    updateData(d => { d.planejados = (d.planejados||[]).filter(p => p.id !== id); return d; });
  }
  function togglePlanPago(p) {
    updateData(d => togglePlanejadoD(d, p.id));
  }

  // totais fixas
  const total = compromissos.reduce((s,c) => s + c.valor, 0);
  const pagos = compromissos.filter(c => c.pago && c.pago[mk]);
  const pendentes = compromissos.filter(c => !(c.pago && c.pago[mk]));
  const totalPago = pagos.reduce((s,c) => s + c.valor, 0);
  const totalPendente = pendentes.reduce((s,c) => s + c.valor, 0);

  // planejados agrupados por mês
  const planesByMes = {};
  [...planejados].sort((a,b)=>a.mes.localeCompare(b.mes)).forEach(p => {
    if (!planesByMes[p.mes]) planesByMes[p.mes] = [];
    planesByMes[p.mes].push(p);
  });

  const tabStyle = (active) => ({
    flex:1, padding:"8px 4px", border:"none", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight:600,
    background: active ? "#1a1a1a" : "transparent",
    color: active ? "#fff" : T.textMuted,
  });

  return (
    <div>
      {/* ABAS */}
      <div style={{ display:"flex", gap:4, background:T.bg2, borderRadius:10, padding:4, marginBottom:14, border:`0.5px solid ${T.border}` }}>
        <button style={tabStyle(aba==="fixas")} onClick={()=>setAba("fixas")}>📌 Despesas Fixas</button>
        <button style={tabStyle(aba==="planejados")} onClick={()=>setAba("planejados")}>🗓 Planejamento</button>
      </div>

      {/* ══ ABA FIXAS ══ */}
      {aba === "fixas" && (<>
        {!showForm && !editId && (
          <button onClick={()=>setShowForm(true)} style={{ width:"100%", padding:10, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer", marginBottom:8 }}>
            + Novo Lançamento
          </button>
        )}
        <Card T={T}>
          <ST T={T}>Compromissos fixos — {monthLabel(mk)}</ST>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6, marginBottom:10 }}>
            <div style={{ background:T.metric, borderRadius:8, padding:"8px 6px", textAlign:"center" }}>
              <div style={{ fontSize:10, color:T.textMuted, marginBottom:2 }}>Total/mês</div>
              <div style={{ fontSize:13, fontWeight:600, color:"#E24B4A" }}>{fmt(total)}</div>
            </div>
            <div style={{ background:"#E1F5EE", borderRadius:8, padding:"8px 6px", textAlign:"center" }}>
              <div style={{ fontSize:10, color:"#085041", marginBottom:2 }}>Pagos</div>
              <div style={{ fontSize:13, fontWeight:600, color:"#1D9E75" }}>{fmt(totalPago)}</div>
            </div>
            <div style={{ background:"#FCEBEB", borderRadius:8, padding:"8px 6px", textAlign:"center" }}>
              <div style={{ fontSize:10, color:"#501313", marginBottom:2 }}>Pendentes</div>
              <div style={{ fontSize:13, fontWeight:600, color:"#E24B4A" }}>{fmt(totalPendente)}</div>
            </div>
          </div>
        </Card>

        {compromissos.length === 0 ? (
          <Emp T={T}>Nenhuma despesa fixa cadastrada ainda.</Emp>
        ) : (
          <Card T={T}>
            <ST T={T}>Lista</ST>
            {[...compromissos].sort((a,b) => a.nome.localeCompare(b.nome,"pt")).map(c => {
              const pago = c.pago && c.pago[mk];
              return (
                <div key={c.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:`0.5px solid ${T.border}` }}>
                  <div onClick={() => togglePago(c)} style={{ width:22, height:22, borderRadius:6, border:`1.5px solid ${pago?"#1D9E75":T.border}`, background:pago?"#1D9E75":"transparent", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", flexShrink:0 }}>
                    {pago && <span style={{ color:"#fff", fontSize:13, lineHeight:1 }}>✓</span>}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:500, color:pago?T.textMuted:T.text, textDecoration:pago?"line-through":"none" }}>{c.nome}</div>
                    <div style={{ fontSize:11, color:T.textMuted }}>{pago ? "✓ Pago este mês" : "Pendente"}</div>
                  </div>
                  <div style={{ fontSize:14, fontWeight:600, color:pago?"#1D9E75":"#E24B4A" }}>{fmt(c.valor)}</div>
                  <button onClick={() => handleEdit(c)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:14, padding:4 }}>✏️</button>
                  <button onClick={() => handleDelete(c.id)} style={{ background:"none", border:"none", color:"#E24B4A", cursor:"pointer", fontSize:14, padding:4 }}>✕</button>
                </div>
              );
            })}
          </Card>
        )}

        {(showForm||editId) && (
          <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <div style={{ background:T.card,borderRadius:14,padding:24,width:"90%",maxWidth:400,boxShadow:"0 8px 32px rgba(0,0,0,.25)",position:"relative" }}>
              <button onClick={()=>{setShowForm(false);setEditId(null);setNome("");setValor("");}} style={{ position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,cursor:"pointer",color:T.textMuted,lineHeight:1 }}>✕</button>
              <ST T={T}>{editId ? "Editar compromisso" : "Novo compromisso"}</ST>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
                <FG label="Nome" T={T}>
                  <input style={iStyle(T)} type="text" placeholder="Ex: Aluguel, Celular..." value={nome} onChange={e=>setNome(e.target.value)}/>
                </FG>
                <FG label="Valor (€)" T={T}>
                  <input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={valor} onChange={e=>setValor(e.target.value)}/>
                </FG>
              </div>
              <div style={{ display:"flex", gap:8 }}>
                <button onClick={handleSave} style={{ flex:2, padding:10, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer" }}>Salvar</button>
                <button onClick={()=>{setShowForm(false);setEditId(null);setNome("");setValor("");}} style={{ ...bSm(T), flex:1 }}>Cancelar</button>
              </div>
            </div>
          </div>
        )}
      </>)}

      {/* ══ ABA PLANEJAMENTO ══ */}
      {aba === "planejados" && (<>
        {!showPlanForm && !editPlanId && (
          <button onClick={()=>setShowPlanForm(true)} style={{ width:"100%", padding:10, background:"#BA7517", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer", marginBottom:8 }}>
            + Novo Lançamento
          </button>
        )}
        <Card T={T}>
          <ST T={T}>Gastos planejados</ST>
          <div style={{ fontSize:12, color:T.textMuted, marginBottom:8 }}>
            Reserve valores para meses futuros. Ao marcar como feito, o gasto entra no Histórico e abate do saldo. Se não der, use → para jogar para o próximo mês.
          </div>
        </Card>

        {Object.keys(planesByMes).length === 0 ? (
          <Emp T={T}>Nenhum gasto planejado ainda.</Emp>
        ) : Object.keys(planesByMes).map(mes => {
          const lista = planesByMes[mes];
          const totalMes = lista.reduce((s,p)=>s+p.valor,0);
          const pagosMes = lista.filter(p=>p.pago).reduce((s,p)=>s+p.valor,0);
          return (
            <Card key={mes} T={T}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
                <ST T={T}>{monthLabel(mes)}</ST>
                <div style={{ fontSize:12, color:T.textMuted }}>Total: <b style={{ color:"#BA7517" }}>{fmt(totalMes)}</b>{pagosMes>0&&<> · Pago: <b style={{ color:"#1D9E75" }}>{fmt(pagosMes)}</b></>}</div>
              </div>
              {lista.map(p => (
                <div key={p.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 0", borderBottom:`0.5px solid ${T.border}` }}>
                  <div onClick={()=>togglePlanPago(p)} style={{ width:22, height:22, borderRadius:6, border:`1.5px solid ${p.pago?"#1D9E75":"#BA7517"}`, background:p.pago?"#1D9E75":"transparent", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", flexShrink:0 }}>
                    {p.pago && <span style={{ color:"#fff", fontSize:13, lineHeight:1 }}>✓</span>}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:500, color:p.pago?T.textMuted:T.text, textDecoration:p.pago?"line-through":"none" }}>{p.nome}</div>
                  </div>
                  <div style={{ fontSize:13, fontWeight:600, color:p.pago?"#1D9E75":"#BA7517" }}>{fmt(p.valor)}</div>
                  {!p.pago && <button title="Jogar para o próximo mês" onClick={()=>updateData(d=>movePlanejadoD(d,p.id))} style={{ background:"none", border:`0.5px solid ${T.border}`, borderRadius:6, color:T.textMuted, cursor:"pointer", fontSize:14, padding:"1px 7px" }}>→</button>}
                  <button onClick={()=>handleEditPlan(p)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:14, padding:4 }}>✏️</button>
                  <button onClick={()=>handleDeletePlan(p.id)} style={{ background:"none", border:"none", color:"#E24B4A", cursor:"pointer", fontSize:14, padding:4 }}>✕</button>
                </div>
              ))}
            </Card>
          );
        })}

        {(showPlanForm||editPlanId) && (
          <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <div style={{ background:T.card,borderRadius:14,padding:24,width:"90%",maxWidth:400,boxShadow:"0 8px 32px rgba(0,0,0,.25)",position:"relative" }}>
              <button onClick={()=>{setShowPlanForm(false);setEditPlanId(null);setPlanNome("");setPlanValor("");}} style={{ position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,cursor:"pointer",color:T.textMuted,lineHeight:1 }}>✕</button>
              <ST T={T}>{editPlanId ? "Editar planejamento" : "Novo gasto planejado"}</ST>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
                <FG label="Descrição" T={T}>
                  <input style={iStyle(T)} type="text" placeholder="Ex: Pneu bicicleta" value={planNome} onChange={e=>setPlanNome(e.target.value)}/>
                </FG>
                <FG label="Valor (€)" T={T}>
                  <input style={iStyle(T)} type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={planValor} onChange={e=>setPlanValor(e.target.value)}/>
                </FG>
              </div>
              <FG label="Mês previsto" T={T}>
                <input style={iStyle(T)} type="month" value={planMes} onChange={e=>setPlanMes(e.target.value)}/>
              </FG>
              <div style={{ display:"flex", gap:8, marginTop:10 }}>
                <button onClick={handleSavePlan} style={{ flex:2, padding:10, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer" }}>Salvar</button>
                <button onClick={()=>{setShowPlanForm(false);setEditPlanId(null);setPlanNome("");setPlanValor("");}} style={{ ...bSm(T), flex:1 }}>Cancelar</button>
              </div>
            </div>
          </div>
        )}
      </>)}
    </div>
  );
}

// ============================================================
// INVESTIMENTOS (wrapper com sub-abas: FIIs e Caixinhas)
// ============================================================
function Investimentos({ data, updateData, T }) {
  const [sub, setSub] = useState("fiis");
  const tabStyle = (active) => ({
    flex:1, padding:"8px 4px", border:"none", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight:600,
    background: active ? "#1a1a1a" : "transparent",
    color: active ? "#fff" : T.textMuted,
  });
  return (
    <div>
      <div style={{ display:"flex", gap:4, background:T.bg2, borderRadius:10, padding:4, marginBottom:14, border:`0.5px solid ${T.border}` }}>
        <button style={tabStyle(sub==="fiis")} onClick={()=>setSub("fiis")}>🏢 FIIs</button>
        <button style={tabStyle(sub==="caixinhas")} onClick={()=>setSub("caixinhas")}>🐷 Caixinhas</button>
      </div>
      {sub==="fiis"      && <FIIs      data={data} updateData={updateData} T={T}/>}
      {sub==="caixinhas" && <Caixinhas data={data} updateData={updateData} T={T}/>}
    </div>
  );
}

// ============================================================
// POUPANÇA (wrapper com sub-abas: Wise e Desafio 52)
// ============================================================
function Poupanca({ data, updateData, T }) {
  const [sub, setSub] = useState("wise");
  const tabStyle = (active) => ({
    flex:1, padding:"8px 4px", border:"none", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight:600,
    background: active ? "#1a1a1a" : "transparent",
    color: active ? "#fff" : T.textMuted,
  });
  return (
    <div>
      <div style={{ display:"flex", gap:4, background:T.bg2, borderRadius:10, padding:4, marginBottom:14, border:`0.5px solid ${T.border}` }}>
        <button style={tabStyle(sub==="wise")} onClick={()=>setSub("wise")}>💱 Wise</button>
        <button style={tabStyle(sub==="desafio")} onClick={()=>setSub("desafio")}>🎯 Desafio 52</button>
      </div>
      {sub==="wise"    && <Wise      data={data} updateData={updateData} T={T}/>}
      {sub==="desafio" && <Desafio52 data={data} updateData={updateData} T={T}/>}
    </div>
  );
}

// ============================================================
// WISE — controle simples de saldo
// ============================================================
function Wise({ data, updateData, T }) {
  const wise = data.wise || { transactions: [] };
  const txs  = wise.transactions || [];

  const [showForm, setShowForm] = useState(false);
  const [tipo, setTipo]         = useState("expense");
  const [valor, setValor]       = useState("");
  const [desc, setDesc]         = useState("");
  const [data_, setData_]       = useState(todayStr());

  const saldo    = txs.reduce((s,t) => t.tipo==="income" ? s+t.valor : s-t.valor, 0);
  const entradas = txs.filter(t=>t.tipo==="income").reduce((s,t)=>s+t.valor,0);
  const saidas   = txs.filter(t=>t.tipo==="expense").reduce((s,t)=>s+t.valor,0);

  function handleSave() {
    const v = parseFloat(valor);
    if (!v || v<=0) { alert("Informe um valor válido."); return; }
    updateData(d => {
      if (!d.wise) d.wise = { transactions: [] };
      d.wise = { ...d.wise, transactions: [...(d.wise.transactions||[]), {
        id: Date.now(), tipo, valor: v, desc: desc.trim(), data: data_
      }]};
      return d;
    });
    setValor(""); setDesc(""); setData_(todayStr()); setShowForm(false);
  }
  function handleDelete(id) {
    if (!window.confirm("Apagar este lançamento?")) return;
    updateData(d => {
      d.wise = { ...d.wise, transactions: (d.wise.transactions||[]).filter(t=>t.id!==id) };
      return d;
    });
  }

  const fmtW = n => "€ " + Number(n).toLocaleString("pt-PT",{minimumFractionDigits:2,maximumFractionDigits:2});

  return (
    <div>
      {/* botão no topo */}
      {!showForm && (
        <button onClick={()=>setShowForm(true)} style={{ width:"100%", padding:10, background:"#185FA5", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer", marginBottom:12 }}>
          + Novo Lançamento
        </button>
      )}

      {/* resumo */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:12 }}>
        <div style={{ background:T.metric, borderRadius:10, padding:"10px 8px", textAlign:"center", border:`0.5px solid ${T.border}` }}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Entradas</div>
          <div style={{ fontSize:14, fontWeight:700, color:"#1D9E75" }}>{fmtW(entradas)}</div>
        </div>
        <div style={{ background:T.metric, borderRadius:10, padding:"10px 8px", textAlign:"center", border:`0.5px solid ${T.border}` }}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Saídas</div>
          <div style={{ fontSize:14, fontWeight:700, color:"#E24B4A" }}>{fmtW(saidas)}</div>
        </div>
        <div style={{ background:T.metric, borderRadius:10, padding:"10px 8px", textAlign:"center", border:`0.5px solid ${T.border}` }}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Saldo</div>
          <div style={{ fontSize:14, fontWeight:700, color:saldo>=0?"#185FA5":"#E24B4A" }}>{fmtW(saldo)}</div>
        </div>
      </div>

      {/* modal novo lançamento */}
      {showForm && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
          <div style={{ background:T.card,borderRadius:14,padding:24,width:"90%",maxWidth:400,boxShadow:"0 8px 32px rgba(0,0,0,.25)",position:"relative" }}>
            <button onClick={()=>{setShowForm(false);setValor("");setDesc("");}} style={{ position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,cursor:"pointer",color:T.textMuted }}>✕</button>
            <div style={{ fontSize:15,fontWeight:700,color:T.text,marginBottom:14 }}>Novo lançamento Wise</div>
            {/* tipo */}
            <div style={{ display:"flex",gap:8,marginBottom:12 }}>
              {[["income","Entrada","#1D9E75"],["expense","Saída","#E24B4A"]].map(([v,l,c])=>(
                <button key={v} onClick={()=>setTipo(v)}
                  style={{ flex:1,padding:8,borderRadius:8,border:`2px solid ${tipo===v?c:T.border}`,background:tipo===v?c:"transparent",color:tipo===v?"#fff":T.text,fontWeight:600,cursor:"pointer",fontSize:13 }}>
                  {l}
                </button>
              ))}
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10 }}>
              <div>
                <div style={{ fontSize:11,color:T.textMuted,marginBottom:4 }}>Valor (€)</div>
                <input style={{ width:"100%",padding:"8px 10px",borderRadius:8,border:`1px solid ${T.border}`,background:T.input,color:T.inputText,fontSize:14,boxSizing:"border-box" }}
                  type="number" inputMode="decimal" placeholder="0,00" min="0" step="0.01" value={valor} onChange={e=>setValor(e.target.value)}/>
              </div>
              <div>
                <div style={{ fontSize:11,color:T.textMuted,marginBottom:4 }}>Data</div>
                <input style={{ width:"100%",padding:"8px 10px",borderRadius:8,border:`1px solid ${T.border}`,background:T.input,color:T.inputText,fontSize:14,boxSizing:"border-box" }}
                  type="date" value={data_} onChange={e=>setData_(e.target.value)}/>
              </div>
            </div>
            <div style={{ marginBottom:12 }}>
              <div style={{ fontSize:11,color:T.textMuted,marginBottom:4 }}>Descrição (opcional)</div>
              <input style={{ width:"100%",padding:"8px 10px",borderRadius:8,border:`1px solid ${T.border}`,background:T.input,color:T.inputText,fontSize:14,boxSizing:"border-box" }}
                type="text" placeholder="Ex: Recarga, Compra online..." value={desc} onChange={e=>setDesc(e.target.value)}/>
            </div>
            <button onClick={handleSave} style={{ width:"100%",padding:10,background:"#185FA5",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:600,cursor:"pointer" }}>Salvar</button>
          </div>
        </div>
      )}

      {/* lista */}
      {txs.length===0 ? (
        <div style={{ textAlign:"center",color:T.textMuted,padding:24,fontSize:14 }}>Nenhum lançamento ainda.</div>
      ) : (
        <div style={{ background:T.card,borderRadius:12,border:`0.5px solid ${T.border}`,overflow:"hidden" }}>
          {[...txs].sort((a,b)=>b.data.localeCompare(a.data)).map((t,i,arr)=>(
            <div key={t.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"12px 14px",borderBottom:i<arr.length-1?`0.5px solid ${T.border}`:"none" }}>
              <div style={{ width:8,height:8,borderRadius:"50%",background:t.tipo==="income"?"#1D9E75":"#E24B4A",flexShrink:0 }}/>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13,fontWeight:500,color:T.text }}>{t.desc||( t.tipo==="income"?"Entrada":"Saída")}</div>
                <div style={{ fontSize:11,color:T.textMuted }}>{t.data.split("-").reverse().join("/")}</div>
              </div>
              <div style={{ fontSize:14,fontWeight:700,color:t.tipo==="income"?"#1D9E75":"#E24B4A" }}>
                {t.tipo==="income"?"+":"-"} {fmtW(t.valor)}
              </div>
              <button onClick={()=>handleDelete(t.id)} style={{ background:"none",border:"none",color:"#E24B4A",cursor:"pointer",fontSize:14,padding:4 }}>✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// DESAFIO DAS 52 SEMANAS (€)
// data.desafio52 = { semanas: { "1": { valor?: number, feito?: boolean }, ... } }
// - Semana 1 = 1 € por padrão; cada semana seguinte = valor da anterior + 1 €
// - "valor" só existe quando o usuário edita o depósito daquela semana
// - Só contam como guardado as semanas marcadas como Feito
// ============================================================
function Desafio52({ data, updateData, T }) {
  const semanas = (data.desafio52 || {}).semanas || {};
  const [editN, setEditN]     = useState(null);
  const [editVal, setEditVal] = useState("");

  const rows = [];
  let prev = 0, acum = 0;
  for (let n = 1; n <= 52; n++) {
    const s = semanas[n] || {};
    const valor = (s.valor !== undefined && s.valor !== null) ? s.valor : (n === 1 ? 1 : prev + 1);
    prev = valor;
    acum += valor;
    rows.push({ n, valor, feito: !!s.feito, manual: s.valor !== undefined && s.valor !== null, acum });
  }
  const inicio = (data.desafio52 || {}).inicio || "2027-01-04";
  const [iy, im, id0] = inicio.split("-").map(Number);
  rows.forEach(r => {
    const dt = new Date(iy, im - 1, id0 + 7 * (r.n - 1));
    r.mes = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0");
    r.data = String(dt.getDate()).padStart(2, "0") + "/" + String(dt.getMonth() + 1).padStart(2, "0");
  });
  const meses = [];
  rows.forEach(r => {
    let g = meses[meses.length - 1];
    if (!g || g.mes !== r.mes) { g = { mes: r.mes, rows: [] }; meses.push(g); }
    g.rows.push(r);
  });
  const hojeMk = currentMonthKey();
  const [fechados, setFechados] = useState({});
  const aberto = (mes) => fechados[mes] !== undefined ? !fechados[mes] : mes === hojeMk;
  const meta      = rows.reduce((s, r) => s + r.valor, 0);
  const guardado  = rows.filter(r => r.feito).reduce((s, r) => s + r.valor, 0);
  const falta     = Math.max(0, meta - guardado);
  const progresso = meta > 0 ? guardado / meta : 0;
  const qtdFeitas = rows.filter(r => r.feito).length;

  function setSemana(n, patch, removeKeys) {
    updateData(d => {
      const base = (d.desafio52 || {}).semanas || {};
      const atual = { ...(base[n] || {}), ...patch };
      (removeKeys || []).forEach(k => { delete atual[k]; });
      d.desafio52 = { ...(d.desafio52 || {}), semanas: { ...base, [n]: atual } };
      return d;
    });
  }
  function toggleFeito(r) { setSemana(r.n, { feito: !r.feito }); }
  function openEdit(r)    { setEditN(r.n); setEditVal(String(r.valor)); }
  function closeEdit()    { setEditN(null); setEditVal(""); }
  function saveEdit() {
    const v = parseFloat(editVal);
    if (isNaN(v) || v < 0) { alert("Informe um valor válido."); return; }
    setSemana(editN, { valor: v });
    closeEdit();
  }
  function restoreAuto() {
    setSemana(editN, {}, ["valor"]);
    closeEdit();
  }

  const card = { background:T.metric, borderRadius:10, padding:"10px 8px", textAlign:"center", border:`0.5px solid ${T.border}` };
  const cols = "44px 1fr 1fr 92px";

  return (
    <div>
      {/* resumo */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:10 }}>
        <div style={card}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Meta planejada</div>
          <div style={{ fontSize:15, fontWeight:700, color:T.text }}>{fmt(meta)}</div>
        </div>
        <div style={card}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Total guardado</div>
          <div style={{ fontSize:15, fontWeight:700, color:"#1D9E75" }}>{fmt(guardado)}</div>
        </div>
        <div style={card}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Falta para a meta</div>
          <div style={{ fontSize:15, fontWeight:700, color:"#BA7517" }}>{fmt(falta)}</div>
        </div>
        <div style={card}>
          <div style={{ fontSize:10, color:T.textMuted, marginBottom:4 }}>Progresso</div>
          <div style={{ fontSize:15, fontWeight:700, color:"#185FA5" }}>{(progresso*100).toFixed(1).replace(".",",")}%</div>
          <div style={{ fontSize:9, color:T.textMuted, marginTop:2 }}>{qtdFeitas}/52 semanas</div>
        </div>
      </div>
      <div style={{ height:8, background:T.bg2, borderRadius:6, overflow:"hidden", marginBottom:12, border:`0.5px solid ${T.border}` }}>
        <div style={{ width:`${Math.min(100, progresso*100)}%`, height:"100%", background:"#1D9E75", transition:"width .3s" }}/>
      </div>

      {/* início do desafio */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, marginBottom:10, fontSize:12, color:T.textMuted }}>
        <span>Início do desafio (semana 1)</span>
        <input type="date" value={inicio} style={{ ...iStyle(T), width:150 }}
          onChange={e=>{ const v=e.target.value; if(!v) return; updateData(d=>{ d.desafio52={...(d.desafio52||{}), inicio:v}; return d; }); }}/>
      </div>

      {/* semanas por mês */}
      {meses.map(g => {
        const aberta = aberto(g.mes);
        const totMes = g.rows.reduce((s,r)=>s+r.valor,0);
        const feitoMes = g.rows.filter(r=>r.feito).reduce((s,r)=>s+r.valor,0);
        const qtdMes = g.rows.filter(r=>r.feito).length;
        return (
          <div key={g.mes} style={{ background:T.card, borderRadius:12, border:`0.5px solid ${T.border}`, overflow:"hidden", marginBottom:8 }}>
            <div onClick={()=>setFechados(f=>({ ...f, [g.mes]: aberta }))}
              style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, padding:"10px 12px", background:T.bg2, cursor:"pointer" }}>
              <div>
                <div style={{ fontSize:13, fontWeight:700, color:T.text }}>{aberta?"▾":"▸"} {monthLabel(g.mes)}</div>
                <div style={{ fontSize:10, color:T.textMuted, marginTop:2 }}>Sem. {g.rows[0].n}{g.rows.length>1?`–${g.rows[g.rows.length-1].n}`:""} · {qtdMes}/{g.rows.length} feitas</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12, fontWeight:700, color:T.text }}>{fmt(totMes)}</div>
                <div style={{ fontSize:10, color:"#1D9E75" }}>guardado {fmt(feitoMes)}</div>
              </div>
            </div>
            {aberta && (<>
              <div style={{ display:"grid", gridTemplateColumns:cols, gap:6, padding:"6px 12px", fontSize:10, fontWeight:600, color:T.textMuted, textTransform:"uppercase", letterSpacing:".04em" }}>
                <div>Sem.</div><div>Depósito</div><div>Acumulado</div><div style={{ textAlign:"center" }}>Status</div>
              </div>
              {g.rows.map((r, i) => (
                <div key={r.n} style={{ display:"grid", gridTemplateColumns:cols, gap:6, alignItems:"center", padding:"9px 12px", borderTop:`0.5px solid ${T.border}`, opacity: r.feito ? 0.9 : 1 }}>
                  <div style={{ fontSize:13, fontWeight:600, color:T.textMuted }}>{r.n}<div style={{ fontSize:9, fontWeight:400 }}>{r.data}</div></div>
                  <div onClick={()=>openEdit(r)} style={{ fontSize:13, fontWeight:600, color: r.feito ? "#1D9E75" : T.text, cursor:"pointer" }}>
                    {fmt(r.valor)} <span style={{ fontSize:11, color:T.textMuted }}>✏️</span>
                  </div>
                  <div style={{ fontSize:13, color:T.textMuted }}>{fmt(r.acum)}</div>
                  <button onClick={()=>toggleFeito(r)}
                    style={{ padding:"5px 0", borderRadius:14, border:`1.5px solid ${r.feito?"#1D9E75":T.border}`, background:r.feito?"#1D9E75":"transparent", color:r.feito?"#fff":T.textMuted, fontSize:11, fontWeight:600, cursor:"pointer" }}>
                    {r.feito ? "✓ Feito" : "Pendente"}
                  </button>
                </div>
              ))}
            </>)}
          </div>
        );
      })}

      {/* modal editar depósito */}
      {editN !== null && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
          <div style={{ background:T.card,borderRadius:14,padding:24,width:"90%",maxWidth:400,boxShadow:"0 8px 32px rgba(0,0,0,.25)",position:"relative" }}>
            <button onClick={closeEdit} style={{ position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,cursor:"pointer",color:T.textMuted,lineHeight:1 }}>✕</button>
            <ST T={T}>Depósito da semana {editN}</ST>
            <div style={{ fontSize:12, color:T.textMuted, marginBottom:10 }}>
              As semanas seguintes passam a somar +1 € a partir deste valor.
            </div>
            <FG label="Valor (€)" T={T}>
              <input style={iStyle(T)} type="number" inputMode="decimal" min="0" step="0.01" value={editVal} onChange={e=>setEditVal(e.target.value)} autoFocus/>
            </FG>
            <div style={{ display:"flex", gap:8, marginTop:12 }}>
              <button onClick={saveEdit} style={{ flex:2, padding:10, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer" }}>Salvar</button>
              <button onClick={closeEdit} style={{ ...bSm(T), flex:1 }}>Cancelar</button>
            </div>
            {(semanas[editN] || {}).valor !== undefined && (semanas[editN] || {}).valor !== null && (
              <button onClick={restoreAuto} style={{ ...bSm(T), width:"100%", marginTop:8 }}>Voltar ao automático (anterior + 1 €)</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// CATEGORIAS
// ============================================================
function Categories({ data, updateData, T }) {
  const [newCat,setNewCat]=useState("");
  const [showCatForm,setShowCatForm]=useState(false);
  function addCat(){const val=newCat.trim();if(!val||data.categories.includes(val))return;updateData(d=>{d.categories=[...d.categories,val].sort((a,b)=>a.localeCompare(b,'pt'));return d;});setNewCat("");setShowCatForm(false);}
  function deleteCat(cat){updateData(d=>{d.categories=d.categories.filter(c=>c!==cat);return d;});}
  return (<>
    <Card T={T}><ST T={T}>Categorias ativas</ST>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))",gap:8,marginBottom:12 }}>
        {[...data.categories].sort((a,b)=>a.localeCompare(b,'pt')).map(c=>(<div key={c} style={{ display:"flex",alignItems:"center",justifyContent:"space-between",gap:6,padding:"8px 10px",background:T.metric,border:`0.5px solid ${T.border}`,borderRadius:8 }}><span style={{ fontSize:13,color:T.text }}>{c}</span><button onClick={()=>deleteCat(c)} style={{ background:"none",border:"none",color:T.textMuted,cursor:"pointer",fontSize:12 }}>✕</button></div>))}
      </div>
      <button style={{ ...bSm(T),width:"100%" }} onClick={()=>setShowCatForm(true)}>+ Nova categoria</button>
    </Card>
    {showCatForm&&(
      <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
        <div style={{ background:T.card,borderRadius:14,padding:24,width:"90%",maxWidth:400,boxShadow:"0 8px 32px rgba(0,0,0,.25)",position:"relative" }}>
          <button onClick={()=>{setShowCatForm(false);setNewCat("");}} style={{ position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,cursor:"pointer",color:T.textMuted,lineHeight:1 }}>✕</button>
          <ST T={T}>Nova categoria</ST>
          <FG label="Nome da categoria" T={T}>
            <input style={iStyle(T)} type="text" placeholder="Nova categoria..." maxLength={30} value={newCat} onChange={e=>setNewCat(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addCat()} autoFocus/>
          </FG>
          <div style={{ display:"flex",gap:8,marginTop:4 }}>
            <button style={{ flex:2,padding:10,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:500,cursor:"pointer" }} onClick={addCat}>Adicionar</button>
            <button style={{ ...bSm(T),flex:1 }} onClick={()=>{setShowCatForm(false);setNewCat("");}}>Cancelar</button>
          </div>
        </div>
      </div>
    )}
  </>);
}

// ============================================================
// CONFIGURAÇÕES
// ============================================================
// Lê o CSV exportado pelo Histórico: "Data";"Tipo";"Categoria";"Descrição";"Valor (€)"
// Ignora cabeçalho, linhas em branco e linhas de total (só aceita linhas com data dd/mm/aaaa).
function parseCsvFincheck(text) {
  const t = String(text || "").replace(/^\uFEFF/, "");
  const linhas = []; let campo = "", linha = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') { if (t[i+1] === '"') { campo += '"'; i++; } else aspas = false; }
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ";") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i+1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += c;
  }
  if (campo !== "" || linha.length) { linha.push(campo); linhas.push(linha); }

  const out = [];
  linhas.forEach(l => {
    const m = (l[0] || "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return;
    const tipoTxt = (l[1] || "").trim().toLowerCase();
    const type = tipoTxt.startsWith("entrada") ? "income" : (tipoTxt.startsWith("sa") ? "expense" : null);
    if (!type) return;
    let v = String(l[4] || "").replace(/[^\d,.\-]/g, "");
    if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
    const value = Math.abs(parseFloat(v));
    if (!value || isNaN(value)) return;
    const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (dt.getMonth() !== Number(m[2]) - 1) return;
    out.push({
      date: m[3] + "-" + m[2] + "-" + m[1],
      type,
      category: (l[2] || "").trim() || "Outros",
      description: (l[3] || "").trim(),
      value: Math.round(value * 100) / 100,
    });
  });
  return out;
}

function Settings({ data, updateData, T, usuario, setUsuario }) {
  const [limitVal,setLimitVal]=useState(data.limit||"");
  const [showChangePwd,setShowChangePwd]=useState(false);
  const [oldPwd,setOldPwd]=useState(""),[newPwd,setNewPwd]=useState(""),[confirmPwd,setConfirmPwd]=useState(""),[pwdMsg,setPwdMsg]=useState("");
  const [showExport,setShowExport]=useState(false);
  const fileRef = useRef(null);
  const [imp,setImp]=useState(null);       // { rows, novas } aguardando confirmação
  const [impMsg,setImpMsg]=useState("");

  function onPickCsv(e){
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if(!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCsvFincheck(reader.result);
      if(rows.length===0){ setImp(null); setImpMsg("Não encontrei lançamentos nesse arquivo. Use o CSV exportado pelo Histórico."); return; }
      const novas = [...new Set(rows.map(r=>r.category))].filter(c=>!data.categories.includes(c));
      setImpMsg(""); setImp({ rows, novas });
    };
    reader.readAsText(f, "utf-8");
  }
  function confirmarImport(){
    if(!imp) return;
    // Evita duplicar: lançamentos idênticos que já existem são pulados (respeitando repetições legítimas)
    const sig = (d,t,c,desc,v) => [d,t,c,(desc||"").trim(),Number(v).toFixed(2)].join("|");
    const cont = {};
    (data.transactions||[]).forEach(t=>{ const k=sig(t.date,t.type,t.category,t.description,t.value); cont[k]=(cont[k]||0)+1; });
    const toAdd = []; let repetidas = 0;
    imp.rows.forEach(r=>{
      const k = sig(r.date,r.type,r.category,r.description,r.value);
      if(cont[k]>0){ cont[k]--; repetidas++; } else toAdd.push(r);
    });
    const base = Date.now()*1000;
    updateData(d=>{
      toAdd.forEach((r,i)=>{ d.transactions.push({ id: base+i, type:r.type, value:r.value, date:r.date, category:r.category, description:r.description, recurring:false }); });
      imp.novas.forEach(c=>{ if(!d.categories.includes(c)) d.categories.push(c); });
      d.categories = [...d.categories].sort((a,b)=>a.localeCompare(b,'pt'));
      return d;
    });
    setImp(null);
    setImpMsg("✓ "+toAdd.length+" lançamento"+(toAdd.length!==1?"s":"")+" importado"+(toAdd.length!==1?"s":"")+(repetidas?" ("+repetidas+" já existiam e foram ignorados)":"")+".");
  }

  function saveLimit(){const val=parseFloat(limitVal);if(!val||val<=0){alert("Digite um valor válido.");return;}updateData(d=>{d.limit=val;return d;});alert("Limite salvo: "+fmt(val));}
  function clearAll(){if(!window.confirm("Tem certeza? Todos os dados serão apagados."))return;updateData(()=>defaultData());setLimitVal("");}
  function handleChangePwd(){
    const auth=loadAuth();
    if(hashPin(oldPwd)!==auth.hash){setPwdMsg("PIN atual incorreto.");return;}
    if(newPwd.length<4){setPwdMsg("O novo PIN deve ter pelo menos 4 dígitos.");return;}
    if(newPwd!==confirmPwd){setPwdMsg("Os PINs não coincidem.");return;}
    saveAuth(hashPin(newPwd));setPwdMsg("✓ PIN alterado com sucesso!");
    setOldPwd("");setNewPwd("");setConfirmPwd("");
    setTimeout(()=>{setPwdMsg("");setShowChangePwd(false);},2000);
  }

  const row={ display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"12px 0",borderBottom:`0.5px solid ${T.border}` };
  return (
    <Card T={T}><ST T={T}>Configurações</ST>
      <div style={row}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>Limite de gastos mensais</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Alerta quando saídas ultrapassarem</div></div><input style={{ ...iStyle(T),width:130 }} type="number" inputMode="decimal" placeholder="Ex: 2000" min="0" value={limitVal} onChange={e=>setLimitVal(e.target.value)}/></div>
      <div style={row}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>Limite atual</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>{data.limit?`Definido em ${fmt(data.limit)}/mês`:"Nenhum limite definido"}</div></div><button style={bSm(T)} onClick={saveLimit}>Salvar</button></div>
      <div style={row}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>🔒 Alterar PIN</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Mudar o PIN de acesso ao app</div></div><button style={bSm(T)} onClick={()=>setShowChangePwd(!showChangePwd)}>Alterar</button></div>
      {showChangePwd&&(
        <div style={{ background:T.bg2,borderRadius:10,padding:14,marginBottom:8 }}>
          <FG label="PIN atual" T={T}><PinInput value={oldPwd} onChange={setOldPwd} T={T}/></FG>
          <FG label="Novo PIN" T={T}><PinInput value={newPwd} onChange={setNewPwd} T={T}/></FG>
          <FG label="Confirmar novo PIN" T={T}><PinInput value={confirmPwd} onChange={setConfirmPwd} T={T} onEnter={handleChangePwd}/></FG>
          {pwdMsg&&<div style={{ fontSize:13,color:pwdMsg.startsWith("✓")?"#1D9E75":"#E24B4A",marginBottom:8 }}>{pwdMsg}</div>}
          <button onClick={handleChangePwd} style={{ width:"100%",padding:9,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:500,cursor:"pointer" }}>Confirmar alteração</button>
        </div>
      )}
      <div style={row}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>👤 Quem usa este aparelho</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Os novos lançamentos levam esta letra</div></div>
        <div style={{ display:"flex",gap:6 }}>
          {[["L","Leandro"],["D","Débora"]].map(([l,n])=>(
            <button key={l} onClick={()=>setUsuario(l)} style={{ ...bSm(T),...(usuario===l?{background:"#1a1a1a",color:"#fff",borderColor:"#1a1a1a"}:{}) }}>{l} · {n}</button>
          ))}
        </div></div>
      <div style={row}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>💾 Backup completo (CSV)</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Todas as abas em um arquivo. Aviso no dia 1 de cada mês.</div></div><button style={bSm(T)} onClick={()=>baixarBackup(data)}>Baixar</button></div>
      <div style={row}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>📤 Exportar dados</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Copia os dados para migração</div></div><button style={bSm(T)} onClick={()=>setShowExport(!showExport)}>Exportar</button></div>
      {showExport&&(
        <div style={{ background:T.bg2,borderRadius:10,padding:14,marginBottom:8 }}>
          <div style={{ fontSize:12,color:T.textMuted,marginBottom:8 }}>Seleciona tudo abaixo e copia:</div>
          <textarea
            readOnly
            value={JSON.stringify(data)}
            style={{ width:"100%",height:120,fontFamily:"monospace",fontSize:10,padding:8,borderRadius:8,border:`0.5px solid ${T.border}`,background:T.input,color:T.inputText,resize:"none" }}
            onFocus={e=>e.target.select()}
          />
        </div>
      )}
      <div style={row}>
        <div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>📥 Importar CSV do Histórico</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Só acrescenta lançamentos, não apaga nada</div></div>
        <button style={bSm(T)} onClick={()=>fileRef.current&&fileRef.current.click()}>Importar</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" onChange={onPickCsv} style={{ display:"none" }}/>
      </div>
      {impMsg && <div style={{ fontSize:12,padding:"8px 0",color:impMsg.startsWith("✓")?"#1D9E75":"#E24B4A" }}>{impMsg}</div>}
      {imp && (() => {
        const ent = imp.rows.filter(r=>r.type==="income"), sai = imp.rows.filter(r=>r.type==="expense");
        const somaE = ent.reduce((s,r)=>s+r.value,0), somaS = sai.reduce((s,r)=>s+r.value,0);
        const datas = imp.rows.map(r=>r.date).sort();
        const br = d => d.split("-").reverse().join("/");
        return (
          <div style={{ background:T.bg2,borderRadius:10,padding:14,margin:"8px 0" }}>
            <div style={{ fontSize:13,fontWeight:600,color:T.text,marginBottom:6 }}>Encontrei {imp.rows.length} lançamentos</div>
            <div style={{ fontSize:12,color:T.textMuted,lineHeight:1.6,marginBottom:10 }}>
              {ent.length} entradas ({fmt(somaE)}) e {sai.length} saídas ({fmt(somaS)})<br/>
              Período: {br(datas[0])} a {br(datas[datas.length-1])}
              {imp.novas.length>0 && <><br/>Categorias novas: {imp.novas.join(", ")}</>}
            </div>
            <div style={{ display:"flex",gap:8 }}>
              <button onClick={confirmarImport} style={{ flex:2,padding:10,background:"#1D9E75",color:"#fff",border:"none",borderRadius:8,fontSize:14,fontWeight:600,cursor:"pointer" }}>Importar agora</button>
              <button onClick={()=>setImp(null)} style={{ ...bSm(T),flex:1 }}>Cancelar</button>
            </div>
          </div>
        );
      })()}
      <div style={{ ...row,borderBottom:"none" }}><div><div style={{ fontSize:13,fontWeight:500,color:T.text }}>Apagar todos os dados</div><div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Remove tudo (não pode ser desfeito)</div></div><button style={{ ...bSm(T),color:"#E24B4A",borderColor:"#E24B4A" }} onClick={clearAll}>Apagar</button></div>
    </Card>
  );
}

// ============================================================
// COMPONENTES AUXILIARES
// ============================================================
function Card({ T, children }){ return <div style={{ background:T.card,border:`0.5px solid ${T.border}`,borderRadius:12,padding:16,marginBottom:12 }}>{children}</div>; }
function ST({ T, children })  { return <div style={{ fontSize:11,fontWeight:600,color:T.textMuted,textTransform:"uppercase",letterSpacing:".05em",marginBottom:10 }}>{children}</div>; }
function Emp({ T, children }) { return <div style={{ textAlign:"center",color:T.textMuted,fontSize:13,padding:24 }}>{children}</div>; }
function MC({ label, value, color, T }) {
  return <div style={{ background:T.metric,borderRadius:8,padding:"8px 6px",textAlign:"center",minWidth:0 }}><div style={{ fontSize:10,color:T.textMuted,marginBottom:4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{label}</div><div style={{ fontSize:12,fontWeight:600,color,wordBreak:"break-all",lineHeight:1.3 }}>{value}</div></div>;
}
function FG({ label, T, children }){ return <div style={{ display:"flex",flexDirection:"column",gap:4,marginBottom:10 }}><label style={{ fontSize:12,color:T.textMuted,fontWeight:500 }}>{label}</label>{children}</div>; }
function TxItem({ tx, T, onDelete, onEdit }) {
  const isIncome=tx.type==="income";
  return (
    <div style={{ display:"flex",alignItems:"center",gap:10,padding:"10px 14px",background:T.card,border:`0.5px solid ${T.border}`,borderRadius:8,marginBottom:6 }}>
      <div title={tx.autor==="D"?"Débora":tx.autor==="L"?"Leandro":"Autor não registrado"} style={{ width:22,height:22,borderRadius:"50%",flexShrink:0,border:`1px solid ${T.border}`,background:T.metric,color:tx.autor?T.text:T.textMuted,display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700 }}>{tx.autor||"·"}</div>
      <div style={{ flex:1,minWidth:0 }}><div style={{ fontSize:13,fontWeight:500,color:T.text }}>{tx.category}{tx.recurring?" 🔄":""}</div>{tx.description&&<div style={{ fontSize:11,color:T.textMuted }}>{tx.description}</div>}</div>
      <div style={{ textAlign:"right",flexShrink:0 }}><div style={{ fontSize:14,fontWeight:600,color:isIncome?"#1D9E75":"#E24B4A" }}>{isIncome?"+":" −"} {fmt(tx.value)}</div><div style={{ fontSize:11,color:T.textMuted }}>{tx.date.split("-").reverse().join("/")}</div></div>
      {onEdit&&<button onClick={onEdit} style={{ background:"none",border:"none",color:T.textMuted,cursor:"pointer",fontSize:14,padding:4 }}>✏️</button>}
      {onDelete&&<button onClick={onDelete} style={{ background:"none",border:"none",color:T.textMuted,cursor:"pointer",fontSize:14,padding:4 }}>✕</button>}
    </div>
  );
}

const iStyle = T => ({ width:"100%",padding:"8px 10px",border:`0.5px solid ${T.border}`,borderRadius:8,background:T.input,color:T.inputText,fontSize:13,fontFamily:"inherit",outline:"none" });
const bSm    = T => ({ padding:"8px 14px",border:`0.5px solid ${T.border}`,borderRadius:8,background:T.card,color:T.text,cursor:"pointer",fontSize:13,fontWeight:500,whiteSpace:"nowrap" });
const tBtn       = { flex:1,padding:8,border:"0.5px solid",borderRadius:8,cursor:"pointer",fontSize:13,fontWeight:500 };
const g3         = { display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,marginBottom:12 };
