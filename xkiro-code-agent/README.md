# xkode — Web Code Agent (opencode-style)

Clone `opencode` yang jalan **100% di browser**. Satu folder statis (HTML + CSS + JS,
tanpa build step, tanpa npm), dengan agent tool-calling, virtual workspace, live preview,
dan model search ke **xKiro** + **NVIDIA NIM**.

> Project ini berdiri sendiri di folder `xkiro-code-agent/` dan **tidak menyentuh** `index.html`
> milik repo eco-tracker.

---

## Jalanin

```bash
cd xkiro-code-agent
python3 -m http.server 8080
# buka http://localhost:8080
```

Atau tinggal `open index.html` (file:// juga jalan, cuma Worker sandbox untuk `run_javascript`
lebih stabil kalau di-serve lewat HTTP).

---

## Provider / endpoint template

| Provider | Base URL | Auth | Catatan |
|---|---|---|---|
| **xKiro** | `https://api.xkiro.com/v1` | `Authorization: Bearer <key>` (+ `x-api-key`) | OpenAI-compatible, `GET /v1/models` publik |
| **NVIDIA NIM** (hosted) | `https://integrate.api.nvidia.com/v1` | `Bearer nvapi-…` | CORS proxy **ON** by default |
| **NIM self-hosted** | `http://localhost:8000/v1` | opsional | container NIM lokal |
| **Custom** | apa aja | Bearer | endpoint OpenAI-compatible lain |

Base URL bisa di-edit langsung di sidebar (field *Endpoint template*).

## Model

Katalog **live** diambil dari `GET {baseUrl}/models` (tombol ⟳ di model search).
Kalau gagal / offline, dipakai katalog bundled (snapshot 2026-08-28) yang sudah berisi:

- `qwen/qwen3.8-max` (+ `:free`) — 1M ctx, vision, tools
- `deepseek/deepseek-v4-flash-0731` — 1.04M ctx
- `moonshotai/kimi-k3` — reasoning effort `low · high · max`, **default di app ini: `max`**
- keluarga lain: GPT-5.x, Claude Opus/Sonnet 5, GLM-5.x, Grok 4.x, Gemini 3.x, MiniMax, Mistral,
  Nemotron 3 (Ultra/Super/Nano), Kimi K2.x, Qwen3.x, MiMo, Hy3, dsb.
- NVIDIA NIM: Nemotron Super 49B v1.5, Nemotron Ultra 253B, Llama 3.3/4, DeepSeek R1/V3.1,
  Qwen3 Coder 480B, Kimi K2, GPT-OSS 120B/20B, Codestral, Gemma 3, Phi-4, GLM-4.5 Air.

**Model search**: klik nama model di toolbar atau `⌘K` / `Ctrl+K`.
Fuzzy match (ketik `k3` → `moonshotai/kimi-k3`), filter *Free / Tools / Reasoning / Vision*,
badge context length + tier + level effort per model.

### Reasoning effort

Combobox `effort` di toolbar mengirim `reasoning_effort` di body. Levelnya diambil dari
metadata model (`reasoning_efforts.levels` dari katalog live). Pilih `auto` = field tidak dikirim
sama sekali (bukan `none` — dua hal berbeda menurut docs xKiro).

Kimi K3 → `low · high · max`, di sini default-nya **`max`**.

---

## CORS

Toggle **Route via CORS proxy** di sidebar. Kalau ON, semua request dibungkus:

```
https://xyzcorsproxy.blomsakalaka.workers.dev/?url=<encoded target>
```

Source worker-nya ada di [`worker/cors-proxy.js`](worker/cors-proxy.js) — forward body penuh
(termasuk stream SSE), teruskan header auth, strip `x-frame-options`/CSP, dan inject
COEP/COOP/CORP untuk WebContainers/SharedArrayBuffer.

Deploy sendiri:

```bash
cd worker && npx wrangler deploy
```
lalu ganti URL proxy di field sidebar.

---

## Agent tools

Agent punya virtual file system di browser (persist ke `localStorage`):

| Tool | Fungsi |
|---|---|
| `list_files` | daftar file + ukuran |
| `read_file` | baca isi file |
| `write_file` | tulis/overwrite file |
| `edit_file` | replace `old_str` → `new_str` |
| `delete_file` | hapus file |
| `search_files` | grep substring / regex |
| `run_javascript` | eksekusi JS di Web Worker sandbox (timeout 5s) |
| `preview_html` | render file HTML di tab Preview |

Loop agent jalan otomatis (`Auto-run tool loop`), maksimum step diatur di slider
(default 12). Streaming SSE menampilkan reasoning, teks, dan tool call secara real-time.
Tombol **Stop** meng-abort request yang sedang jalan.

Workspace bisa di-download jadi `.zip` (tombol ⤓ zip — implementasi ZIP store murni JS,
tanpa dependency).

---

## Shortcut

| Key | Aksi |
|---|---|
| `Enter` | kirim |
| `Shift+Enter` | baris baru |
| `⌘/Ctrl + K` | model search |
| `⌘/Ctrl + B` | toggle sidebar |

---

## Struktur

```
xkiro-code-agent/
├─ index.html          markup + layout
├─ styles.css          tema hitam, sidebar, toolbar, combobox
├─ app.js              provider, katalog model, streaming, agent loop, tools, zip
└─ worker/
   ├─ cors-proxy.js    Cloudflare Worker (XYZ CORS Proxy v2.0.0)
   └─ wrangler.toml
```

API key disimpan **hanya di `localStorage` browser** kamu — tidak pernah dikirim ke mana pun
selain endpoint provider (atau proxy kalau toggle-nya ON).
