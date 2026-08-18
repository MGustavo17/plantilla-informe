"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Building2, Target, Users, ClipboardList, Table2, AlertTriangle, Camera,
  PenLine, ChevronLeft, ChevronRight, Check, Plus, Trash2, Sun, Moon,
  Loader2, Sparkles, Upload, X, Flame, FileDown, RotateCcw
} from "lucide-react";
import { readLocal, writeLocal, removeLocal } from "../lib/storage";

const STEPS = [
  { id: "general", label: "Información General", icon: Building2 },
  { id: "estado", label: "Estado General", icon: Target },
  { id: "participantes", label: "Participantes", icon: Users },
  { id: "trabajo", label: "Trabajo Realizado", icon: ClipboardList },
  { id: "resumen", label: "Resumen de Ejecución", icon: Table2 },
  { id: "conclusiones", label: "Conclusiones y Riesgos", icon: AlertTriangle },
  { id: "fotos", label: "Registro Fotográfico", icon: Camera },
  { id: "firmas", label: "Firmas", icon: PenLine },
];

const FOTO_CATEGORIAS = [
  "Sala de bombas", "Cuarto eléctrico", "Panel contra incendio",
  "Gabinetes", "Rociadores", "Tuberías", "Pruebas hidráulicas", "Otros",
];

const CARGOS_PARTICIPANTE = [
  "Gerente de Proyecto", "Supervisor", "Técnico Líder", "Técnico Instalador", "Ayudante",
];

const NIVELES = Array.from({ length: (2100 - -200) / 100 + 1 }, (_, i) => -200 + i * 100);

const uid = () => Math.random().toString(36).slice(2, 10);

const DRAFT_KEY = "f57-draft:current";
const PROFILE_KEY = "f57-perfil:usuario";

const emptyProfile = () => ({
  proyecto: "", cliente: "",
  firmaNombre: "Marlon Corro", firmaCargo: "Gerente de Proyectos",
  participantesHistorial: [],
});

