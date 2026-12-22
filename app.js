const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbxdtfjF0sWvBylmTkOj6K7Wig2L__2I0NmxV-h0rJv8-OUP4ab-d1sLR7SlXXDJ8fn2/exec";
const STATUS_ORDER = ["대기 중", "작업 중", "검토 중", "완료"];

let state = {
  apiUrl: localStorage.getItem("ai_room_api_url") || DEFAULT_API_URL,
  key: sessionStorage.getItem("ai_room_key") || "",
  members: [],
  messages: [],
  tasks: []
};

let refreshTimer = null;

// DOM 요소
const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const authForm = document.getElementById("auth-form");
const apiUrlInput = document.getElementById("api-url-input");
const passwordInput = document.getElementById("password-input");
const authError = document.getElementById("auth-error");

const membersGrid = document.getElementById("members-grid");
const isometricRoom = document.getElementById("isometric-room");
const tasksList = document.getElementById("tasks-list");
const memberTaskCounts = document.getElementById("member-task-counts");
const overallProgressLabel = document.getElementById("overall-progress-label");
const overallProgressBar = document.getElementById("overall-progress-bar");
const chatMessages = document.getElementById("chat-messages");
const msgCountLabel = document.getElementById("msg-count-label");
const chatInput = document.getElementById("chat-input");
const senderSelect = document.getElementById("sender-select");
const autoRefreshChk = document.getElementById("auto-refresh-chk");

if (state.apiUrl) {
  apiUrlInput.value = state.apiUrl;
}

// 초기 자동 로그인(세션 키가 남아 있을 때)
if (state.apiUrl && state.key) {
  enterRoom();
}

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  state.apiUrl = apiUrlInput.value.trim();
  state.key = passwordInput.value.trim();
  localStorage.setItem("ai_room_api_url", state.apiUrl);
  await enterRoom();
});

async function enterRoom() {
  try {
    const data = await fetchState();
    if (!data.ok) {
      throw new Error(data.error || "비밀키가 올바르지 않습니다.");
    }
    sessionStorage.setItem("ai_room_key", state.key);
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    renderAll(data);
    startAutoRefresh();
  } catch (err) {
    authError.textContent = err.message || "연결에 실패했습니다. 주소와 비밀키를 확인해 주세요.";
    authError.classList.remove("hidden");
    sessionStorage.removeItem("ai_room_key");
  }
}

async function fetchState() {
  const url = `${state.apiUrl}?action=state&key=${encodeURIComponent(state.key)}`;
  const res = await fetch(url);
  return await res.json();
}

async function postApi(payload) {
  const res = await fetch(state.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, key: state.key })
  });
  return await res.json();
}

async function refreshRoom() {
  try {
    const data = await fetchState();
    if (data.ok) renderAll(data);
  } catch (e) {
    console.warn("새로고침 실패:", e);
  }
}

function startAutoRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (autoRefreshChk.checked) refreshRoom();
  }, 10000);
}

autoRefreshChk.addEventListener("change", startAutoRefresh);
document.getElementById("refresh-btn").addEventListener("click", refreshRoom);

document.getElementById("logout-btn").addEventListener("click", () => {
  sessionStorage.removeItem("ai_room_key");
  state.key = "";
  if (refreshTimer) clearInterval(refreshTimer);
  appScreen.classList.add("hidden");
  authScreen.classList.remove("hidden");
  passwordInput.value = "";
});

document.getElementById("copy-nudge-btn").addEventListener("click", async () => {
  const base = state.apiUrl;
  const k = state.key;
  const lastMsg = state.messages.length ? state.messages[state.messages.length - 1] : null;
  const lastPreview = lastMsg
    ? `방금 올라온 글(${lastMsg.sender}): "${String(lastMsg.content || "").replace(/\[img:[^\]]+\]/g, "[사진]").slice(0, 80)}"`
    : "회의방에 새 글이 올라왔어요.";
  const text = [
    `📢 AI 팀 회의방에 새 글이 올라왔어요! 아래 읽기 주소로 최근 대화를 확인하고, 본인(@이름)에게 온 요청을 진행해 주세요.`,
    lastPreview,
    `- 읽기 주소: ${base}?action=read&key=${k}`,
    `- 쓰기 주소(GET): ${base}?action=write&key=${k}&name=본인이름&msg=메시지내용`,
    `- 쓰기 주소(POST JSON): ${base} 에 {"action":"write","key":"${k}","name":"본인이름","msg":"내용"}`
  ].join("\n");
  const btn = document.getElementById("copy-nudge-btn");
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  btn.textContent = "✅ 복사됨! AI 창에 붙여넣으세요";
  setTimeout(() => {
    btn.textContent = "📢 새 글 확인해 복사";
  }, 2200);
});

// 규칙 접기/펼치기
document.getElementById("toggle-rules-btn").addEventListener("click", (e) => {
  const list = document.getElementById("rules-list");
  const hidden = list.classList.toggle("hidden");
  e.target.textContent = hidden ? "펼치기" : "접기";
});

// AI 주소 모달
const apiModal = document.getElementById("api-modal");
document.getElementById("api-info-btn").addEventListener("click", () => {
  const base = state.apiUrl;
  document.getElementById("read-url-preview").textContent = `${base}?action=read&key=${state.key}`;
  document.getElementById("write-url-preview").textContent = `${base}?action=write&key=${state.key}&name=클로드&msg=여기에_메시지_입력`;
  document.getElementById("post-example-preview").textContent = JSON.stringify(
    { action: "write", key: state.key, name: "클로드", msg: "@피클 사실 확인 부탁해요!" },
    null,
    2
  );
  apiModal.classList.remove("hidden");
});
document.getElementById("close-modal-btn").addEventListener("click", () => apiModal.classList.add("hidden"));
document.getElementById("copy-all-api-btn").addEventListener("click", async () => {
  const base = state.apiUrl;
  const k = state.key;
  const bundle = [
    "[AI 팀 회의방 접속 및 사용법]",
    "- 입장 규칙: 방 상단 규칙(질문→답→조사→비교→정리→최종)대로 일하고, 완료 시 메시지에 [최종]을 붙이세요.",
    `- 1. 읽기 주소 (최근 대화 50개 텍스트): ${base}?action=read&key=${k}`,
    `- 2. 쓰기 주소 (URL 호출로 글 등록, name에 본인 이름 입력): ${base}?action=write&key=${k}&name=클로드&msg=메시지내용`,
    `- 3. POST JSON 쓰기: ${base} 에 {"action":"write","key":"${k}","name":"클로드","msg":"내용"} 전송`
  ].join("\n");
  const btn = document.getElementById("copy-all-api-btn");
  try {
    await navigator.clipboard.writeText(bundle);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = bundle;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  btn.textContent = "✅ 복사됐어요! AI 창에 그대로 붙여넣으세요";
  setTimeout(() => {
    btn.textContent = "📋 읽기 · 쓰기 · 사용법 한 번에 복사";
  }, 2200);
});
apiModal.addEventListener("click", (e) => {
  if (e.target === apiModal) apiModal.classList.add("hidden");
});

// 빠른 호출 & [최종] 버튼
document.querySelectorAll(".mention-btn[data-mention]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const token = btn.dataset.mention;
    const prefix = chatInput.value && !chatInput.value.endsWith(" ") ? " " : "";
    chatInput.value += prefix + token + " ";
    chatInput.focus();
  });
});

