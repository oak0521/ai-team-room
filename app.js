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
document.querySelectorAll(".mention-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const token = btn.dataset.mention;
    const prefix = chatInput.value && !chatInput.value.endsWith(" ") ? " " : "";
    chatInput.value += prefix + token + " ";
    chatInput.focus();
  });
});

// 채팅 전송
document.getElementById("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = chatInput.value.trim();
  const name = senderSelect.value;
  if (!msg) return;
  chatInput.value = "";
  const res = await postApi({ action: "write", name, msg });
  if (res.ok) await refreshRoom();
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
  renderIsometricCafe();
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

function renderIsometricCafe() {
  // 작업 중 / 검토 중 -> 책상 구역, 대기 중 / 완료 -> 카페 라운지 구역
  const deskSlots = [
    { x: 175, y: 178 },
    { x: 255, y: 155 },
    { x: 325, y: 205 },
    { x: 225, y: 245 },
    { x: 145, y: 225 },
    { x: 285, y: 270 }
  ];
  const cafeSlots = [
    { x: 505, y: 185 },
    { x: 575, y: 215 },
    { x: 465, y: 250 },
    { x: 540, y: 275 },
    { x: 615, y: 170 },
    { x: 430, y: 195 }
  ];

  let deskIdx = 0;
  let cafeIdx = 0;

  const charactersSvg = state.members.map((m) => {
    const isWorking = m.status === "작업 중" || m.status === "검토 중";
    const pos = isWorking
      ? deskSlots[deskIdx++ % deskSlots.length]
      : cafeSlots[cafeIdx++ % cafeSlots.length];
    return drawCharacter(m, pos.x, pos.y, isWorking);
  }).join("");

  isometricRoom.innerHTML = `
    <svg viewBox="0 0 700 360" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="wallGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F8EDE0"/>
          <stop offset="100%" stop-color="#EAD6BE"/>
        </linearGradient>
        <linearGradient id="floorGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#E7CCA9"/>
          <stop offset="100%" stop-color="#D4AF84"/>
        </linearGradient>
      </defs>

      <!-- 배경 벽 & 따뜻한 원목 바닥 -->
      <rect width="700" height="360" fill="url(#wallGrad)"/>
      <polygon points="40,210 350,85 660,210 350,335" fill="url(#floorGrad)" stroke="#B78B5E" stroke-width="2"/>
      <!-- 원목 마루 선 -->
      <line x1="120" y1="178" x2="430" y2="303" stroke="#C59C70" stroke-width="1" opacity="0.6"/>
      <line x1="200" y1="146" x2="510" y2="271" stroke="#C59C70" stroke-width="1" opacity="0.6"/>
      <line x1="280" y1="114" x2="590" y2="239" stroke="#C59C70" stroke-width="1" opacity="0.6"/>

      <!-- 왼쪽: 작업 데스크 존 라벨 -->
      <rect x="85" y="96" width="120" height="24" rx="12" fill="#FFF8EE" stroke="#DFC3A2"/>
      <text x="145" y="112" text-anchor="middle" font-size="11" font-weight="700" fill="#8C5E3C">💻 집중 작업 데스크</text>

      <!-- 아이소메트릭 원목 회의 테이블 -->
      <polygon points="155,215 260,170 355,210 250,255" fill="#B98456" stroke="#7A4E2D" stroke-width="2"/>
      <polygon points="155,215 250,255 250,268 155,228" fill="#8C5E3C"/>
      <polygon points="250,255 355,210 355,223 250,268" fill="#6F472B"/>
      <!-- 테이블 위 노트북 & 커피잔 -->
      <polygon points="225,205 250,194 270,203 245,214" fill="#E5E7EB" stroke="#4B5563" stroke-width="1"/>
      <circle cx="290" cy="212" r="5" fill="#FFF" stroke="#8C5E3C" stroke-width="1.5"/>

      <!-- 오른쪽: 카페 라운지 존 라벨 -->
      <rect x="470" y="96" width="132" height="24" rx="12" fill="#FFF8EE" stroke="#DFC3A2"/>
      <text x="536" y="112" text-anchor="middle" font-size="11" font-weight="700" fill="#8C5E3C">☕ 카페 휴식 라운지</text>

      <!-- 카페 러그 & 소파 & 에스프레소 바 -->
      <ellipse cx="525" cy="235" rx="95" ry="48" fill="#F6E6D2" stroke="#D9BC9A" stroke-dasharray="4 3"/>
      <!-- 에스프레소 카운터 -->
      <polygon points="485,155 565,122 615,144 535,177" fill="#A47148" stroke="#6F472B" stroke-width="1.5"/>
      <rect x="530" y="128" width="22" height="18" rx="3" fill="#4B5563"/>
      <circle cx="541" cy="137" r="3" fill="#F59E0B"/>
      <!-- 화분 -->
      <ellipse cx="385" cy="126" rx="14" ry="8" fill="#2A9D8F"/>
      <circle cx="380" cy="118" r="9" fill="#34A89A"/>
      <circle cx="392" cy="119" r="8" fill="#248277"/>
      <rect x="378" y="128" width="14" height="14" rx="3" fill="#C26D4A"/>

      <!-- 캐릭터들 -->
      ${charactersSvg}
    </svg>
  `;
}

function drawCharacter(m, x, y, isWorking) {
  const color = m.color || "#C26D4A";
  const statusTag = m.status || "대기 중";
  const statusColor = isWorking ? "#B45309" : "#047857";
  const statusBg = isWorking ? "#FEF3C7" : "#D1FAE5";

  // 피클은 주황색 'ㄴ' 캐릭터, 나머지는 귀여운 동글 캐릭터
  const body = m.id === "pickle"
    ? `<path d="M ${x - 12} ${y - 24} L ${x - 12} ${y - 4} L ${x + 12} ${y - 4} L ${x + 12} ${y - 12} L ${x - 2} ${y - 12} L ${x - 2} ${y - 24} Z" fill="#F97316" stroke="#9A3412" stroke-width="1.5"/>
       <circle cx="${x - 7}" cy="${y - 17}" r="1.5" fill="#1F2937"/>
       <circle cx="${x - 4}" cy="${y - 17}" r="1.5" fill="#1F2937"/>`
    : `<circle cx="${x}" cy="${y - 14}" r="14" fill="${color}" stroke="#3A2A1E" stroke-width="1.5"/>
       <circle cx="${x - 4}" cy="${y - 16}" r="1.8" fill="#FFF"/>
       <circle cx="${x + 4}" cy="${y - 16}" r="1.8" fill="#FFF"/>
       <path d="M ${x - 3} ${y - 10} Q ${x} ${y - 7} ${x + 3} ${y - 10}" stroke="#FFF" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;

  return `
    <g>
      <ellipse cx="${x}" cy="${y}" rx="13" ry="5" fill="rgba(58,42,30,0.18)"/>
      ${body}
      <rect x="${x - 24}" y="${y - 44}" width="48" height="15" rx="7" fill="${statusBg}" stroke="${statusColor}" stroke-width="0.8"/>
      <text x="${x}" y="${y - 34}" text-anchor="middle" font-size="8.5" font-weight="800" fill="${statusColor}">${escapeHtml(statusTag)}</text>
      <text x="${x}" y="${y + 13}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#3A2A1E">${escapeHtml(m.name)}</text>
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

    const formattedContent = escapeHtml(msg.content).replace(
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
      <div class="msg-bubble">${formattedContent}</div>
    `;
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
