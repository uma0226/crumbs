const stickers = [
  { label: "Happy", emoji: "😊" },
  { label: "Sad", emoji: "😢" },
  { label: "Cloudy", emoji: "☁️" },
  { label: "Sunny", emoji: "☀️" },
  { label: "Rainy", emoji: "🌧️" },
  { label: "Love", emoji: "💖" },
  { label: "Star", emoji: "⭐" }
];

let entries = [];
let editingIndex = null;

const wall = document.getElementById("polaroid-wall");
const addBtn = document.getElementById("add-entry-btn");
const modal = document.getElementById("modal-overlay");
const entryForm = document.getElementById("entry-form");
const photoInput = document.getElementById("photo-input");
const modalPhoto = document.getElementById("modal-photo");
const modalText = document.getElementById("modal-text");
const stickersBar = document.getElementById("stickers-bar");
const closeBtn = document.getElementById("close-btn");
const deleteBtn = document.getElementById("delete-btn");
const modalSticker = document.getElementById("modal-sticker");
const modalDate = document.getElementById("modal-date");

// Voice note
const startRecordBtn = document.getElementById("start-record");
const stopRecordBtn = document.getElementById("stop-record");
const voicePlayer = document.getElementById("voice-player");
const voiceStatus = document.getElementById("voice-status");

let mediaRecorder = null;
let audioChunks = [];
let voiceBlobUrl = null;

// ---------- Polaroid grid positioning
function getPolaroidGridPositions(n, containerW, cardW, cardH, minDist) {
  const perRow = Math.max(1, Math.floor((containerW - minDist) / (cardW + minDist)));
  const positions = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    let left = minDist + col * (cardW + minDist);
    let top = minDist + row * (cardH + minDist);
    left += Math.random() * 18 - 9;
    top += Math.random() * 16 - 8;
    positions.push({ left, top });
  }
  const gridH = (Math.ceil(n / perRow)) * (cardH + minDist) + minDist;
  return { positions, gridH };
}

function renderStickers(selected) {
  stickersBar.innerHTML = "";
  stickers.forEach(stk => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sticker-btn" + (selected === stk.emoji ? " selected" : "");
    btn.title = stk.label;
    btn.textContent = stk.emoji;
    btn.onclick = () => {
      document.querySelectorAll(".sticker-btn").forEach(b=>b.classList.remove('selected'));
      btn.classList.add('selected');
      stickersBar.dataset.selected = stk.emoji;
      modalSticker.textContent = stk.emoji;
    };
    stickersBar.appendChild(btn);
  });
  stickersBar.dataset.selected = selected || "";
}

function renderWall() {
  wall.innerHTML = "";
  entries = JSON.parse(localStorage.getItem("diaryEntries") || "[]");
  const wallW = wall.offsetWidth || 1400;
  const polaroidW = 256, polaroidH = 320, minDist = 160;
  const grid = getPolaroidGridPositions(entries.length, wallW, polaroidW, polaroidH, minDist);
  wall.style.height = `${Math.max(grid.gridH, 700)}px`;

  entries.forEach((entry, idx) => {
    const card = document.createElement("div");
    card.className = "polaroid";
    card.tabIndex = 0;
    card.style.left = grid.positions[idx].left + "px";
    card.style.top = grid.positions[idx].top + "px";

    // Pin -- always above card, now larger
    const pin = document.createElement("img");
    pin.src = "https://img.icons8.com/color/96/000000/pin.png";
    pin.alt = "";
    pin.className = "pin";
    pin.onclick = (e) => e.stopPropagation();
    card.appendChild(pin);

    // Photo
    const img = document.createElement("img");
    img.className = "polaroid-photo";
    img.src = entry.photo || "https://placehold.co/210x175/fbf4ee/fff?text=Photo";
    card.appendChild(img);

    // Info: sticker + date
    const info = document.createElement("div");
    info.className = "polaroid-info";
    info.innerHTML =
      `<span class="sticker" style="font-size:2.3em">${entry.sticker || ""}</span>
       <span class="polaroid-date">${entry.date || ""}</span>`;
    card.appendChild(info);

    const txt = document.createElement("div");
    txt.className = "polaroid-text";
    txt.textContent = entry.text;
    card.appendChild(txt);

    card.onclick = () => openEntry(idx);
    card.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") openEntry(idx);
    };
    wall.appendChild(card);
  });
}

addBtn.onclick = () => {
  editingIndex = null;
  photoInput.value = "";
  modalPhoto.src = "";
  modalText.value = "";
  renderStickers(null);
  modalSticker.textContent = "";
  modalDate.textContent = "";
  deleteBtn.classList.add("hidden");
  modal.classList.remove("hidden");
  resetVoiceBlock();
};