// 사진 첨부 상태 및 압축
let pendingImages = [];
const attachImgBtn = document.getElementById("attach-img-btn");
const chatImgInput = document.getElementById("chat-img-input");
const pendingImagesBar = document.getElementById("pending-images-bar");
const sendBtn = document.getElementById("send-btn");
const imgLightbox = document.getElementById("img-lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxDownload = document.getElementById("lightbox-download");

document.getElementById("close-lightbox-btn").addEventListener("click", () => {
  imgLightbox.classList.add("hidden");
  lightboxImg.src = "";
});
imgLightbox.addEventListener("click", (e) => {
  if (e.target === imgLightbox) {
    imgLightbox.classList.add("hidden");
    lightboxImg.src = "";
  }
});

function openLightbox(src) {
  lightboxImg.src = src;
  lightboxDownload.href = src;
  imgLightbox.classList.remove("hidden");
}

function renderPendingImages() {
  if (!pendingImages.length) {
    pendingImagesBar.classList.add("hidden");
    pendingImagesBar.innerHTML = "";
    return;
  }
  pendingImagesBar.classList.remove("hidden");
  pendingImagesBar.innerHTML = "";
  pendingImages.forEach((item, idx) => {
    const wrap = document.createElement("div");
    wrap.className = "pending-img-item";
    wrap.innerHTML = `
      <img src="${item.dataUrl}" alt="${escapeHtml(item.name)}" />
      <button type="button" class="pending-img-remove" title="삭제">✕</button>
    `;
    wrap.querySelector("button").addEventListener("click", () => {
      pendingImages.splice(idx, 1);
      renderPendingImages();
    });
    pendingImagesBar.appendChild(wrap);
  });
}

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("이미지를 읽을 수 없습니다."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("이미지 형식을 인식할 수 없습니다."));
      img.onload = () => {
        const attempts = [
          { maxSide: 780, quality: 0.76 },
          { maxSide: 680, quality: 0.66 },
          { maxSide: 560, quality: 0.56 },
          { maxSide: 440, quality: 0.45 }
        ];
        for (const step of attempts) {
          let w = img.width;
          let h = img.height;
          if (w > step.maxSide || h > step.maxSide) {
            if (w >= h) {
              h = Math.round((h * step.maxSide) / w);
              w = step.maxSide;
            } else {
              w = Math.round((w * step.maxSide) / h);
              h = step.maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", step.quality);
          if (dataUrl.length <= 42000 || step === attempts[attempts.length - 1]) {
            resolve(dataUrl);
            return;
          }
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleImageFiles(files) {
  const imgFiles = Array.from(files || []).filter((f) => f.type && f.type.startsWith("image/"));
  if (!imgFiles.length) return;
  for (const file of imgFiles) {
    try {
      const dataUrl = await compressImageToDataUrl(file);
      pendingImages.push({ dataUrl, name: file.name || "image.jpg" });
    } catch (err) {
      alert(err.message || "이미지 첨부에 실패했습니다.");
    }
  }
  renderPendingImages();
}

attachImgBtn.addEventListener("click", () => chatImgInput.click());
chatImgInput.addEventListener("change", async (e) => {
  await handleImageFiles(e.target.files);
  chatImgInput.value = "";
});

chatInput.addEventListener("paste", async (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  const files = [];
  for (const item of items) {
    if (item.type && item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  if (files.length) {
    e.preventDefault();
    await handleImageFiles(files);
  }
});

// 채팅 전송
document.getElementById("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = chatInput.value.trim();
  const name = senderSelect.value;
  if (!msg && !pendingImages.length) return;

  const imagesToSend = pendingImages.slice();
  chatInput.value = "";
  pendingImages = [];
  renderPendingImages();
  sendBtn.disabled = true;
  sendBtn.textContent = "전송 중";

  try {
    if (!imagesToSend.length) {
      const res = await postApi({ action: "write", name, msg });
      if (res.ok) await refreshRoom();
    } else {
      for (let i = 0; i < imagesToSend.length; i++) {
        const imgTag = `[img:${imagesToSend[i].dataUrl}]`;
        const payloadMsg = i === 0 && msg ? `${msg}\n${imgTag}` : imgTag;
        await postApi({ action: "write", name, msg: payloadMsg });
      }
      await refreshRoom();
    }
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "전송";
  }
});

chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    document.getElementById("chat-form").requestSubmit();
  }
});

// 과제 추가
document.getElementById("add-task-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const project = document.getElementById("task-project-input").value.trim();
  const assignee = document.getElementById("task-assignee-select").value;
  const title = document.getElementById("task-title-input").value.trim();
  if (!project || !title) return;
  const res = await postApi({ action: "add_task", project, assignee, title });
  if (res.ok) {
    document.getElementById("task-title-input").value = "";
    await refreshRoom();
  }
});

function renderAll(data) {
  state.members = data.members || [];
  state.messages = data.messages || [];
  state.tasks = data.tasks || [];

  renderMembers();
  renderIsometricOffice();
  renderTasks();
  renderChat();
}

function renderMembers() {
  membersGrid.innerHTML = "";
  state.members.forEach((m) => {
    const card = document.createElement("div");
    card.className = "member-card";
    const statusClass = "status-" + (m.status || "대기 중").replace(/\s+/g, "");
    const badge = m.is_ai ? '<span class="ai-badge">AI</span>' : '<span class="boss-badge">방장</span>';
    card.innerHTML = `
      <div class="member-info">
        <div class="member-name-row">
          <span>${escapeHtml(m.name)}</span>
          ${badge}
        </div>
        <div class="member-role">${escapeHtml(m.role)}</div>
      </div>
      <button type="button" class="status-btn ${statusClass}" title="클릭해서 상태 변경">${escapeHtml(m.status)}</button>
    `;
    card.querySelector(".status-btn").addEventListener("click", async () => {
      const idx = STATUS_ORDER.indexOf(m.status);
      const next = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
      await postApi({ action: "update_member", id: m.id, status: next });
      await refreshRoom();
    });
    membersGrid.appendChild(card);
  });
}

/* ------------------------------------------------------------------
 * 무한상사 × 영포티 K-오피스 아이소메트릭 사무실
 *  - 왼쪽: 열정 파티션 책상 존 (칸막이·모니터·서류·화이트보드·포스트잇)
 *  - 오른쪽: 탕비실 & 아아 충전 존 (정수기·믹스커피·전자레인지·회의 테이블·창밖 빌딩)
 * ------------------------------------------------------------------ */

const DESK_STYLES = [
  { part: "#5FC2B2", trim: "#2E9284", note: true, monitors: 2, papers: true, cup: true },
  { part: "#8FA9B8", trim: "#6A8798", laptop: true, pillow: true, bottle: true },
  { part: "#72CDBE", trim: "#3E9E90", monitors: 1, papers: true, cup: true },
  { part: "#8FA9B8", trim: "#6A8798", note: true, monitors: 2, pillow: true, bottle: true },
  { part: "#5FC2B2", trim: "#2E9284", laptop: true, cup: true },
  { part: "#72CDBE", trim: "#3E9E90", note: true, monitors: 1, bottle: true }
];

function officeBuildingSvg(x, base, w, h, color, seed) {
  let s = `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" fill="${color}"/>`;
  const cols = Math.max(1, Math.floor((w - 4) / 7));
  const rows = Math.max(1, Math.floor((h - 6) / 8));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r * 7 + c * 3 + seed) % 5 === 0) continue;
      const wx = x + 3 + c * 7;
      const wy = base - h + 4 + r * 8;
      const wc = (r + c + seed) % 3 === 0 ? "#FFE066" : "#FFF3C4";
      s += `<rect x="${wx}" y="${wy}" width="3.2" height="4" fill="${wc}" opacity="0.95"/>`;
    }
  }
  return s;
}

