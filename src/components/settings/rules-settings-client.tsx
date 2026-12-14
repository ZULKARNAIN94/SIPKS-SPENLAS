"use client";

import { useState } from "react";
import { CheckCircle2, Plus, Save, Wifi } from "lucide-react";
import type { AcademicPeriod, SpRule } from "@/types/database";

export function RulesSettingsClient({
  initialRules,
  initialPeriods,
}: {
  initialRules: SpRule[];
  initialPeriods: AcademicPeriod[];
}) {
  const [rules, setRules] = useState(initialRules);
  const [periods, setPeriods] = useState(initialPeriods);
  const [savingRuleId, setSavingRuleId] = useState<string | null>(null);

  const [periodName, setPeriodName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [activateOnCreate, setActivateOnCreate] = useState(true);
  const [savingPeriod, setSavingPeriod] = useState(false);

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [testingGas, setTestingGas] = useState(false);

  async function testGasConnection() {
    if (testingGas) return;
    setTestingGas(true);
    setMsg(null);
    try {
      const res = await fetch("/api/integrations/google/health", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({
          type: "err",
          text: json.error ?? "Koneksi GAS gagal",
        });
        return;
      }
      setMsg({
        type: "ok",
        text: `Koneksi & HMAC Google Apps Script terverifikasi (${json.data?.service ?? "ok"}).`,
      });
    } finally {
      setTestingGas(false);
    }
  }

  async function saveRule(rule: SpRule) {
    setSavingRuleId(rule.id);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/sp-rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rule),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal menyimpan aturan SP" });
        return;
      }
      setRules((prev) => prev.map((r) => (r.id === rule.id ? json.data : r)));
      setMsg({ type: "ok", text: `Aturan SP${rule.level} disimpan.` });
    } finally {
      setSavingRuleId(null);
    }
  }

  async function handleCreatePeriod(e: React.FormEvent) {
    e.preventDefault();
    if (savingPeriod) return;
    setSavingPeriod(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: periodName.trim(),
          start_date: startDate,
          end_date: endDate,
          is_active: activateOnCreate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal membuat periode" });
        return;
      }
      setPeriods((prev) => {
        const mapped = activateOnCreate
          ? prev.map((p) => ({ ...p, is_active: false }))
          : prev;
        return [json.data, ...mapped];
      });
      setPeriodName("");
      setStartDate("");
      setEndDate("");
      setMsg({ type: "ok", text: `Periode "${json.data.name}" ditambahkan.` });
    } finally {
      setSavingPeriod(false);
    }
  }

  async function activatePeriod(id: string) {
    setMsg(null);
    const res = await fetch("/api/settings/periods", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error ?? "Gagal mengaktifkan periode" });
      return;
    }
    setPeriods((prev) =>
      prev.map((p) => ({ ...p, is_active: p.id === json.data.id }))
    );
    setMsg({ type: "ok", text: `Periode aktif diubah ke "${json.data.name}".` });
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">
            Ambang Batas Poin Surat Peringatan (SP1–SP3)
          </h2>
          <button
            type="button"
            disabled={testingGas}
            onClick={testGasConnection}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Wifi className="h-3.5 w-3.5 text-indigo-600" />
            {testingGas ? "Menguji GAS..." : "Uji Koneksi GAS (Ping HMAC)"}
          </button>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
                  SP {rule.level}
                </span>
                <label className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={rule.is_active}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r) =>
                          r.id === rule.id
                            ? { ...r, is_active: e.target.checked }
                            : r
                        )
                      )
                    }
                  />
                  Aktif
                </label>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Judul Surat
                </label>
                <input
                  type="text"
                  value={rule.title}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((r) =>
                        r.id === rule.id ? { ...r, title: e.target.value } : r
                      )
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Minimal Akumulasi Poin
                </label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={rule.min_points}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((r) =>
                        r.id === rule.id
                          ? { ...r, min_points: Number(e.target.value) }
                          : r
                      )
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  ID Template Google Docs (Opsional s/d Milestone 4)
                </label>
                <input
                  type="text"
                  value={rule.gdocs_template_id ?? ""}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((r) =>
                        r.id === rule.id
                          ? { ...r, gdocs_template_id: e.target.value }
                          : r
                      )
                    )
                  }
                  placeholder="1AbCdEfG..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px]"
                />
              </div>

              <button
                type="button"
                disabled={savingRuleId === rule.id}
                onClick={() => saveRule(rule)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingRuleId === rule.id ? "Menyimpan..." : "Simpan Aturan"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">
            Daftar Periode Akademik / Semester
          </h2>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {periods.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {p.start_date} s/d {p.end_date}
                  </p>
                </div>
                {p.is_active ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Periode Aktif
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => activatePeriod(p.id)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Aktifkan
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleCreatePeriod}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5"
        >
          <h3 className="text-xs font-bold text-slate-900">
            Tambah Periode Baru
          </h3>
          <input
            type="text"
            required
            value={periodName}
            onChange={(e) => setPeriodName(e.target.value)}
            placeholder="Misal: 2026/2027 - Genap"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-600">
                Mulai
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-600">
                Selesai
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={activateOnCreate}
              onChange={(e) => setActivateOnCreate(e.target.checked)}
            />
            Langsung jadikan periode aktif
          </label>
          <button
            type="submit"
            disabled={savingPeriod}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {savingPeriod ? "Menyimpan..." : "Tambah Periode"}
          </button>
        </form>
      </section>
    </div>
  );
}