function openEntry(idx) {
  entries = JSON.parse(localStorage.getItem("diaryEntries") || "[]");
  const entry = entries[idx];
  editingIndex = idx;
  photoInput.value = "";
  modalPhoto.src = entry.photo || "";
  modalText.value = entry.text || "";
  renderStickers(entry.sticker);
  modalSticker.textContent = entry.sticker || "";
  modalDate.textContent = entry.date ? "Saved: " + entry.date : "";
  deleteBtn.classList.remove("hidden");
  modal.classList.remove("hidden");
  if (entry.voice) {
    voicePlayer.src = entry.voice;
    voicePlayer.style.display = "";
    voiceStatus.textContent = "Saved voice note:";
  } else {
    resetVoiceBlock();
  }
}

photoInput.onchange = function () {
  const file = photoInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) { modalPhoto.src = e.target.result; };
  reader.readAsDataURL(file);
};

// -------- Voice Note: Simple Recorder --------

function resetVoiceBlock() {
  voicePlayer.src = '';
  voicePlayer.style.display = "none";
  voiceStatus.textContent = "";
  stopRecordBtn.disabled = true;
  startRecordBtn.disabled = false;
}

let currentVoiceData = null;

startRecordBtn.onclick = async function () {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    voiceStatus.textContent = "Sorry, your browser does not support voice recording.";
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    mediaRecorder.ondataavailable = e => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      voiceBlobUrl = URL.createObjectURL(blob);
      currentVoiceData = blob;
      voicePlayer.src = voiceBlobUrl;
      voicePlayer.style.display = "";
      voiceStatus.textContent = "Voice note ready! Preview or save.";
    };
    startRecordBtn.disabled = true;
    stopRecordBtn.disabled = false;
    voiceStatus.textContent = "Recording... (speak now)";
    mediaRecorder.start();
  } catch (err) {
    voiceStatus.textContent = "Could not start recording. Permission denied or no microphone found.";
    startRecordBtn.disabled = false;
    stopRecordBtn.disabled = true;
  }
};

stopRecordBtn.onclick = function () {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
    stopRecordBtn.disabled = true;
    startRecordBtn.disabled = false;
    voiceStatus.textContent = "Processing voice note...";
  }
};

entryForm.onsubmit = async function(e) {
  e.preventDefault();
  const text = modalText.value.trim();
  const photo = modalPhoto.src;
  const sticker = stickersBar.dataset.selected || (modalSticker.textContent || null);
  const dateStr = new Date().toLocaleDateString("en-IN", {
    year: "numeric", month: "short", day: "numeric"
  });

  let voice = null;
  if (currentVoiceData) {
    const toBase64 = file => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
    voice = await toBase64(currentVoiceData);
    currentVoiceData = null;
  } else if (voicePlayer.src && !voicePlayer.src.startsWith("blob:")) {
    voice = voicePlayer.src;
  } else if (editingIndex !== null && entries[editingIndex].voice) {
    voice = entries[editingIndex].voice;
  }
  let date = (editingIndex!=null && entries[editingIndex].date)
      ? entries[editingIndex].date : dateStr;

  const entry = { photo, text, sticker, date, voice };
  if (editingIndex != null) entries[editingIndex] = entry;
  else entries.unshift(entry);
  localStorage.setItem("diaryEntries", JSON.stringify(entries));
  modal.classList.add("hidden");
  renderWall();
  confetti();
};

deleteBtn.onclick = () => {
  if (editingIndex != null) {
    entries.splice(editingIndex, 1);
    localStorage.setItem("diaryEntries", JSON.stringify(entries));
    editingIndex = null;
    modal.classList.add("hidden");
    renderWall();
  }
};

closeBtn.onclick = () => {
  modal.classList.add("hidden");
  resetVoiceBlock();
};

document.addEventListener('keydown', (e)=>{
  if (!modal.classList.contains('hidden') && e.key==='Escape') {
    modal.classList.add('hidden');
    resetVoiceBlock();
  }
});

function confetti() {
  for (let i=0; i<15; i++) {
    let div = document.createElement("div");
    div.style.position = "absolute";
    div.style.left = (window.innerWidth/2 + Math.random()*120-60) + "px";
    div.style.top = (window.scrollY+90 + Math.random()*30) + "px";
    div.style.width = div.style.height = (12+Math.random()*11) + "px";
    div.style.background = ["#ffd5ea","#b8dedc","#e5d6fc","#ffdfb0","#a6e7c3"][Math.floor(Math.random()*5)];
    div.style.opacity = 0.72;
    div.style.borderRadius = Math.random()<0.56?"50%":"2px";
    div.style.zIndex = 2100;
    div.style.transition = "all 1.2s cubic-bezier(.27,.86,.76,.19)";
    document.body.appendChild(div);
    setTimeout(_=>{
      div.style.transform = `translate(${(i%2==0?1:-1)*Math.random()*110}px, 180px) rotate(${Math.random()*380-180}deg)`;
      div.style.opacity = "0";
    },30);
    setTimeout(()=>div.remove(),1200);
  }
}

// Initial render
window.addEventListener('DOMContentLoaded', () => {
  renderWall();
});
window.addEventListener('resize', renderWall);