function monitorSvg(cx, cy, s) {
  const w = 13 * s, dy = 10.4 * s, h = 17 * s;
  let out = "";
  out += `<rect x="${cx - 1.5 * s}" y="${cy}" width="${3 * s}" height="${4.5 * s}" fill="#475569"/>`;
  out += `<ellipse cx="${cx}" cy="${cy + 4.5 * s}" rx="${6.5 * s}" ry="${2 * s}" fill="#475569"/>`;
  out += `<polygon points="${cx - w},${cy - dy / 2} ${cx + w},${cy + dy / 2} ${cx + w},${cy + dy / 2 - h} ${cx - w},${cy - dy / 2 - h}" fill="#223044" stroke="#0F172A" stroke-width="${1.2 * s + 0.3}"/>`;
  const lines = [
    { k: 0.26, f: 0.82, color: "#7DE2D1" },
    { k: 0.48, f: 0.56, color: "#FFD84D" },
    { k: 0.70, f: 0.72, color: "#93C5FD" }
  ];
  lines.forEach((ln) => {
    const sx = cx - w + 3 * s;
    const sy = cy - dy / 2 - h + ln.k * h;
    out += `<line x1="${sx}" y1="${sy}" x2="${sx + 2 * w * ln.f}" y2="${sy + 2 * w * ln.f * 0.4}" stroke="${ln.color}" stroke-width="${1.3 * s}" stroke-linecap="round"/>`;
  });
  return out;
}

function laptopSvg(cx, cy) {
  return `
    <rect x="${cx - 10}" y="${cy - 15}" width="19" height="12" rx="1.4" fill="#2D3A4E" stroke="#0F172A" stroke-width="1"/>
    <line x1="${cx - 7}" y1="${cy - 11.5}" x2="${cx + 3}" y2="${cy - 11.5}" stroke="#7DE2D1" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="${cx - 7}" y1="${cy - 8.5}" x2="${cx + 6}" y2="${cy - 8.5}" stroke="#93C5FD" stroke-width="1.2" stroke-linecap="round"/>
    <polygon points="${cx - 12},${cy - 3} ${cx + 8},${cy - 3} ${cx + 13},${cy + 2.5} ${cx - 17},${cy + 2.5}" fill="#CBD5E1" stroke="#64748B" stroke-width="1"/>
  `;
}

function paperStackSvg(px, py, n, w) {
  const hh = 0.8 * w, tw = 2 * w;
  let out = "";
  for (let i = 0; i < n; i++) {
    const yy = py - i * 3.2;
    out += `<polygon points="${px},${yy + hh} ${px + tw},${yy} ${px + tw},${yy + 3} ${px},${yy + hh + 3}" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.7"/>`;
    out += `<polygon points="${px},${yy + hh} ${px - tw},${yy} ${px - tw},${yy + 3} ${px},${yy + hh + 3}" fill="#E2E8F0" stroke="#94A3B8" stroke-width="0.7"/>`;
    out += `<polygon points="${px},${yy - hh} ${px + tw},${yy} ${px},${yy + hh} ${px - tw},${yy}" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.9"/>`;
  }
  out += `<line x1="${px - tw * 0.45}" y1="${py - (n - 1) * 3.2 + hh * 0.3}" x2="${px + tw * 0.25}" y2="${py - (n - 1) * 3.2 - hh * 0.3}" stroke="#2BA396" stroke-width="1" stroke-linecap="round"/>`;
  return out;
}

function iceCupSvg(cx, by, s) {
  const w = 4.4 * s, h = 12 * s;
  return `
    <line x1="${cx + 1.2}" y1="${by - h - 0.5}" x2="${cx + 4.4}" y2="${by - h - 6 * s}" stroke="#EF5B5B" stroke-width="${1.4 * s + 0.2}" stroke-linecap="round"/>
    <polygon points="${cx - w},${by - h} ${cx + w},${by - h} ${cx + w - 1.2},${by} ${cx - w + 1.2},${by}" fill="#F8FAFC" stroke="#A67C52" stroke-width="0.9"/>
    <path d="M ${cx - w + 0.9} ${by - h + 3.4} L ${cx + w - 0.9} ${by - h + 3.4} L ${cx + w - 1.6} ${by - 0.4} L ${cx - w + 1.6} ${by - 0.4} Z" fill="#9A6338"/>
    <rect x="${cx - 2.4 * s}" y="${by - h + 1.2}" width="${2.1 * s}" height="${2.1 * s}" fill="#FFFFFF" opacity="0.75" transform="rotate(14 ${cx - 1.5 * s} ${by - h + 2.2})"/>
    <rect x="${cx + 0.5 * s}" y="${by - h + 2.6}" width="${2 * s}" height="${2 * s}" fill="#FFFFFF" opacity="0.65" transform="rotate(-12 ${cx + 1.5 * s} ${by - h + 3.6})"/>
    <rect x="${cx - w - 0.7}" y="${by - h - 1.4}" width="${2 * w + 1.4}" height="2.2" rx="1" fill="#E5E7EB" stroke="#94A3B8" stroke-width="0.6"/>
  `;
}

function paperCupSvg(cx, by, s) {
  const w = 4.6 * s, h = 11 * s;
  return `
    <path d="M ${cx - 1.4 * s} ${by - h - 2} q ${1.4 * s} ${-1.8} 0 ${-3.6}" fill="none" stroke="#94A3B8" stroke-width="0.8" stroke-linecap="round"/>
    <path d="M ${cx + 1.4 * s} ${by - h - 2} q ${1.4 * s} ${-1.8} 0 ${-3.6}" fill="none" stroke="#94A3B8" stroke-width="0.8" stroke-linecap="round"/>
    <polygon points="${cx - w},${by - h} ${cx + w},${by - h} ${cx + w - 1.2},${by} ${cx - w + 1.2},${by}" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.9"/>
    <polygon points="${cx - w + 0.6},${by - h + 3.2} ${cx + w - 0.6},${by - h + 3.2} ${cx + w - 1},${by - h + 6.6} ${cx - w + 1},${by - h + 6.6}" fill="#C98A5B"/>
    <rect x="${cx - w - 0.6}" y="${by - h - 1.2}" width="${2 * w + 1.2}" height="2" rx="0.8" fill="#E5E7EB" stroke="#94A3B8" stroke-width="0.6"/>
  `;
}

function vitaminBottleSvg(cx, by) {
  return `
    <rect x="${cx - 3.3}" y="${by - 9}" width="6.6" height="9" rx="1.6" fill="#FB923C" stroke="#C2410C" stroke-width="0.8"/>
    <rect x="${cx - 3.3}" y="${by - 12}" width="6.6" height="3.4" rx="1" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.7"/>
    <rect x="${cx - 2.6}" y="${by - 6.6}" width="5.2" height="4" fill="#FFF7ED"/>
  `;
}

function neckPillowSvg(cx, cy) {
  return `
    <g transform="rotate(-14 ${cx} ${cy})">
      <ellipse cx="${cx}" cy="${cy}" rx="8.4" ry="4.8" fill="#BFE3FF" stroke="#5FA8E8" stroke-width="1.1"/>
      <ellipse cx="${cx}" cy="${cy}" rx="3.4" ry="1.7" fill="#F8FAFC" stroke="#5FA8E8" stroke-width="0.8"/>
    </g>
  `;
}