const emptyForm = (profile) => ({
  proyecto: profile?.proyecto || "", cliente: profile?.cliente || "",
  semanaInicio: "", semanaFin: "",
  estado: { presupuesto: "", recursos: "", cronograma: "", alcance: "" },
  participantes: [{ id: uid(), nombre: "", cargo: "" }],
  trabajoRealizado: "",
  avancePeriodo: [""],
  resumenRows: [{ id: uid(), nivel: "", actividad: "", cantidad: "", observaciones: "" }],
  conclusiones: { logros: [""], observaciones: [""], pendientes: [""], dificultades: [""] },
  fotos: [],
  firmaNombre: profile?.firmaNombre || "", firmaCargo: profile?.firmaCargo || "",
});

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {hint && <span className="block text-xs text-slate-400 mt-0.5">{hint}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function TextInput({ theme, ...props }) {
  return <input {...props} className={`w-full rounded-lg border px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-sky-400 ${theme.input}`} />;
}

function Select({ theme, children, ...props }) {
  return <select {...props} className={`w-full rounded-lg border px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-sky-400 ${theme.input}`}>{children}</select>;
}

function TextArea({ theme, rows = 4, ...props }) {
  return <textarea {...props} rows={rows} className={`w-full rounded-lg border px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-sky-400 resize-none ${theme.input}`} />;
}

function AiButton({ onClick, busy }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-500 hover:text-sky-400 disabled:opacity-50 transition">
      {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
      {busy ? "Redactando…" : "Mejorar redacción con IA"}
    </button>
  );
}

function DynamicList({ theme, items, onChange, placeholder }) {
  const update = (i, v) => onChange(items.map((it, idx) => (idx === i ? v : it)));
  const add = () => onChange([...items, ""]);
  const remove = (i) => onChange(items.filter((_, idx) => idx !== i));
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${theme.dot}`} />
          <input value={it} onChange={(e) => update(i, e.target.value)} placeholder={placeholder}
            className={`flex-1 rounded-lg border px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-sky-400 ${theme.input}`} />
          <button type="button" onClick={() => remove(i)} className="text-slate-400 hover:text-red-400 transition p-1" aria-label="Eliminar"><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" onClick={add} className="inline-flex items-center gap-1 text-xs font-medium text-sky-500 hover:text-sky-400 transition"><Plus size={13} /> Agregar</button>
    </div>
  );
}

export default function F57Wizard() {
  const [dark, setDark] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [profile, setProfile] = useState(emptyProfile());
  const [form, setForm] = useState(emptyForm(null));
  const [saveState, setSaveState] = useState("idle");
  const [aiBusyField, setAiBusyField] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const draftTimer = useRef(null);
  const profileTimer = useRef(null);
  const ready = useRef(false);

  const theme = dark
    ? { appBg: "bg-slate-950", card: "bg-slate-900 border-slate-800", text: "text-slate-50", muted: "text-slate-400",
        input: "bg-slate-950 border-slate-700 text-slate-50 placeholder:text-slate-600", headerBorder: "border-slate-800",
        dot: "bg-slate-600", tableHead: "bg-slate-900 text-slate-400", tableRowBorder: "border-slate-800" }
    : { appBg: "bg-slate-50", card: "bg-white border-slate-200", text: "text-slate-900", muted: "text-slate-500",
        input: "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400", headerBorder: "border-slate-200",
        dot: "bg-slate-300", tableHead: "bg-slate-50 text-slate-500", tableRowBorder: "border-slate-100" };

  useEffect(() => {
    const loadedProfile = { ...emptyProfile(), ...readLocal(PROFILE_KEY, {}) };
    setProfile(loadedProfile);
    const draft = readLocal(DRAFT_KEY, null);
    setForm(draft || emptyForm(loadedProfile));
    ready.current = true;
  }, []);

  useEffect(() => {
    if (!ready.current) return;
    setSaveState("saving");
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      const ok = writeLocal(DRAFT_KEY, form);
      setSaveState(ok ? "saved" : "error");
    }, 500);
    return () => clearTimeout(draftTimer.current);
  }, [form]);

  useEffect(() => {
    if (!ready.current) return;
    if (profileTimer.current) clearTimeout(profileTimer.current);
    profileTimer.current = setTimeout(() => {
      const historial = [...profile.participantesHistorial];
      form.participantes.forEach((p) => {
        if (p.nombre && !historial.some((h) => h.nombre === p.nombre)) historial.push({ nombre: p.nombre, cargo: p.cargo });
      });
      const nextProfile = { proyecto: form.proyecto, cliente: form.cliente, firmaNombre: form.firmaNombre, firmaCargo: form.firmaCargo, participantesHistorial: historial };
      setProfile(nextProfile);
      writeLocal(PROFILE_KEY, nextProfile);
    }, 700);
    return () => clearTimeout(profileTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.proyecto, form.cliente, form.firmaNombre, form.firmaCargo, form.participantes]);

  const patch = (fn) => setForm((f) => { const next = structuredClone(f); fn(next); return next; });

  const completeness = useCallback((id) => {
    switch (id) {
      case "general": return !!(form.proyecto && form.cliente && form.semanaInicio);
      case "estado": return Object.values(form.estado).some(Boolean);
      case "participantes": return form.participantes.some((p) => p.nombre);
      case "trabajo": return !!form.trabajoRealizado || form.avancePeriodo.some(Boolean);
      case "resumen": return form.resumenRows.some((r) => r.nivel || r.actividad);
      case "conclusiones": return Object.values(form.conclusiones).some((arr) => arr.some(Boolean));
      case "fotos": return form.fotos.length > 0;
      case "firmas": return !!(form.firmaNombre && form.firmaCargo);
      default: return false;
    }
  }, [form]);

  const step = STEPS[stepIdx];
  const progressPct = Math.round(((stepIdx + 1) / STEPS.length) * 100);

  const mockImprove = (text) => {
    if (!text.trim()) return text;
    const capped = text.trim().replace(/\s+/g, " ");
    const sentence = capped.charAt(0).toUpperCase() + capped.slice(1);
    const withPeriod = /[.!?]$/.test(sentence) ? sentence : sentence + ".";
    return withPeriod.replace(/\bse hizo\b/gi, "se ejecutó").replace(/\bpusimos\b/gi, "se instalaron").replace(/\barreglamos\b/gi, "se corrigió");
  };

  const runAi = (field, get, set) => {
    setAiBusyField(field);
    setTimeout(() => { set(mockImprove(get())); setAiBusyField(null); }, 650);
  };

  const handleFiles = (fileList) => {
    Array.from(fileList).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        patch((f) => { f.fotos.push({ id: uid(), name: file.name, categoria: FOTO_CATEGORIAS[0], comentario: "", dataUrl: reader.result }); });
      };
      reader.readAsDataURL(file);
    });
  };

  const resetDraft = () => {
    removeLocal(DRAFT_KEY);
    setForm(emptyForm(profile));
    setStepIdx(0);
  };

  const generarInforme = async () => {
    setGenerating(true);
    setGenerateError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error("La generación del documento falló");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `F57-${(form.proyecto || "informe").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setGenerateError("No se pudo generar el documento. Intenta de nuevo.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className={`min-h-screen w-full flex ${theme.appBg} transition-colors`}>
      <aside className="w-72 shrink-0 bg-slate-900 flex flex-col">
        <div className="px-6 py-6 flex items-center gap-2.5 border-b border-slate-800">
          <div className="h-8 w-8 rounded-lg bg-sky-500 flex items-center justify-center">
            <Flame size={17} className="text-slate-900" />
          </div>
          <div>
            <p className="text-slate-50 text-sm font-semibold leading-none">TELECOM</p>
            <p className="text-slate-500 text-[11px] mt-1">Informe F57 · Sistema de Rociadores</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-6 overflow-y-auto">
          <ol className="relative ml-3">
            {STEPS.map((s, i) => {
              const done = completeness(s.id);
              const active = i === stepIdx;
              const Icon = s.icon;
              return (
                <li key={s.id} className="relative pb-7 last:pb-0">
                  {i < STEPS.length - 1 && <span className={`absolute left-[9px] top-6 w-px h-full ${done ? "bg-sky-500" : "bg-slate-700"}`} />}
                  <button type="button" onClick={() => setStepIdx(i)} className="relative flex items-start gap-3 group text-left w-full">
                    <span className={`relative z-10 flex items-center justify-center h-[19px] w-[19px] rounded-full border-2 shrink-0 mt-0.5 transition ${
                      active ? "border-sky-400 bg-sky-500 ring-4 ring-sky-500/20" : done ? "border-sky-500 bg-sky-500" : "border-slate-600 bg-slate-900"
                    }`}>
                      {done && !active && <Check size={11} className="text-slate-900" />}
                    </span>
                    <span className="pt-0.5">
                      <span className={`flex items-center gap-1.5 text-sm font-medium transition ${active ? "text-slate-50" : done ? "text-slate-300" : "text-slate-500"} group-hover:text-slate-50`}>
                        <Icon size={13} className="opacity-70" />{s.label}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="px-6 py-4 border-t border-slate-800">
          <button onClick={resetDraft} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition">
            <RotateCcw size={12} /> Nuevo informe (mantiene datos guardados)
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className={`sticky top-0 z-10 border-b px-8 py-4 flex items-center justify-between backdrop-blur ${theme.headerBorder} ${dark ? "bg-slate-950/90" : "bg-slate-50/90"}`}>
          <div>
            <p className={`text-xs font-medium ${theme.muted}`}>Paso {stepIdx + 1} de {STEPS.length}</p>
            <h1 className={`text-lg font-semibold ${theme.text}`}>{step.label}</h1>
          </div>
          <div className="flex items-center gap-5">
            <div className="hidden sm:flex items-center gap-2 w-40">
              <div className={`h-1.5 flex-1 rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"} overflow-hidden`}>
                <div className="h-full bg-sky-500 transition-all duration-300" style={{ width: `${progressPct}%` }} />
              </div>
              <span className={`text-xs tabular-nums ${theme.muted}`}>{progressPct}%</span>
            </div>
            <div className={`flex items-center gap-1.5 text-xs ${theme.muted}`}>
              {saveState === "saving" && <><Loader2 size={12} className="animate-spin" /> Guardando…</>}
              {saveState === "saved" && <><Check size={12} className="text-emerald-500" /> Guardado</>}
              {saveState === "error" && <span className="text-amber-500">Sin guardar</span>}
            </div>
            <button onClick={() => setDark((d) => !d)} className={`h-8 w-8 rounded-lg flex items-center justify-center border transition ${theme.card} ${theme.text}`} aria-label="Cambiar tema">
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-8 py-8">
          <div className="max-w-3xl mx-auto space-y-8">

            {step.id === "general" && (
              <div className={`rounded-xl border p-6 space-y-5 ${theme.card}`}>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Nombre del proyecto" hint="Se recuerda para el próximo informe">
                    <TextInput theme={theme} value={form.proyecto} placeholder="Hospital del Niño (Sist. Rociadores)" onChange={(e) => patch((f) => (f.proyecto = e.target.value))} />
                  </Field>
                  <Field label="Cliente" hint="Se recuerda para el próximo informe">
                    <TextInput theme={theme} value={form.cliente} placeholder="ACCIONA" onChange={(e) => patch((f) => (f.cliente = e.target.value))} />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Semana del informe — desde">
                    <TextInput theme={theme} type="date" value={form.semanaInicio} onChange={(e) => patch((f) => (f.semanaInicio = e.target.value))} />
                  </Field>
                  <Field label="Semana del informe — hasta">
                    <TextInput theme={theme} type="date" value={form.semanaFin} onChange={(e) => patch((f) => (f.semanaFin = e.target.value))} />
                  </Field>
                </div>
              </div>
            )}

            {step.id === "estado" && (
              <div className="space-y-4">
                {[["presupuesto", "Presupuesto"], ["recursos", "Recursos"], ["cronograma", "Cronograma"], ["alcance", "Alcance"]].map(([key, label]) => (
                  <div key={key} className={`rounded-xl border p-5 space-y-2 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-sm font-medium ${theme.text}`}>{label}</span>
                      <AiButton busy={aiBusyField === key} onClick={() => runAi(key, () => form.estado[key], (v) => patch((f) => (f.estado[key] = v)))} />
                    </div>
                    <TextArea theme={theme} rows={3} value={form.estado[key]} placeholder={`Describa el estado de ${label.toLowerCase()}…`} onChange={(e) => patch((f) => (f.estado[key] = e.target.value))} />
                  </div>
                ))}
              </div>
            )}

            {step.id === "participantes" && (
              <div className={`rounded-xl border p-6 ${theme.card}`}>
                <datalist id="participantes-historial">
                  {profile.participantesHistorial.map((p) => <option key={p.nombre} value={p.nombre} />)}
                </datalist>
                <div className="space-y-3">
                  {form.participantes.map((p, i) => (
                    <div key={p.id} className="flex gap-3 items-center">
                      <input list="participantes-historial" value={p.nombre} placeholder="Nombre"
                        onChange={(e) => {
                          const nombre = e.target.value;
                          const known = profile.participantesHistorial.find((h) => h.nombre === nombre);
                          patch((f) => { f.participantes[i].nombre = nombre; if (known && !f.participantes[i].cargo) f.participantes[i].cargo = known.cargo; });
                        }}
                        className={`flex-1 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-400 ${theme.input}`} />
                      <Select theme={theme} value={p.cargo} onChange={(e) => patch((f) => (f.participantes[i].cargo = e.target.value))}>
                        <option value="">Cargo…</option>
                        {CARGOS_PARTICIPANTE.map((c) => <option key={c} value={c}>{c}</option>)}
                      </Select>
                      <button type="button" onClick={() => patch((f) => { f.participantes.splice(i, 1); })} className="text-slate-400 hover:text-red-400 p-2 shrink-0" aria-label="Eliminar participante"><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => patch((f) => f.participantes.push({ id: uid(), nombre: "", cargo: "" }))} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-sky-500 hover:text-sky-400 transition">
                  <Plus size={14} /> Agregar participante
                </button>
              </div>
            )}

            {step.id === "trabajo" && (
              <div className="space-y-4">
                <div className={`rounded-xl border p-5 space-y-2 ${theme.card}`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-sm font-medium ${theme.text}`}>Descripción general</span>
                    <AiButton busy={aiBusyField === "trabajo"} onClick={() => runAi("trabajo", () => form.trabajoRealizado, (v) => patch((f) => (f.trabajoRealizado = v)))} />
                  </div>
                  <TextArea theme={theme} rows={5} value={form.trabajoRealizado} placeholder="Ej: se instalaron 24 rociadores Quick Response en el nivel 1500…" onChange={(e) => patch((f) => (f.trabajoRealizado = e.target.value))} />
                  <p className={`text-xs ${theme.muted}`}>La IA estructura tus notas en redacción técnica, sin inventar información.</p>
                </div>
                <div className={`rounded-xl border p-5 ${theme.card}`}>
                  <span className={`text-sm font-medium ${theme.text} block mb-3`}>Avance del período</span>
                  <DynamicList theme={theme} items={form.avancePeriodo} placeholder="Se completó la instalación de rociadores en…" onChange={(items) => patch((f) => (f.avancePeriodo = items))} />
                </div>
              </div>
            )}

            {step.id === "resumen" && (
              <div className={`rounded-xl border p-6 ${theme.card}`}>
                <div className="overflow-x-auto -mx-2">
                  <table className="w-full text-sm min-w-[560px]">
                    <thead>
                      <tr className={theme.tableHead}>
                        {["Nivel", "Actividad", "Cantidad", "Observaciones", ""].map((h) => <th key={h} className="text-left font-medium px-2 py-2">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {form.resumenRows.map((r, i) => (
                        <tr key={r.id} className={`border-t ${theme.tableRowBorder}`}>
                          <td className="p-2 w-32">
                            <Select theme={theme} value={r.nivel} onChange={(e) => patch((f) => (f.resumenRows[i].nivel = e.target.value))}>
                              <option value="">Nivel…</option>
                              {NIVELES.map((n) => <option key={n} value={n}>{n}</option>)}
                            </Select>
                          </td>
                          <td className="p-2"><TextInput theme={theme} value={r.actividad} placeholder="Instalación de rociadores" onChange={(e) => patch((f) => (f.resumenRows[i].actividad = e.target.value))} /></td>
                          <td className="p-2 w-24"><TextInput theme={theme} type="number" value={r.cantidad} onChange={(e) => patch((f) => (f.resumenRows[i].cantidad = e.target.value))} /></td>
                          <td className="p-2 min-w-[180px]"><TextInput theme={theme} value={r.observaciones} placeholder="Observaciones…" onChange={(e) => patch((f) => (f.resumenRows[i].observaciones = e.target.value))} /></td>
                          <td className="p-2 w-8">
                            <button type="button" onClick={() => patch((f) => { f.resumenRows.splice(i, 1); })} className="text-slate-400 hover:text-red-400" aria-label="Eliminar fila"><Trash2 size={14} /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" onClick={() => patch((f) => f.resumenRows.push({ id: uid(), nivel: "", actividad: "", cantidad: "", observaciones: "" }))} className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-sky-500 hover:text-sky-400 transition">
                  <Plus size={14} /> Agregar fila
                </button>
              </div>
            )}

            {step.id === "conclusiones" && (
              <div className="grid grid-cols-2 gap-4">
                {[["logros", "Logros"], ["observaciones", "Observaciones"], ["pendientes", "Pendientes"], ["dificultades", "Dificultades y obstáculos"]].map(([key, label]) => (
                  <div key={key} className={`rounded-xl border p-5 ${theme.card}`}>
                    <span className={`text-sm font-medium ${theme.text} block mb-3`}>{label}</span>
                    <DynamicList theme={theme} items={form.conclusiones[key]} placeholder="Describir…" onChange={(items) => patch((f) => (f.conclusiones[key] = items))} />
                  </div>
                ))}
              </div>
            )}

            {step.id === "fotos" && (
              <div className="space-y-4">
                <label className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 cursor-pointer transition hover:border-sky-400 ${dark ? "border-slate-700" : "border-slate-300"}`}>
                  <Upload size={22} className="text-sky-500" />
                  <span className={`text-sm font-medium ${theme.text}`}>Arrastra fotografías aquí o haz clic para seleccionar</span>
                  <span className={`text-xs ${theme.muted}`}>Se numerarán automáticamente como Figura 1, Figura 2… y se insertan en el documento generado</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files && handleFiles(e.target.files)} />
                </label>

                {form.fotos.length > 0 && (
                  <div className="grid grid-cols-2 gap-4">
                    {form.fotos.map((foto, i) => (
                      <div key={foto.id} className={`rounded-xl border overflow-hidden ${theme.card}`}>
                        <div className="relative">
                          <img src={foto.dataUrl} alt={foto.name} className="w-full h-36 object-cover" />
                          <span className="absolute top-2 left-2 text-[11px] font-medium bg-slate-900/80 text-slate-50 px-2 py-0.5 rounded-full">Figura {i + 1}</span>
                          <button type="button" onClick={() => patch((f) => { f.fotos.splice(i, 1); })} className="absolute top-2 right-2 h-6 w-6 rounded-full bg-slate-900/80 text-slate-50 flex items-center justify-center hover:bg-red-500 transition" aria-label="Eliminar foto"><X size={13} /></button>
                        </div>
                        <div className="p-3 space-y-2">
                          <Select theme={theme} value={foto.categoria} onChange={(e) => patch((f) => (f.fotos[i].categoria = e.target.value))}>
                            {FOTO_CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                          </Select>
                          <input value={foto.comentario} onChange={(e) => patch((f) => (f.fotos[i].comentario = e.target.value))} placeholder="Comentario (ej: Rociadores Quick Response nivel 1500)" className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${theme.input}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step.id === "firmas" && (
              <div className={`rounded-xl border p-6 space-y-6 ${theme.card}`}>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Nombre de quién realiza el informe" hint="Se recuerda para el próximo informe">
                    <TextInput theme={theme} value={form.firmaNombre} placeholder="Marlon Corro" onChange={(e) => patch((f) => (f.firmaNombre = e.target.value))} />
                  </Field>
                  <Field label="Cargo" hint="Se recuerda para el próximo informe">
                    <TextInput theme={theme} value={form.firmaCargo} placeholder="Gerente de Proyectos" onChange={(e) => patch((f) => (f.firmaCargo = e.target.value))} />
                  </Field>
                </div>
                <div>
                  <span className={`text-sm font-medium ${theme.text} block mb-2`}>Firma</span>
                  <div className={`h-24 rounded-lg border-2 border-dashed flex items-center justify-center ${dark ? "border-slate-700" : "border-slate-300"}`}>
                    <span className={`text-xs ${theme.muted}`}>Espacio en blanco — se firma a mano sobre el documento generado</span>
                  </div>
                </div>
                {generateError && <p className="text-sm text-red-500">{generateError}</p>}
              </div>
            )}
          </div>
        </main>

        <footer className={`border-t px-8 py-4 flex items-center justify-between ${theme.headerBorder} ${theme.card}`}>
          <button type="button" disabled={stepIdx === 0} onClick={() => setStepIdx((i) => Math.max(0, i - 1))} className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg transition disabled:opacity-30 ${theme.text} hover:bg-slate-500/10`}>
            <ChevronLeft size={16} /> Anterior
          </button>
          {stepIdx === STEPS.length - 1 ? (
            <button type="button" onClick={generarInforme} disabled={generating} className="inline-flex items-center gap-1.5 text-sm font-medium px-4 py-2 rounded-lg bg-sky-500 text-slate-900 hover:bg-sky-400 disabled:opacity-60 transition">
              {generating ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
              {generating ? "Generando…" : "Generar informe (.docx)"}
            </button>
          ) : (
            <button type="button" onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))} className="inline-flex items-center gap-1.5 text-sm font-medium px-4 py-2 rounded-lg bg-sky-500 text-slate-900 hover:bg-sky-400 transition">
              Siguiente <ChevronRight size={16} />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
