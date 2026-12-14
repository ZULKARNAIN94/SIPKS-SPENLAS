"use client";

import { useState } from "react";
import { Plus, Power, Pencil, Check, X } from "lucide-react";
import type { ViolationCategory, ViolationType } from "@/types/database";

export function ViolationsSettingsClient({
  initialCategories,
  initialTypes,
}: {
  initialCategories: ViolationCategory[];
  initialTypes: ViolationType[];
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [types, setTypes] = useState(initialTypes);
  const [selectedCatId, setSelectedCatId] = useState<string>(
    initialCategories[0]?.id ?? ""
  );

  // Form Kategori baru
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catSaving, setCatSaving] = useState(false);

  // Form Jenis Pelanggaran baru
  const [typeCode, setTypeCode] = useState("");
  const [typeName, setTypeName] = useState("");
  const [typePoints, setTypePoints] = useState("5");
  const [typeDesc, setTypeDesc] = useState("");
  const [typeSaving, setTypeSaving] = useState(false);

  // Inline Edit Jenis Pelanggaran
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPoints, setEditPoints] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const activeCategory = categories.find((c) => c.id === selectedCatId);
  const filteredTypes = types.filter((t) => t.category_id === selectedCatId);

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim() || catSaving) return;
    setCatSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/settings/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          description: catDesc.trim() || null,
          sort_order: categories.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error ?? "Gagal menambah kategori" });
        return;
      }
      setCategories((prev) => [...prev, json.data]);
      setSelectedCatId(json.data.id);
      setCatName("");
      setCatDesc("");
      setFeedback({ type: "ok", text: `Kategori "${json.data.name}" ditambahkan.` });
    } finally {
      setCatSaving(false);
    }
  }

  async function toggleCategoryActive(cat: ViolationCategory) {
    const res = await fetch("/api/settings/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cat.id, is_active: !cat.is_active }),
    });
    const json = await res.json();
    if (res.ok) {
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? json.data : c))
      );
    }
  }

  async function handleCreateType(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCatId || typeSaving) return;
    setTypeSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/settings/violation-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: selectedCatId,
          code: typeCode.trim().toUpperCase(),
          name: typeName.trim(),
          points: Number(typePoints),
          description: typeDesc.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error ?? "Gagal menambah jenis" });
        return;
      }
      setTypes((prev) => [...prev, json.data]);
      setTypeCode("");
      setTypeName("");
      setTypePoints("5");
      setTypeDesc("");
      setFeedback({
        type: "ok",
        text: `Jenis "${json.data.code} - ${json.data.name}" (${json.data.points} poin) ditambahkan.`,
      });
    } finally {
      setTypeSaving(false);
    }
  }

  async function toggleTypeActive(item: ViolationType) {
    const res = await fetch("/api/settings/violation-types", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, is_active: !item.is_active }),
    });
    const json = await res.json();
    if (res.ok) {
      setTypes((prev) => prev.map((t) => (t.id === item.id ? json.data : t)));
    }
  }

  async function saveInlineEdit(id: string) {
    const res = await fetch("/api/settings/violation-types", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name: editName.trim(),
        points: Number(editPoints),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: json.error ?? "Gagal memperbarui" });
      return;
    }
    setTypes((prev) => prev.map((t) => (t.id === id ? json.data : t)));
    setEditingId(null);
    setFeedback({ type: "ok", text: "Jenis pelanggaran diperbarui." });
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Kolom Kiri: Kategori Pelanggaran */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-slate-900">
            1. Kategori Pelanggaran
          </h2>

          <div className="space-y-2">
            {categories.map((cat) => {
              const selected = cat.id === selectedCatId;
              const count = types.filter((t) => t.category_id === cat.id).length;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 transition ${
                    selected
                      ? "border-indigo-500 bg-indigo-50/70"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-bold text-slate-900">
                      {cat.name}{" "}
                      {!cat.is_active && (
                        <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Nonaktif
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {count} jenis pelanggaran
                      {cat.description ? ` • ${cat.description}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    title={cat.is_active ? "Nonaktifkan" : "Aktifkan"}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCategoryActive(cat);
                    }}
                    className={`rounded-lg p-1.5 text-xs ${
                      cat.is_active
                        ? "text-emerald-600 hover:bg-emerald-100"
                        : "text-slate-400 hover:bg-slate-200"
                    }`}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleCreateCategory}
            className="space-y-2.5 border-t border-slate-100 pt-4"
          >
            <p className="text-xs font-semibold text-slate-700">
              Tambah Kategori Baru
            </p>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Nama kategori (misal: Kedisiplinan Upacara)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Deskripsi singkat (opsional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={catSaving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {catSaving ? "Menyimpan..." : "Tambah Kategori"}
            </button>
          </form>
        </section>

        {/* Kolom Kanan: Jenis Pelanggaran & Poin dalam Kategori terpilih */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              2. Jenis Pelanggaran & Poin
              {activeCategory ? `: ${activeCategory.name}` : ""}
            </h2>
            <p className="text-[11px] text-slate-500">
              Pilih kategori di kiri untuk menambah atau mengubah poin pelanggaran.
            </p>
          </div>

          {!selectedCatId ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
              Buat atau pilih kategori terlebih dahulu.
            </p>
          ) : (
            <>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {filteredTypes.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">
                    Belum ada jenis pelanggaran di kategori ini.
                  </p>
                ) : (
                  filteredTypes.map((item) => {
                    const isEditing = editingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="min-w-48 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={editPoints}
                              onChange={(e) => setEditPoints(e.target.value)}
                              className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => saveInlineEdit(item.id)}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg bg-slate-200 p-1.5 text-slate-700 hover:bg-slate-300"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                  {item.code}
                                </span>
                                <p className="text-xs font-semibold text-slate-900">
                                  {item.name}
                                </p>
                                {!item.is_active && (
                                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                                    Nonaktif
                                  </span>
                                )}
                              </div>
                              {item.description && (
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                                +{item.points} poin
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(item.id);
                                  setEditName(item.name);
                                  setEditPoints(String(item.points));
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                                title="Edit nama/poin"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleTypeActive(item)}
                                className={`rounded-lg p-1.5 ${
                                  item.is_active
                                    ? "text-emerald-600 hover:bg-emerald-50"
                                    : "text-slate-400 hover:bg-slate-100"
                                }`}
                                title={item.is_active ? "Nonaktifkan" : "Aktifkan"}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleCreateType}
                className="grid gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-12"
              >
                <p className="text-xs font-semibold text-slate-700 sm:col-span-12">
                  Tambah Jenis Pelanggaran Baru ke &ldquo;{activeCategory?.name}&rdquo;
                </p>
                <input
                  type="text"
                  required
                  value={typeCode}
                  onChange={(e) => setTypeCode(e.target.value)}
                  placeholder="Kode (KDR-01)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase sm:col-span-3"
                />
                <input
                  type="text"
                  required
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                  placeholder="Nama jenis pelanggaran"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-6"
                />
                <input
                  type="number"
                  required
                  min={1}
                  max={500}
                  value={typePoints}
                  onChange={(e) => setTypePoints(e.target.value)}
                  placeholder="Poin"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-3"
                />
                <input
                  type="text"
                  value={typeDesc}
                  onChange={(e) => setTypeDesc(e.target.value)}
                  placeholder="Keterangan / sanksi pembinaan (opsional)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-9"
                />
                <button
                  type="submit"
                  disabled={typeSaving}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:col-span-3"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {typeSaving ? "Menyimpan..." : "Simpan"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