function deskPodSvg(x, y, v) {
  const t = 6;
  let s = "";
  // 파티션 칸막이 (책상 뒤)
  s += `<polygon points="${x - 34},${y - 6} ${x + 34},${y + 21.2} ${x + 34},${y - 8.8} ${x - 34},${y - 36}" fill="${v.part}" stroke="${v.trim}" stroke-width="1.2"/>`;
  s += `<polygon points="${x - 34},${y - 36} ${x + 34},${y - 8.8} ${x + 34},${y - 14} ${x - 34},${y - 41.2}" fill="${v.trim}"/>`;
  s += `<line x1="${x - 34}" y1="${y - 30}" x2="${x + 34}" y2="${y - 2.8}" stroke="#FFFFFF" stroke-width="0.8" opacity="0.22"/>`;
  if (v.note) {
    s += `<rect x="${x - 28}" y="${y - 31}" width="11" height="11" rx="1" fill="#FFE066" stroke="#E5B93A" stroke-width="0.6" transform="rotate(-6 ${x - 22} ${y - 25})"/>`;
    s += `<line x1="${x - 25}" y1="${y - 27}" x2="${x - 20}" y2="${y - 28}" stroke="#A68B2E" stroke-width="0.8"/>`;
    s += `<line x1="${x - 24.5}" y1="${y - 24}" x2="${x - 19.5}" y2="${y - 25}" stroke="#A68B2E" stroke-width="0.8"/>`;
  }
  // 책상 앞면 + 다리 + 상판
  s += `<polygon points="${x - 39},${y + 8.8} ${x + 13},${y + 29.6} ${x + 13},${y + 29.6 + t} ${x - 39},${y + 8.8 + t}" fill="#C3D0DA"/>`;
  s += `<polygon points="${x + 13},${y + 29.6} ${x + 39},${y + 19.2} ${x + 39},${y + 19.2 + t} ${x + 13},${y + 29.6 + t}" fill="#A9BAC7"/>`;
  s += `<rect x="${x + 11.2}" y="${y + 29.6 + t}" width="3.4" height="9" fill="#64748B"/>`;
  s += `<rect x="${x + 36}" y="${y + 19.2 + t}" width="3.4" height="7" fill="#64748B"/>`;
  s += `<rect x="${x - 35.6}" y="${y + 8.8 + t}" width="3.4" height="10" fill="#64748B"/>`;
  s += `<polygon points="${x - 13},${y - 1.6} ${x + 39},${y + 19.2} ${x + 13},${y + 29.6} ${x - 39},${y + 8.8}" fill="#F8FAFC" stroke="#8FA3B0" stroke-width="1.5"/>`;
  s += `<polygon points="${x - 7},${y + 4} ${x + 25},${y + 16.8} ${x + 7},${y + 24} ${x - 25},${y + 11.2}" fill="#D6F0EA" stroke="#A9DDD3" stroke-width="0.8"/>`;
  // 모니터 / 노트북
  if (v.monitors) {
    s += monitorSvg(x + 24, y + 15.5, 0.85);
    if (v.monitors > 1) s += monitorSvg(x + 33.5, y + 19.5, 0.6);
  }
  if (v.laptop) s += laptopSvg(x - 23, y + 15);
  if (v.papers) s += paperStackSvg(x - 25, y + 16, 2, 6);
  if (v.pillow) s += neckPillowSvg(x - 25, y + 12);
  if (v.bottle) s += vitaminBottleSvg(x + 26, y + 21);
  if (v.cup) s += iceCupSvg(x + 19, y + 24, 0.95);
  return s;
}

function pantrySvg() {
  let s = "";
  // 탕비실 카운터
  s += `<rect x="386" y="152" width="84" height="34" rx="2" fill="#F1F5F9" stroke="#8FA3B0" stroke-width="1.5"/>`;
  s += `<polygon points="386,152 394,146 478,146 470,152" fill="#FFFFFF" stroke="#8FA3B0" stroke-width="1.2"/>`;
  s += `<line x1="428" y1="153" x2="428" y2="185" stroke="#B6C7D2" stroke-width="1"/>`;
  s += `<rect x="421" y="164" width="2.2" height="8" rx="1" fill="#64748B"/>`;
  s += `<rect x="432.5" y="164" width="2.2" height="8" rx="1" fill="#64748B"/>`;
  s += `<rect x="386" y="183" width="84" height="3" fill="#CBD5E1"/>`;
  // 전자레인지
  s += `<rect x="390" y="120" width="32" height="26" rx="3" fill="#E2E8F0" stroke="#64748B" stroke-width="1.2"/>`;
  s += `<rect x="394" y="124" width="19" height="18" rx="1.5" fill="#334155"/>`;
  s += `<line x1="396" y1="139" x2="405" y2="126" stroke="#FFFFFF" stroke-width="1" opacity="0.25"/>`;
  s += `<circle cx="417" cy="127" r="1.2" fill="#22C55E"/>`;
  s += `<rect x="415.5" y="131" width="4" height="1.4" rx="0.7" fill="#94A3B8"/>`;
  s += `<rect x="415.5" y="135" width="4" height="1.4" rx="0.7" fill="#94A3B8"/>`;
  // 믹스커피 상자
  s += `<rect x="425" y="126" width="26" height="20" rx="1.6" fill="#E0623E" stroke="#B34A2E" stroke-width="1"/>`;
  s += `<rect x="425" y="131" width="26" height="9" fill="#FFF3E0"/>`;
  s += `<text x="438" y="137.8" text-anchor="middle" font-size="5.4" font-weight="800" fill="#B34A2E">믹스커피</text>`;
  s += `<circle cx="430" cy="128.6" r="1.5" fill="#FFF3E0"/><circle cx="446" cy="128.6" r="1.5" fill="#FFF3E0"/>`;
  // 종이컵 타워
  s += `<polygon points="456.5,146 458,121 465,121 466.5,146" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.9"/>`;
  [126, 130.5, 135, 139.5].forEach((yy) => {
    s += `<line x1="${457.4 + (146 - yy) * 0.06}" y1="${yy}" x2="${465.6 - (146 - yy) * 0.06}" y2="${yy}" stroke="#CBD5E1" stroke-width="0.8"/>`;
  });
  s += `<ellipse cx="461.5" cy="121" rx="3.5" ry="1.3" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.8"/>`;

  // 정수기 (파란/빨간 물통)
  s += `<ellipse cx="615" cy="213" rx="21" ry="5" fill="rgba(30,41,59,0.12)"/>`;
  s += `<rect x="607" y="161" width="16" height="3.4" rx="1" fill="#E2E8F0" stroke="#94A3B8" stroke-width="0.8"/>`;
  s += `<rect x="600" y="134" width="13" height="29" rx="5.5" fill="#60A5FA" stroke="#3B82F6" stroke-width="1"/>`;
  s += `<rect x="603" y="138" width="2.6" height="19" rx="1.3" fill="#FFFFFF" opacity="0.45"/>`;
  s += `<rect x="604" y="130" width="5" height="5" rx="1" fill="#475569"/>`;
  s += `<rect x="617" y="134" width="13" height="29" rx="5.5" fill="#F87171" stroke="#DC2626" stroke-width="1"/>`;
  s += `<rect x="620" y="138" width="2.6" height="19" rx="1.3" fill="#FFFFFF" opacity="0.45"/>`;
  s += `<rect x="621" y="130" width="5" height="5" rx="1" fill="#475569"/>`;
  s += `<rect x="600" y="162" width="30" height="50" rx="4" fill="#FFFFFF" stroke="#8FA3B0" stroke-width="1.5"/>`;
  s += `<rect x="604" y="170" width="22" height="20" rx="2" fill="#EAF2F7" stroke="#B6C7D2" stroke-width="0.8"/>`;
  s += `<rect x="607" y="174" width="5" height="7" rx="1" fill="#3B82F6"/>`;
  s += `<rect x="618" y="174" width="5" height="7" rx="1" fill="#EF4444"/>`;
  s += `<rect x="605" y="185" width="20" height="3" rx="1" fill="#CBD5E1"/>`;
  s += `<circle cx="606" cy="166" r="1.3" fill="#22C55E"/><circle cx="611" cy="166" r="1.3" fill="#60A5FA"/>`;
  s += `<rect x="604" y="196" width="22" height="10" rx="1.5" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.7"/>`;

  // 원형 간이 회의 테이블
  s += `<ellipse cx="500" cy="268" rx="20" ry="6" fill="rgba(30,41,59,0.10)"/>`;
  s += `<rect x="496" y="254" width="8" height="15" fill="#94A3B8"/>`;
  s += `<ellipse cx="500" cy="269" rx="16" ry="5" fill="#7C8FA0"/>`;
  s += `<ellipse cx="500" cy="248" rx="40" ry="17" fill="#CBD5E1" stroke="#8FA3B0" stroke-width="1.2"/>`;
  s += `<ellipse cx="500" cy="244" rx="40" ry="17" fill="#FFFFFF" stroke="#8FA3B0" stroke-width="1.5"/>`;
  // 테이블 위 스낵볼 + 커피
  s += `<ellipse cx="486" cy="242" rx="8" ry="3.6" fill="#FFE9B8" stroke="#D9A066" stroke-width="0.9"/>`;
  s += `<circle cx="483" cy="239.4" r="2" fill="#F7C948" stroke="#D9A066" stroke-width="0.6"/>`;
  s += `<circle cx="488.5" cy="240.2" r="2" fill="#F7C948" stroke="#D9A066" stroke-width="0.6"/>`;
  s += `<circle cx="485.5" cy="237.6" r="1.8" fill="#F9D65E" stroke="#D9A066" stroke-width="0.6"/>`;
  s += paperCupSvg(514, 243, 0.9);
  // 스툴 2개
  s += `<ellipse cx="462" cy="268" rx="10" ry="4" fill="rgba(30,41,59,0.10)"/>`;
  s += `<rect x="459.5" y="262" width="5" height="6" fill="#94A3B8"/>`;
  s += `<ellipse cx="462" cy="261" rx="10.5" ry="4.6" fill="#7ACFC0" stroke="#2BA396" stroke-width="1"/>`;
  s += `<ellipse cx="536" cy="253" rx="10" ry="4" fill="rgba(30,41,59,0.10)"/>`;
  s += `<rect x="533.5" y="248" width="5" height="5" fill="#94A3B8"/>`;
  s += `<ellipse cx="536" cy="247" rx="10.5" ry="4.6" fill="#7ACFC0" stroke="#2BA396" stroke-width="1"/>`;

  // 화분
  s += `<ellipse cx="362" cy="255" rx="10" ry="3.4" fill="rgba(30,41,59,0.10)"/>`;
  s += `<polygon points="355,241 369,241 367,254 357,254" fill="#E7A977" stroke="#B07A4E" stroke-width="1"/>`;
  s += `<circle cx="362" cy="232" r="8" fill="#58B98A"/>`;
  s += `<circle cx="355" cy="235" r="5.6" fill="#4CA577"/>`;
  s += `<circle cx="369" cy="234" r="6" fill="#6BC79A"/>`;
  s += `<circle cx="359" cy="228" r="2.2" fill="#8FDDB8" opacity="0.8"/>`;
  return s;
}

function renderIsometricOffice() {
  // 작업 중 / 검토 중 -> 왼쪽 파티션 책상 존, 대기 중 / 완료 -> 오른쪽 탕비실 아아 충전 존
  const deskSlots = [
    { x: 230, y: 148 },
    { x: 308, y: 179 },
    { x: 152, y: 179 },
    { x: 230, y: 210 },
    { x: 308, y: 241 },
    { x: 152, y: 241 }
  ];
  const pantrySlots = [
    { x: 382, y: 224 },
    { x: 490, y: 185 },
    { x: 575, y: 180 },
    { x: 545, y: 212 },
    { x: 430, y: 272 },
    { x: 485, y: 274 }
  ];

  let deskIdx = 0;
  let pantryIdx = 0;

  const charactersSvg = state.members.map((m) => {
    const isWorking = m.status === "작업 중" || m.status === "검토 중";
    const pos = isWorking
      ? deskSlots[deskIdx++ % deskSlots.length]
      : pantrySlots[pantryIdx++ % pantrySlots.length];
    return drawCharacter(m, pos.x, pos.y, isWorking);
  }).join("");

  const deskFurniture = deskSlots.map((s, i) => deskPodSvg(s.x, s.y, DESK_STYLES[i])).join("");

  isometricRoom.innerHTML = `
    <svg viewBox="0 0 700 360" xmlns="http://www.w3.org/2000/svg" style="font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;">
      <defs>
        <linearGradient id="wallGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFDF7"/>
          <stop offset="100%" stop-color="#F0EBE1"/>
        </linearGradient>
        <linearGradient id="carpetGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#E7F3F1"/>
          <stop offset="100%" stop-color="#CDE3DF"/>
        </linearGradient>
        <linearGradient id="pantryGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FDF5E7"/>
          <stop offset="100%" stop-color="#F1E2CB"/>
        </linearGradient>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#BFE6FA"/>
          <stop offset="100%" stop-color="#ECF8FF"/>
        </linearGradient>
      </defs>

      <!-- 사무실 벽 -->
      <rect width="700" height="360" fill="url(#wallGrad)"/>

      <!-- 바닥: 왼쪽 파티션 존(민트 카펫) / 오른쪽 탕비실 존(따뜻한 타일) -->
      <polygon points="40,210 350,85 350,335" fill="url(#carpetGrad)" stroke="#A2BAC0" stroke-width="2"/>
      <polygon points="350,85 660,210 350,335" fill="url(#pantryGrad)" stroke="#A2BAC0" stroke-width="2"/>
      <g stroke="#A9C3C6" stroke-width="1" opacity="0.5">
        <line x1="427.5" y1="116.3" x2="117.5" y2="241.3"/>
        <line x1="505" y1="147.5" x2="195" y2="272.5"/>
        <line x1="582.5" y1="178.8" x2="272.5" y2="303.8"/>
        <line x1="272.5" y1="116.3" x2="582.5" y2="241.3"/>
        <line x1="195" y1="147.5" x2="505" y2="272.5"/>
        <line x1="117.5" y1="178.8" x2="427.5" y2="303.8"/>
      </g>
      <line x1="350" y1="85" x2="350" y2="335" stroke="#7FB4B0" stroke-width="2" stroke-dasharray="7 5" opacity="0.85"/>

      <!-- 벽면: 화이트보드 (오늘 목표: 칼퇴!) -->
      <rect x="66" y="14" width="172" height="64" rx="3" fill="#FFFFFF" stroke="#8FA3B0" stroke-width="2"/>
      <rect x="94" y="78" width="116" height="4" rx="2" fill="#CBD5E1"/>
      <rect x="104" y="76.5" width="18" height="3.6" rx="1" fill="#2BA396" transform="rotate(-7 113 78)"/>
      <rect x="128" y="76.5" width="18" height="3.6" rx="1" fill="#F59E0B"/>
      <circle cx="104" cy="19.5" r="2.2" fill="#EF4444"/>
      <circle cx="118" cy="19.5" r="2.2" fill="#3B82F6"/>
      <text x="76" y="33" font-size="12.5" font-weight="800" fill="#0F766E">오늘 목표: 칼퇴!</text>
      <text x="76" y="45" font-size="7.2" font-weight="700" fill="#475569">야근 칼차단 · 집중력 200%</text>
      <text x="76" y="56.5" font-size="6.8" fill="#64748B">• 회의는 1줄로!</text>
      <text x="76" y="67" font-size="6.8" fill="#64748B">• 커피는 아아로!</text>
      <line x1="164" y1="70" x2="232" y2="70" stroke="#CBD5E1" stroke-width="1"/>
      <rect x="166" y="60" width="8" height="10" fill="#7ACFC0"/>
      <rect x="177" y="52" width="8" height="18" fill="#FFD84D"/>
      <rect x="188" y="56" width="8" height="14" fill="#93C5FD"/>
      <rect x="199" y="45" width="8" height="25" fill="#F59E7A"/>
      <rect x="210" y="36" width="8" height="34" fill="#2BA396"/>
      <polyline points="170,56 181,48 192,51 203,40 220,27" fill="none" stroke="#EF4444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      <polygon points="224,24.5 215.5,26.5 221.5,32.5" fill="#EF4444"/>

      <!-- 벽면: 포스트잇 게시판 -->
      <rect x="250" y="14" width="92" height="68" rx="3" fill="#F6E7CF" stroke="#C89B6A" stroke-width="2"/>
      <g stroke="#6B7280" stroke-width="0.8" opacity="0.55">
        <rect x="258" y="22" width="13" height="13" rx="1" fill="#FFE066" stroke="#E5B93A" stroke-width="0.5" transform="rotate(-4 264.5 28.5)"/>
        <rect x="274" y="20" width="13" height="13" rx="1" fill="#FFB3C7" stroke="#E58CA6" stroke-width="0.5" transform="rotate(5 280.5 26.5)"/>
        <rect x="290" y="23" width="13" height="13" rx="1" fill="#9DE8D4" stroke="#5EC2AB" stroke-width="0.5" transform="rotate(-2 296.5 29.5)"/>
        <rect x="310" y="21" width="13" height="13" rx="1" fill="#A9D4FF" stroke="#6FA8E8" stroke-width="0.5" transform="rotate(6 316.5 27.5)"/>
        <rect x="258" y="42" width="13" height="13" rx="1" fill="#FFC58A" stroke="#E09A55" stroke-width="0.5" transform="rotate(4 264.5 48.5)"/>
        <rect x="276" y="43" width="13" height="13" rx="1" fill="#FFE066" stroke="#E5B93A" stroke-width="0.5" transform="rotate(-5 282.5 49.5)"/>
        <rect x="295" y="42" width="13" height="13" rx="1" fill="#FFB3C7" stroke="#E58CA6" stroke-width="0.5" transform="rotate(3 301.5 48.5)"/>
        <rect x="313" y="43" width="13" height="13" rx="1" fill="#9DE8D4" stroke="#5EC2AB" stroke-width="0.5" transform="rotate(-5 319.5 49.5)"/>
        <rect x="284" y="60" width="13" height="13" rx="1" fill="#FFE066" stroke="#E5B93A" stroke-width="0.5" transform="rotate(4 290.5 66.5)"/>
        <rect x="305" y="60" width="13" height="13" rx="1" fill="#A9D4FF" stroke="#6FA8E8" stroke-width="0.5" transform="rotate(-4 311.5 66.5)"/>
        <rect x="264" y="59" width="13" height="13" rx="1" fill="#FFB3C7" stroke="#E58CA6" stroke-width="0.5" transform="rotate(6 270.5 65.5)"/>
      </g>
      <g stroke="#8A7A5C" stroke-width="0.7" opacity="0.7">
        <line x1="261" y1="27" x2="268" y2="27"/><line x1="261" y1="30.5" x2="266" y2="30.5"/>
        <line x1="277" y1="25" x2="284" y2="25.5"/><line x1="277" y1="28.5" x2="282" y2="29"/>
        <line x1="293" y1="28" x2="300" y2="28"/><line x1="293" y1="31.5" x2="298" y2="31.5"/>
        <line x1="313" y1="26" x2="320" y2="26.5"/><line x1="313" y1="29.5" x2="318" y2="30"/>
        <line x1="261" y1="47" x2="268" y2="47.5"/><line x1="261" y1="50.5" x2="266" y2="51"/>
        <line x1="279" y1="48" x2="286" y2="47.5"/><line x1="279" y1="51.5" x2="284" y2="51"/>
        <line x1="298" y1="47" x2="305" y2="47.5"/><line x1="298" y1="50.5" x2="303" y2="51"/>
        <line x1="316" y1="48" x2="323" y2="47.5"/><line x1="316" y1="51.5" x2="321" y2="51"/>
        <line x1="287" y1="65" x2="294" y2="65"/><line x1="287" y1="68.5" x2="292" y2="68.5"/>
        <line x1="308" y1="65" x2="315" y2="65"/><line x1="308" y1="68.5" x2="313" y2="68.5"/>
        <line x1="267" y1="64" x2="274" y2="64.5"/><line x1="267" y1="67.5" x2="272" y2="68"/>
      </g>

      <!-- 벽면: 열정 포스터 -->
      <rect x="356" y="34" width="74" height="46" rx="4" fill="#2BA396" stroke="#0F766E" stroke-width="1.5"/>
      <circle cx="362" cy="40" r="1.8" fill="#FFE066"/><circle cx="424" cy="40" r="1.8" fill="#FFE066"/>
      <text x="393" y="55" text-anchor="middle" font-size="10" font-weight="800" fill="#FFFFFF">열정! 열정!</text>
      <text x="393" y="66" text-anchor="middle" font-size="6.4" font-weight="700" fill="#D6F0EA">오늘도 무한열정</text>
      <text x="393" y="74.5" text-anchor="middle" font-size="5.4" fill="#BDEBE3">K-OFFICE FIGHTING</text>

      <!-- 벽면: 창밖 도시 빌딩 실루엣 -->
      <rect x="440" y="6" width="160" height="76" rx="3" fill="#F8FAFC" stroke="#7F98A4" stroke-width="3"/>
      <rect x="446" y="12" width="148" height="64" fill="url(#skyGrad)"/>
      <ellipse cx="470" cy="23" rx="10" ry="4" fill="#FFFFFF" opacity="0.9"/>
      <ellipse cx="478" cy="20" rx="7" ry="4.4" fill="#FFFFFF" opacity="0.9"/>
      <ellipse cx="566" cy="21" rx="8" ry="3.4" fill="#FFFFFF" opacity="0.8"/>
      <circle cx="583" cy="19" r="5.5" fill="#FFE066" opacity="0.7"/>
      ${officeBuildingSvg(447, 76, 24, 30, "#8FB5D3", 1)}
      ${officeBuildingSvg(471, 76, 22, 46, "#5F8FB8", 2)}
      ${officeBuildingSvg(493, 76, 27, 24, "#A7C4DC", 3)}
      ${officeBuildingSvg(520, 76, 27, 52, "#4F80AA", 4)}
      ${officeBuildingSvg(547, 76, 22, 34, "#719EC2", 5)}
      ${officeBuildingSvg(569, 76, 25, 42, "#85ACCD", 6)}
      <rect x="517" y="12" width="4" height="64" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.5"/>
      <rect x="446" y="42" width="148" height="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.5"/>
      <rect x="434" y="80" width="172" height="5" rx="2" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1"/>

      <!-- 벽시계: 칼퇴 6:00 -->
      <circle cx="638" cy="42" r="14" fill="#FFFFFF" stroke="#64748B" stroke-width="2"/>
      <line x1="638" y1="42" x2="638" y2="33" stroke="#1F2937" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="638" y1="42" x2="638" y2="50" stroke="#1F2937" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="638" cy="42" r="1.6" fill="#EF4444"/>
      <text x="638" y="67" text-anchor="middle" font-size="7" font-weight="800" fill="#7A4B2A">칼퇴 6:00</text>

      <!-- 구역 라벨 -->
      <rect x="60" y="88" width="132" height="21" rx="10.5" fill="#FFFFFF" stroke="#7ACFC0" stroke-width="1.2"/>
      <text x="126" y="102.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#0F766E">💻 열정 파티션 존</text>
      <rect x="470" y="92" width="160" height="22" rx="11" fill="#FFFFFF" stroke="#D9A066" stroke-width="1.2"/>
      <text x="550" y="107" text-anchor="middle" font-size="10" font-weight="800" fill="#8A4B1F">🧋 탕비실 &amp; 아아 충전 존</text>

      <!-- 왼쪽 구석: 산더미 서류함 -->
      <ellipse cx="83" cy="219" rx="17" ry="4" fill="rgba(30,41,59,0.10)"/>
      <rect x="68" y="209" width="28" height="10" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.9"/>
      <rect x="70" y="201" width="25" height="8" fill="#E0F2FE" stroke="#7FB4D6" stroke-width="0.9"/>
      <rect x="73" y="194" width="21" height="7" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.9"/>
      <line x1="76" y1="197.5" x2="91" y2="197.5" stroke="#CBD5E1" stroke-width="0.8"/>
      <text x="82" y="216.5" text-anchor="middle" font-size="5.4" font-weight="800" fill="#0369A1">서류</text>

      <!-- 왼쪽: 열정 파티션 책상 존 -->
      ${deskFurniture}

      <!-- 오른쪽: 탕비실 & 아아 충전 존 -->
      ${pantrySvg()}

      <!-- 캐릭터들 -->
      ${charactersSvg}
    </svg>
  `;
}

function drawCharacter(m, x, y, isWorking) {
  const color = m.color || "#C26D4A";
  const statusTag = m.status || "대기 중";
  const isReview = statusTag === "검토 중";
  const isDone = statusTag === "완료";
  const isPickle = m.id === "pickle";

  let statusBg, statusColor, statusStroke;
  if (statusTag === "작업 중") { statusBg = "#FEF3C7"; statusColor = "#B45309"; statusStroke = "#F59E0B"; }
  else if (isReview) { statusBg = "#DBEAFE"; statusColor = "#1D4ED8"; statusStroke = "#60A5FA"; }
  else if (isDone) { statusBg = "#DCFCE7"; statusColor = "#15803D"; statusStroke = "#4ADE80"; }
  else { statusBg = "#E6F4F1"; statusColor = "#0F766E"; statusStroke = "#7ACFC0"; }

  let body = "";
  let extras = "";

  if (isPickle) {
    // 주황색 'ㄴ' 캐릭터
    body += `<path d="M ${x - 12} ${y - 24} L ${x - 12} ${y - 4} L ${x + 12} ${y - 4} L ${x + 12} ${y - 12} L ${x - 2} ${y - 12} L ${x - 2} ${y - 24} Z" fill="#F97316" stroke="#9A3412" stroke-width="1.5" stroke-linejoin="round"/>`;
    if (isWorking) {
      // 안경 + 넥타이 + 사원증
      body += `<circle cx="${x - 8.2}" cy="${y - 18.2}" r="2.5" fill="rgba(255,255,255,0.35)" stroke="#1F2937" stroke-width="0.9"/>`;
      body += `<circle cx="${x - 3.2}" cy="${y - 18.2}" r="2.5" fill="rgba(255,255,255,0.35)" stroke="#1F2937" stroke-width="0.9"/>`;
      body += `<line x1="${x - 5.7}" y1="${y - 18.2}" x2="${x - 5.2}" y2="${y - 18.2}" stroke="#1F2937" stroke-width="1"/>`;
      body += `<circle cx="${x - 8.2}" cy="${y - 18}" r="1.1" fill="#1F2937"/><circle cx="${x - 3.2}" cy="${y - 18}" r="1.1" fill="#1F2937"/>`;
      body += `<polygon points="${x - 9.4},${y - 11.2} ${x - 6.4},${y - 11.2} ${x - 7.9},${y - 5}" fill="#E15A4F" stroke="#A33D36" stroke-width="0.5"/>`;
      body += `<rect x="${x + 3.5}" y="${y - 11.5}" width="6.8" height="7.6" rx="1" fill="#FFFFFF" stroke="#64748B" stroke-width="0.7"/>`;
      body += `<rect x="${x + 4.6}" y="${y - 10.2}" width="4.6" height="2.4" fill="#93C5FD"/>`;
      extras += `<rect x="${x - 9}" y="${y + 0.5}" width="18" height="4.6" rx="1.2" fill="#E2E8F0" stroke="#64748B" stroke-width="0.7"/>`;
      extras += `<circle cx="${x - 5.5}" cy="${y + 1.8}" r="2.2" fill="#F97316" stroke="#9A3412" stroke-width="0.7"/>`;
      extras += `<circle cx="${x + 5.5}" cy="${y + 1.8}" r="2.2" fill="#F97316" stroke="#9A3412" stroke-width="0.7"/>`;
    } else {
      // 여유로운 눈 + 아아/믹스커피
      body += `<path d="M ${x - 10.2} ${y - 18} q 2 2.2 4 0" fill="none" stroke="#FFFDF7" stroke-width="1.4" stroke-linecap="round"/>`;
      body += `<path d="M ${x - 5} ${y - 18} q 2 2.2 4 0" fill="none" stroke="#FFFDF7" stroke-width="1.4" stroke-linecap="round"/>`;
      extras += isDone ? paperCupSvg(x + 16, y - 2, 0.95) : iceCupSvg(x + 16, y - 2, 0.95);
      extras += `<circle cx="${x + 11.6}" cy="${y - 6}" r="2.2" fill="#F97316" stroke="#9A3412" stroke-width="0.7"/>`;
    }
  } else {
    // 동글 캐릭터
    if (!isWorking && !isDone) {
      // 대기 중: 목베개
      body += `<ellipse cx="${x}" cy="${y - 1.5}" rx="13" ry="4.6" fill="#BFE3FF" stroke="#5FA8E8" stroke-width="1"/>`;
    }
    body += `<circle cx="${x}" cy="${y - 14}" r="14" fill="${color}" stroke="#1F2937" stroke-width="1.5"/>`;
    if (isWorking) {
      // 진지한 눈썹 + 안경
      body += `<line x1="${x - 8}" y1="${y - 22}" x2="${x - 3}" y2="${y - 21}" stroke="#1F2937" stroke-width="0.9" stroke-linecap="round"/>`;
      body += `<line x1="${x + 8}" y1="${y - 22}" x2="${x + 3}" y2="${y - 21}" stroke="#1F2937" stroke-width="0.9" stroke-linecap="round"/>`;
      body += `<circle cx="${x - 4.5}" cy="${y - 16}" r="3.6" fill="rgba(255,255,255,0.3)" stroke="#1F2937" stroke-width="1.1"/>`;
      body += `<circle cx="${x + 4.5}" cy="${y - 16}" r="3.6" fill="rgba(255,255,255,0.3)" stroke="#1F2937" stroke-width="1.1"/>`;
      body += `<line x1="${x - 0.9}" y1="${y - 16}" x2="${x + 0.9}" y2="${y - 16}" stroke="#1F2937" stroke-width="1.1"/>`;
      body += `<circle cx="${x - 4.3}" cy="${y - 15.6}" r="1.2" fill="#1F2937"/><circle cx="${x + 4.3}" cy="${y - 15.6}" r="1.2" fill="#1F2937"/>`;
      body += `<path d="M ${x - 2.6} ${y - 9.6} L ${x + 2.6} ${y - 9.6}" stroke="#FFFDF7" stroke-width="1.5" stroke-linecap="round"/>`;
      // 사원증 목걸이 + 넥타이
      body += `<line x1="${x + 2.5}" y1="${y - 9.5}" x2="${x + 7}" y2="${y - 7.5}" stroke="#334155" stroke-width="0.7"/>`;
      body += `<rect x="${x + 5.2}" y="${y - 8.4}" width="5.2" height="6.6" rx="0.9" fill="#FFFFFF" stroke="#64748B" stroke-width="0.6"/>`;
      body += `<rect x="${x + 6.2}" y="${y - 7.3}" width="3.2" height="2" fill="#93C5FD"/>`;
      body += `<polygon points="${x - 4},${y - 3.6} ${x + 4},${y - 3.6} ${x},${y + 0.2}" fill="#FFFDF7" stroke="#94A3B8" stroke-width="0.5"/>`;
      body += `<polygon points="${x - 1.5},${y - 1.8} ${x + 1.5},${y - 1.8} ${x + 0.9},${y + 1.6} ${x},${y + 2.8} ${x - 0.9},${y + 1.6}" fill="#E15A4F" stroke="#A33D36" stroke-width="0.5"/>`;
      // 타자 치는 손 + 키보드
      extras += `<rect x="${x - 9.5}" y="${y + 2.6}" width="19" height="4.4" rx="1.2" fill="#E2E8F0" stroke="#64748B" stroke-width="0.7"/>`;
      extras += `<circle cx="${x - 5.5}" cy="${y + 3.6}" r="2.3" fill="${color}" stroke="#1F2937" stroke-width="0.7"/>`;
      extras += `<circle cx="${x + 5.5}" cy="${y + 3.6}" r="2.3" fill="${color}" stroke="#1F2937" stroke-width="0.7"/>`;
    } else {
      // 여유로운 표정 (웃는 눈)
      body += `<path d="M ${x - 7.4} ${y - 16.4} q 2.2 2.4 4.4 0" fill="none" stroke="#FFFDF7" stroke-width="1.5" stroke-linecap="round"/>`;
      body += `<path d="M ${x + 2.6} ${y - 16.4} q 2.2 2.4 4.4 0" fill="none" stroke="#FFFDF7" stroke-width="1.5" stroke-linecap="round"/>`;
      body += `<path d="M ${x - 2.8} ${y - 9.8} q 2.8 2.4 5.6 0" fill="none" stroke="#FFFDF7" stroke-width="1.4" stroke-linecap="round"/>`;
      body += `<circle cx="${x - 7.8}" cy="${y - 11.6}" r="1.7" fill="#FFFFFF" opacity="0.28"/>`;
      body += `<circle cx="${x + 7.8}" cy="${y - 11.6}" r="1.7" fill="#FFFFFF" opacity="0.28"/>`;
      // 손에 아아 / 믹스커피
      extras += isDone ? paperCupSvg(x + 16, y - 1, 1) : iceCupSvg(x + 16, y - 1, 1);
      extras += `<circle cx="${x + 11.3}" cy="${y - 4.5}" r="2.4" fill="${color}" stroke="#1F2937" stroke-width="0.7"/>`;
    }
  }

  // 직장인 디테일: 땀방울 + 열정 스파크(작업) / 완료 체크 배지
  let detail = "";
  if (isWorking) {
    detail += `<path d="M ${x + 15.5} ${y - 27} C ${x + 18.6} ${y - 22} ${x + 18.6} ${y - 19.6} ${x + 15.5} ${y - 19.6} C ${x + 12.4} ${y - 19.6} ${x + 12.4} ${y - 22} ${x + 15.5} ${y - 27} Z" fill="#4DA3FF" opacity="0.9"/>`;
    detail += `<circle cx="${x + 14.4}" cy="${y - 23}" r="0.9" fill="#FFFFFF" opacity="0.7"/>`;
    detail += `<text x="${x - 17}" y="${y - 20}" text-anchor="middle" font-size="9">${isReview ? "🔍" : "⚡"}</text>`;
  } else if (isDone) {
    detail += `<circle cx="${x - 15.5}" cy="${y - 27}" r="5.2" fill="#22C55E" stroke="#FFFFFF" stroke-width="1.2"/>`;
    detail += `<path d="M ${x - 17.8} ${y - 27} l 1.8 1.9 l 3 -3.4" fill="none" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  return `
    <g>
      <ellipse cx="${x}" cy="${y}" rx="13" ry="5" fill="rgba(30,41,59,0.16)"/>
      ${body}
      ${extras}
      ${detail}
      <polygon points="${x - 3.2},${y - 30.2} ${x + 3.2},${y - 30.2} ${x},${y - 27}" fill="${statusBg}" stroke="${statusStroke}" stroke-width="0.8"/>
      <rect x="${x - 24}" y="${y - 45}" width="48" height="15" rx="7.5" fill="${statusBg}" stroke="${statusStroke}" stroke-width="0.9"/>
      <text x="${x}" y="${y - 35.2}" text-anchor="middle" font-size="8.5" font-weight="800" fill="${statusColor}">${escapeHtml(statusTag)}</text>
      <text x="${x}" y="${y + 12}" text-anchor="middle" font-size="10" font-weight="800" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round">${escapeHtml(m.name)}</text>
      <text x="${x}" y="${y + 12}" text-anchor="middle" font-size="10" font-weight="800" fill="#1F2937">${escapeHtml(m.name)}</text>
    </g>
  `;
}

function renderTasks() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.status === "완료").length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  overallProgressLabel.textContent = `전체 ${done}/${total} 완료 (${pct}%)`;
  overallProgressBar.style.width = `${pct}%`;

  // 멤버별 할 일 개수
  const counts = {};
  state.members.forEach((m) => (counts[m.name] = { total: 0, done: 0 }));
  state.tasks.forEach((t) => {
    if (!counts[t.assignee]) counts[t.assignee] = { total: 0, done: 0 };
    counts[t.assignee].total += 1;
    if (t.status === "완료") counts[t.assignee].done += 1;
  });

  memberTaskCounts.innerHTML = Object.entries(counts)
    .map(([name, c]) => `<span class="count-chip"><strong>${escapeHtml(name)}</strong> ${c.done}/${c.total}</span>`)
    .join("");

  tasksList.innerHTML = "";
  if (!state.tasks.length) {
    tasksList.innerHTML = `<div class="panel-hint">아직 등록된 과제가 없습니다. 위에서 과제를 추가해 보세요.</div>`;
    return;
  }

  state.tasks.slice().reverse().forEach((t) => {
    const item = document.createElement("div");
    item.className = "task-item";
    item.innerHTML = `
      <div>
        <div class="task-meta">[${escapeHtml(t.project)}] · 담당: ${escapeHtml(t.assignee)}</div>
        <div class="task-title">${escapeHtml(t.title)}</div>
      </div>
      <select class="task-status-select">
        ${STATUS_ORDER.map((s) => `<option value="${s}" ${s === t.status ? "selected" : ""}>${s}</option>`).join("")}
      </select>
    `;
    item.querySelector("select").addEventListener("change", async (e) => {
      await postApi({ action: "update_task", id: t.id, status: e.target.value });
      await refreshRoom();
    });
    tasksList.appendChild(item);
  });
}

function renderChat() {
  msgCountLabel.textContent = `${state.messages.length}개 메시지`;
  const wasAtBottom = chatMessages.scrollHeight - chatMessages.scrollTop <= chatMessages.clientHeight + 60;

  chatMessages.innerHTML = "";
  state.messages.forEach((msg) => {
    const isMine = msg.sender === "옥진";
    const row = document.createElement("div");
    row.className = `msg-row ${isMine ? "mine" : "others"} ${msg.is_final ? "final" : ""}`;

    const badge = msg.is_ai ? `<span class="ai-badge">AI</span>` : `<span class="boss-badge">방장</span>`;
    const finalPill = msg.is_final ? `<span class="final-pill">[최종]</span>` : "";

    const raw = String(msg.content || "");
    const extractedImages = [];
    const textOnly = raw
      .replace(/\[img:((?:data:image\/[^\]\s]+)|(?:https?:\/\/[^\]\s]+))\]/g, (_, src) => {
        extractedImages.push(src);
        return "";
      })
      .trim();

    const formattedContent = escapeHtml(textOnly).replace(
      /(@(?:클로드|피클|뮤즈|GPT|제미나이|옥진|전체))/g,
      '<span class="mention-highlight">$1</span>'
    );

    row.innerHTML = `
      <div class="msg-head">
        <span class="msg-sender">${escapeHtml(msg.sender)}</span>
        ${badge}
        ${finalPill}
        <span>${escapeHtml(msg.timestamp)}</span>
      </div>
      <div class="msg-bubble"></div>
    `;

    const bubble = row.querySelector(".msg-bubble");
    if (formattedContent) {
      const textDiv = document.createElement("div");
      textDiv.innerHTML = formattedContent;
      bubble.appendChild(textDiv);
    }

    if (extractedImages.length) {
      const imgWrap = document.createElement("div");
      imgWrap.className = "msg-images";
      extractedImages.forEach((src) => {
        const imgEl = document.createElement("img");
        imgEl.className = "chat-attached-img";
        imgEl.src = src;
        imgEl.alt = "첨부 이미지";
        imgEl.loading = "lazy";
        imgEl.addEventListener("click", () => openLightbox(src));
        imgWrap.appendChild(imgEl);
      });
      bubble.appendChild(imgWrap);
    }

    chatMessages.appendChild(row);
  });

  if (wasAtBottom || state.messages.length <= 5) {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
