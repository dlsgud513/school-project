// ==========================================
// DOM 요소 참조
// ==========================================
const fileInput = document.getElementById("fileInput");
const chapterSelect = document.getElementById("chapterSelect");
const reader = document.getElementById("reader");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const playToggleBtn = document.getElementById("playToggleBtn");
const editBlockBtn = document.getElementById("editBlockBtn");
const ttsAudio = document.getElementById("ttsAudio");

// 설정 모달
const settingsBtn = document.getElementById("settingsBtn");
const settingsModal = document.getElementById("settingsModal");
const closeModalBtn = document.getElementById("closeModalBtn");
const tabBtns = document.querySelectorAll(".tab-btn");
const savedBookList = document.getElementById("savedBookList");

const ttsModeSelect = document.getElementById("ttsModeSelect");
const apiConfigBox = document.getElementById("apiConfigBox");
const ttsEndpointInput = document.getElementById("ttsEndpointInput");
const ttsApiKeyInput = document.getElementById("ttsApiKeyInput");
const defaultNarrationProfile = document.getElementById("defaultNarrationProfile");
const defaultSpeechProfile = document.getElementById("defaultSpeechProfile");
const defaultThoughtProfile = document.getElementById("defaultThoughtProfile");
const aiBaseUrlInput = document.getElementById("aiBaseUrlInput");
const aiApiKeyInput = document.getElementById("aiApiKeyInput");
const aiModelInput = document.getElementById("aiModelInput");
const ttsRateInput = document.getElementById("ttsRateInput");
const rateValue = document.getElementById("rateValue");
const emotionStrengthInput = document.getElementById("emotionStrengthInput");
const emotionValue = document.getElementById("emotionValue");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");

// 발음 사전 UI
const dictSrcInput = document.getElementById("dictSrcInput");
const dictDstInput = document.getElementById("dictDstInput");
const addDictBtn = document.getElementById("addDictBtn");
const dictList = document.getElementById("dictList");
const exportBackupBtn = document.getElementById("exportBackupBtn");
const importBackupInput = document.getElementById("importBackupInput");

// 화자·감정 편집 & AI 분석 모달
const blockModal = document.getElementById("blockModal");
const closeBlockModalBtn = document.getElementById("closeBlockModalBtn");
const blockPreviewText = document.getElementById("blockPreviewText");
const blockSpeakerInput = document.getElementById("blockSpeakerInput");
const blockProfileSelect = document.getElementById("blockProfileSelect");
const blockMoodSelect = document.getElementById("blockMoodSelect");
const applyToSpeakerCheckbox = document.getElementById("applyToSpeakerCheckbox");
const saveBlockEditBtn = document.getElementById("saveBlockEditBtn");
const runAiAnalyzeBtn = document.getElementById("runAiAnalyzeBtn");

// ==========================================
// 상수 및 상태
// ==========================================
const DB_NAME = "NovelBubbleReaderDB";
const DB_VERSION = 2;
const PREFETCH_AHEAD = 2;
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

const THOUGHT_HINTS = ["생각했다", "떠올렸다", "깨달았다", "속으로", "혼잣말", "중얼거렸다", "판단했다"];
const DOUBLE_QUOTE_RE = /[“"]([^”"]+)[”"]/g;
const SINGLE_QUOTE_RE = /[‘']([^’']+)[’']/g;
const CHAPTER_HEADING_RE = /^(?:제\s*\d+\s*[화장편부권]|\d+\s*[화장편]|chapter\s*\d+|프롤로그|에필로그)/i;
const SPEAKER_CUE_RE =
  /([가-힣]{2,4})(?:이|가|은|는)\s*(?:말했다|물었다|외쳤다|속삭였다|대답했다|웃었다|중얼거렸다|내뱉었다|소리쳤다|답했다|불렀다|읊조렸다)/;
const SPEAKER_STOPWORDS = new Set(["그는", "그녀", "누군가", "상대", "자신", "모두", "사람", "남자", "여자", "아이", "목소리", "그것"]);

const PROFILE_LABELS = {
  narrator: "내레이터",
  male_a: "남A",
  male_b: "남B",
  male_c: "남C",
  female_a: "여A",
  female_b: "여B",
};

const MOOD_LABELS = {
  neutral: "",
  thought: "",
  tense: "긴박",
  angry: "분노",
  whisper: "속삭임",
  sad: "슬픔",
  cold: "냉소",
};

const DEFAULT_PRON_DICT = {
  "SS급": "에스에스급",
  "S급": "에스급",
  "A급": "에이급",
  "HP": "에이치피",
  "MP": "엠피",
  "Lv.": "레벨 ",
  "NPC": "엔피씨",
  "ㅋㅋㅋ": "크크크",
};

let db = null;
let currentBook = null;
let currentIndex = 0;
let currentBlocks = []; // [{ index, type, text, speaker, profile, mood, el, captionEl }]
let chapterAnnotations = {}; // { [blockIndex]: { speaker, profile, mood } }
let activeBlockIndex = 0;

let isPlaying = false;
let isPrimingAudio = false;
let playSessionId = 0;
const audioBlobCache = new Map();

let ttsConfig = loadTtsConfig();
let pronDict = loadPronDict();
let speakerVoiceMaps = loadSpeakerVoiceMaps(); // { [bookId]: { [speakerName]: profile } }

function loadTtsConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem("ttsConfig") || "{}");
    return {
      mode: saved.mode || "api",
      endpoint: saved.endpoint || "http://127.0.0.1:8000/tts",
      apiKey: saved.apiKey || "",
      aiBaseUrl: saved.aiBaseUrl || "https://api.anthropic.com",
      aiApiKey: saved.aiApiKey || "",
      aiModel: saved.aiModel || "claude-3-5-haiku-latest",
      defaultProfiles: {
        narration: saved.defaultProfiles?.narration || "narrator",
        speech: saved.defaultProfiles?.speech || "female_a",
        thought: saved.defaultProfiles?.thought || "male_a",
      },
      rate: Number(saved.rate) || 1.0,
      emotionStrength: saved.emotionStrength !== undefined ? Number(saved.emotionStrength) : 1.0,
    };
  } catch {
    return {
      mode: "api",
      endpoint: "http://127.0.0.1:8000/tts",
      apiKey: "",
      aiBaseUrl: "https://api.anthropic.com",
      aiApiKey: "",
      aiModel: "claude-3-5-haiku-latest",
      defaultProfiles: { narration: "narrator", speech: "female_a", thought: "male_a" },
      rate: 1.0,
      emotionStrength: 1.0,
    };
  }
}

function loadPronDict() {
  try {
    const raw = localStorage.getItem("globalPronDict");
    return raw ? JSON.parse(raw) : { ...DEFAULT_PRON_DICT };
  } catch {
    return { ...DEFAULT_PRON_DICT };
  }
}

function savePronDict() {
  localStorage.setItem("globalPronDict", JSON.stringify(pronDict));
  clearAudioCache();
}

function loadSpeakerVoiceMaps() {
  try {
    return JSON.parse(localStorage.getItem("speakerVoiceMaps") || "{}");
  } catch {
    return {};
  }
}

function saveSpeakerVoiceMaps() {
  localStorage.setItem("speakerVoiceMaps", JSON.stringify(speakerVoiceMaps));
}

function getBookSpeakerMap(bookId) {
  if (!speakerVoiceMaps[bookId]) speakerVoiceMaps[bookId] = {};
  return speakerVoiceMaps[bookId];
}

// ==========================================
// 1. IndexedDB 래퍼 (books / chapters / annotations)
// ==========================================
function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains("books")) {
        database.createObjectStore("books", { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains("chapters")) {
        const chStore = database.createObjectStore("chapters", { keyPath: "key" });
        chStore.createIndex("by_book", "bookId", { unique: false });
      }
      if (!database.objectStoreNames.contains("annotations")) {
        const annStore = database.createObjectStore("annotations", { keyPath: "key" });
        annStore.createIndex("by_book", "bookId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function saveBookToDB(bookMeta, chaptersList) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["books", "chapters"], "readwrite");
    tx.objectStore("books").put(bookMeta);
    const chapterStore = tx.objectStore("chapters");
    chaptersList.forEach((ch, idx) => {
      chapterStore.put({
        key: `${bookMeta.id}::${idx}`,
        bookId: bookMeta.id,
        index: idx,
        title: ch.title,
        paragraphs: ch.paragraphs,
      });
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function updateBookProgressInDB(bookMeta) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("books", "readwrite");
    tx.objectStore("books").put(bookMeta);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function getAllBooksFromDB() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("books", "readonly");
    const req = tx.objectStore("books").getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

function getBookFromDB(bookId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("books", "readonly");
    const req = tx.objectStore("books").get(bookId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

function getChapterFromDB(bookId, index) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("chapters", "readonly");
    const req = tx.objectStore("chapters").get(`${bookId}::${index}`);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

function getAnnotationsFromDB(bookId, index) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("annotations", "readonly");
    const req = tx.objectStore("annotations").get(`${bookId}::${index}`);
    req.onsuccess = () => resolve(req.result?.map || {});
    req.onerror = () => reject(req.error);
  });
}

function saveAnnotationsToDB(bookId, index, map) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("annotations", "readwrite");
    tx.objectStore("annotations").put({
      key: `${bookId}::${index}`,
      bookId,
      index,
      map,
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function deleteBookFromDB(bookId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["books", "chapters", "annotations"], "readwrite");
    tx.objectStore("books").delete(bookId);
    ["chapters", "annotations"].forEach((storeName) => {
      const idx = tx.objectStore(storeName).index("by_book");
      const req = idx.openCursor(IDBKeyRange.only(bookId));
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ==========================================
// 2. EPUB / TXT 파싱 및 로컬 규칙 기반 1차 화자·감정 추론
// ==========================================
async function parseTxt(file) {
  const text = await file.text();
  const lines = text.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);

  const result = [];
  let current = { title: "1화", paragraphs: [] };

  for (const line of lines) {
    if (CHAPTER_HEADING_RE.test(line) && line.length < 40) {
      if (current.paragraphs.length > 0) result.push(current);
      current = { title: line, paragraphs: [] };
    } else {
      current.paragraphs.push(line);
    }
  }
  if (current.paragraphs.length > 0) result.push(current);

  if (result.length === 1 && result[0].paragraphs.length > 150) {
    const chunked = [];
    const all = result[0].paragraphs;
    const chunkSize = 120;
    for (let i = 0; i < all.length; i += chunkSize) {
      chunked.push({
        title: `구간 ${Math.floor(i / chunkSize) + 1}`,
        paragraphs: all.slice(i, i + chunkSize),
      });
    }
    return chunked;
  }
  return result;
}

async function parseEpub(file) {
  const zip = await JSZip.loadAsync(file);
  const parser = new DOMParser();

  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (!containerXml) throw new Error("유효한 EPUB 구조가 아닙니다.");

  const containerDoc = parser.parseFromString(containerXml, "application/xml");
  const opfPath = containerDoc.querySelector("rootfile")?.getAttribute("full-path");
  if (!opfPath) throw new Error("OPF 경로를 찾을 수 없습니다.");

  const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const opfXml = await zip.file(opfPath)?.async("string");
  const opfDoc = parser.parseFromString(opfXml, "application/xml");

  const manifest = {};
  opfDoc.querySelectorAll("manifest > item").forEach((item) => {
    manifest[item.getAttribute("id")] = item.getAttribute("href");
  });

  const spineIds = Array.from(opfDoc.querySelectorAll("spine > itemref")).map((ref) =>
    ref.getAttribute("idref")
  );

  const result = [];
  for (let i = 0; i < spineIds.length; i++) {
    const href = manifest[spineIds[i]];
    if (!href) continue;
    const fullPath = decodeURIComponent(baseDir + href);
    const htmlStr = await zip.file(fullPath)?.async("string");
    if (!htmlStr) continue;

    const htmlDoc = parser.parseFromString(htmlStr, "text/html");
    const title = htmlDoc.querySelector("h1, h2, h3, title")?.textContent?.trim() || `챕터 ${result.length + 1}`;
    const paragraphs = Array.from(htmlDoc.querySelectorAll("p, div"))
      .filter((el) => el.children.length === 0)
      .map((el) => el.textContent.trim())
      .filter(Boolean);

    if (paragraphs.length > 0) result.push({ title, paragraphs });
  }
  return result;
}

function classifyParagraph(paragraph) {
  const blocks = [];
  const doubleMatches = [...paragraph.matchAll(DOUBLE_QUOTE_RE)];

  if (doubleMatches.length > 0) {
    let cursor = 0;
    for (const m of doubleMatches) {
      const before = paragraph.slice(cursor, m.index).trim();
      if (before) blocks.push({ type: "narration", text: before });
      blocks.push({ type: "speech", text: m[0].trim() });
      cursor = m.index + m[0].length;
    }
    const after = paragraph.slice(cursor).trim();
    if (after) blocks.push({ type: "narration", text: after });
    return blocks;
  }

  const singleMatches = [...paragraph.matchAll(SINGLE_QUOTE_RE)];
  const hasThoughtHint = THOUGHT_HINTS.some((hint) => paragraph.includes(hint));

  if (singleMatches.length > 0 && (hasThoughtHint || paragraph.startsWith("‘") || paragraph.startsWith("'"))) {
    let cursor = 0;
    for (const m of singleMatches) {
      const before = paragraph.slice(cursor, m.index).trim();
      if (before) blocks.push({ type: "narration", text: before });
      blocks.push({ type: "thought", text: m[0].trim() });
      cursor = m.index + m[0].length;
    }
    const after = paragraph.slice(cursor).trim();
    if (after) blocks.push({ type: "narration", text: after });
    return blocks;
  }

  blocks.push({ type: "narration", text: paragraph });
  return blocks;
}

function detectLocalMood(text, type, prevText, nextText) {
  if (type === "narration") return "neutral";
  const ctx = `${text} ${prevText || ""} ${nextText || ""}`;

  if (/속삭|귓속말|낮게\s*말|작게\s*중얼|쉿/.test(ctx)) return "whisper";
  if (/닥쳐|감히|빌어먹|꺼져|고함|소리쳤|노려보며|분노/.test(ctx)) return "angry";
  if (/피해|조심|검을|공격|돌진|위험|도망|살기|비명|\?!|!!/.test(ctx)) return "tense";
  if (/눈물|울먹|흐느|미안해|죽지\s*마|슬프/.test(ctx)) return "sad";
  if (/비웃|냉소|차가운\s*목소리|하찮|어리석/.test(ctx)) return "cold";
  if (type === "thought") return "thought";
  return "neutral";
}

function detectLocalSpeaker(type, prevText, nextText) {
  if (type === "narration") return "";
  for (const snippet of [nextText, prevText]) {
    if (!snippet) continue;
    const m = snippet.match(SPEAKER_CUE_RE);
    if (m && !SPEAKER_STOPWORDS.has(m[1])) {
      return m[1];
    }
  }
  return "";
}

// ==========================================
// 3. 책 열기, 챕터 렌더링, 블록 시각 갱신
// ==========================================
function buildChapterSelect(chapterTitles) {
  chapterSelect.innerHTML = "";
  chapterTitles.forEach((title, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = `${idx + 1}. ${title}`;
    chapterSelect.appendChild(opt);
  });
  chapterSelect.disabled = false;
}

async function openSavedBook(bookMeta) {
  stopTts();
  currentBook = bookMeta;
  localStorage.setItem("lastBookId", bookMeta.id);
  buildChapterSelect(bookMeta.chapterTitles);
  await renderChapter(bookMeta.lastChapterIndex || 0, bookMeta.lastBlockIndex || 0);
}

function updateBlockVisual(block) {
  const baseClass =
    block.type === "speech" ? "bubble-speech" : block.type === "thought" ? "bubble-thought" : "narration";
  const moodClass = block.mood && block.mood !== "neutral" && block.mood !== "thought" ? `mood-${block.mood}` : "";
  const activeClass = block.index === activeBlockIndex ? "active" : "";

  block.el.className = `block ${baseClass} ${moodClass} ${activeClass}`.trim();

  if (block.captionEl) {
    const parts = [];
    if (block.speaker) parts.push(escapeHtml(block.speaker));
    if (block.profile && PROFILE_LABELS[block.profile]) {
      parts.push(block.speaker ? `(${PROFILE_LABELS[block.profile]})` : PROFILE_LABELS[block.profile]);
    }
    const moodLabel = MOOD_LABELS[block.mood] || "";
    if (moodLabel) parts.push(`· ${moodLabel}`);

    if (parts.length > 0 && block.type !== "narration") {
      const dotClass = moodLabel ? `mood-dot mood-dot-${block.mood}` : "mood-dot";
      block.captionEl.innerHTML = `<span class="${dotClass}"></span><span>${parts.join(" ")}</span>`;
      block.captionEl.style.display = "inline-flex";
    } else {
      block.captionEl.style.display = "none";
    }
  }
}

async function renderChapter(index, targetBlockIndex = 0, keepPlaying = false) {
  if (!currentBook) return;
  if (!keepPlaying) stopTts();
  clearAudioCache();

  const chapter = await getChapterFromDB(currentBook.id, index);
  if (!chapter) {
    reader.innerHTML = `<p class="empty-guide">챕터 데이터를 불러오지 못했습니다.</p>`;
    return;
  }

  chapterAnnotations = await getAnnotationsFromDB(currentBook.id, index);
  const bookSpeakerMap = getBookSpeakerMap(currentBook.id);

  currentIndex = index;
  chapterSelect.value = index;
  prevBtn.disabled = index <= 0;
  nextBtn.disabled = index >= currentBook.chapterCount - 1;
  playToggleBtn.disabled = false;
  editBlockBtn.disabled = false;

  currentBook.lastChapterIndex = index;
  currentBook.lastBlockIndex = targetBlockIndex;
  currentBook.updatedAt = Date.now();
  updateBookProgressInDB(currentBook).catch(() => {});

  const rawBlocks = [];
  chapter.paragraphs.forEach((p) => {
    classifyParagraph(p).forEach((b) => rawBlocks.push(b));
  });

  const frag = document.createDocumentFragment();
  currentBlocks = [];

  rawBlocks.forEach((b, idx) => {
    const prevText = rawBlocks[idx - 1]?.type === "narration" ? rawBlocks[idx - 1].text : "";
    const nextText = rawBlocks[idx + 1]?.type === "narration" ? rawBlocks[idx + 1].text : "";

    const savedAnn = chapterAnnotations[idx] || {};
    const speaker = savedAnn.speaker !== undefined ? savedAnn.speaker : detectLocalSpeaker(b.type, prevText, nextText);
    const mappedProfile = speaker && bookSpeakerMap[speaker] ? bookSpeakerMap[speaker] : "";
    const profile = savedAnn.profile || mappedProfile || "";
    const mood = savedAnn.mood || detectLocalMood(b.text, b.type, prevText, nextText);

    const row = document.createElement("div");
    row.className = "block-row";

    const captionEl = document.createElement("div");
    captionEl.className = "speaker-caption";
    captionEl.addEventListener("click", (e) => {
      e.stopPropagation();
      setActiveBlock(idx, false);
      openBlockEditModal(idx);
    });

    const el = document.createElement("div");
    el.textContent = b.text;
    el.addEventListener("click", () => {
      setActiveBlock(idx, false);
      if (isPlaying) startPlaybackFrom(idx);
    });

    row.appendChild(captionEl);
    row.appendChild(el);
    frag.appendChild(row);

    const blockObj = { index: idx, type: b.type, text: b.text, speaker, profile, mood, el, captionEl };
    updateBlockVisual(blockObj);
    currentBlocks.push(blockObj);
  });

  reader.innerHTML = "";
  reader.appendChild(frag);

  const safeTarget = Math.min(targetBlockIndex, Math.max(0, currentBlocks.length - 1));
  if (currentBlocks.length > 0) {
    setActiveBlock(safeTarget, targetBlockIndex > 0);
  }
  if (targetBlockIndex === 0) {
    window.scrollTo({ top: 0, behavior: "instant" });
  }
}

function setActiveBlock(blockIndex, shouldScroll = true) {
  if (!currentBlocks[blockIndex]) return;
  const prevIdx = activeBlockIndex;
  activeBlockIndex = blockIndex;

  if (currentBlocks[prevIdx]) updateBlockVisual(currentBlocks[prevIdx]);
  const target = currentBlocks[blockIndex];
  updateBlockVisual(target);

  if (shouldScroll) {
    target.el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (currentBook) {
    currentBook.lastBlockIndex = blockIndex;
    currentBook.updatedAt = Date.now();
    updateBookProgressInDB(currentBook).catch(() => {});
  }
}

// ==========================================
// 4. TTS 연속 재생 큐 + 발음 사전 적용
// ==========================================
function clearAudioCache() {
  for (const entry of audioBlobCache.values()) {
    if (entry.url) URL.revokeObjectURL(entry.url);
  }
  audioBlobCache.clear();
}

function invalidateBlockAudio(blockIndex) {
  const entry = audioBlobCache.get(blockIndex);
  if (entry?.url) URL.revokeObjectURL(entry.url);
  audioBlobCache.delete(blockIndex);
}

function cleanupOldCache(currentBlockIdx) {
  for (const [idx, entry] of audioBlobCache.entries()) {
    if (idx < currentBlockIdx - 1) {
      if (entry.url) URL.revokeObjectURL(entry.url);
      audioBlobCache.delete(idx);
    }
  }
}

function primeAudioForIOS() {
  if (ttsConfig.mode !== "api") return;
  isPrimingAudio = true;
  ttsAudio.src = SILENT_WAV_DATA_URI;
  const p = ttsAudio.play();
  if (p) {
    p.then(() => {
      ttsAudio.pause();
      isPrimingAudio = false;
    }).catch(() => {
      isPrimingAudio = false;
    });
  } else {
    isPrimingAudio = false;
  }
}

function applyPronDictLocal(text) {
  let out = text;
  const keys = Object.keys(pronDict).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (k) out = out.split(k).join(pronDict[k]);
  }
  return out;
}

function cleanTextForSpeech(text) {
  return applyPronDictLocal(text.replace(/[“”"‘’']/g, "").trim());
}

function resolveProfileForBlock(block) {
  if (block.profile) return block.profile;
  return ttsConfig.defaultProfiles[block.type] || "narrator";
}

async function fetchTtsAudioUrl(block) {
  const spokenText = cleanTextForSpeech(block.text);
  if (!spokenText) return null;

  const headers = { "Content-Type": "application/json" };
  if (ttsConfig.apiKey) headers["Authorization"] = `Bearer ${ttsConfig.apiKey}`;

  const res = await fetch(ttsConfig.endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      input: spokenText,
      speed: ttsConfig.rate || 1.0,
      block_type: block.type,
      speaker_profile: resolveProfileForBlock(block),
      mood: block.mood || "neutral",
      emotion_strength: ttsConfig.emotionStrength,
      pron_dict: pronDict,
    }),
  });

  if (!res.ok) throw new Error(`TTS API 오류 (${res.status})`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

function prefetchBlock(blockIndex, sessionId) {
  if (ttsConfig.mode !== "api") return null;
  if (blockIndex < 0 || blockIndex >= currentBlocks.length) return null;
  if (audioBlobCache.has(blockIndex)) return audioBlobCache.get(blockIndex).promise;

  const entry = { promise: null, url: null };
  entry.promise = fetchTtsAudioUrl(currentBlocks[blockIndex])
    .then((url) => {
      if (sessionId !== playSessionId) {
        if (url) URL.revokeObjectURL(url);
        return null;
      }
      entry.url = url;
      return url;
    })
    .catch((err) => {
      audioBlobCache.delete(blockIndex);
      throw err;
    });

  audioBlobCache.set(blockIndex, entry);
  return entry.promise;
}

function updateMediaSession() {
  if (!("mediaSession" in navigator) || !currentBook) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: currentBook.chapterTitles[currentIndex] || `챕터 ${currentIndex + 1}`,
    artist: currentBook.title,
    album: "말풍선 소설 뷰어",
  });
  navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
  navigator.mediaSession.setActionHandler("play", () => {
    if (!isPlaying) startPlaybackFrom(activeBlockIndex);
  });
  navigator.mediaSession.setActionHandler("pause", () => stopTts());
  navigator.mediaSession.setActionHandler("previoustrack", () => startPlaybackFrom(Math.max(0, activeBlockIndex - 1)));
  navigator.mediaSession.setActionHandler("nexttrack", () => {
    if (activeBlockIndex + 1 < currentBlocks.length) startPlaybackFrom(activeBlockIndex + 1);
  });
}

function stopTts() {
  playSessionId++;
  isPlaying = false;
  ttsAudio.pause();
  ttsAudio.removeAttribute("src");
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  playToggleBtn.textContent = "▶ 재생";
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
}

async function advanceToNextBlock(sessionId) {
  if (sessionId !== playSessionId || !isPlaying) return;
  const nextIdx = activeBlockIndex + 1;
  if (nextIdx < currentBlocks.length) {
    await playBlockAt(nextIdx, sessionId);
    return;
  }
  if (currentBook && currentIndex < currentBook.chapterCount - 1) {
    await renderChapter(currentIndex + 1, 0, true);
    if (sessionId === playSessionId && isPlaying && currentBlocks.length > 0) {
      await playBlockAt(0, sessionId);
    }
  } else {
    stopTts();
  }
}

async function playBlockAt(blockIndex, sessionId) {
  if (sessionId !== playSessionId || !isPlaying) return;
  if (!currentBlocks[blockIndex]) {
    stopTts();
    return;
  }

  setActiveBlock(blockIndex, true);
  updateMediaSession();

  if (ttsConfig.mode === "api") {
    try {
      const currentPromise = prefetchBlock(blockIndex, sessionId);
      for (let offset = 1; offset <= PREFETCH_AHEAD; offset++) {
        prefetchBlock(blockIndex + offset, sessionId);
      }
      cleanupOldCache(blockIndex);

      const audioUrl = await currentPromise;
      if (sessionId !== playSessionId || !isPlaying) return;
      if (!audioUrl) {
        await advanceToNextBlock(sessionId);
        return;
      }

      isPrimingAudio = false;
      ttsAudio.src = audioUrl;
      ttsAudio.playbackRate = 1.0;
      await ttsAudio.play();
    } catch (err) {
      if (sessionId === playSessionId) {
        alert(`TTS 재생 실패: ${err.message}`);
        stopTts();
      }
    }
    return;
  }

  if (!("speechSynthesis" in window)) {
    alert("이 브라우저는 기본 음성 합성을 지원하지 않습니다.");
    stopTts();
    return;
  }
  window.speechSynthesis.cancel();
  const block = currentBlocks[blockIndex];
  const spoken = cleanTextForSpeech(block.text);
  if (!spoken) {
    await advanceToNextBlock(sessionId);
    return;
  }
  const utter = new SpeechSynthesisUtterance(spoken);
  utter.lang = "ko-KR";
  const moodRate = block.mood === "tense" ? 0.12 : block.mood === "whisper" || block.mood === "sad" ? -0.1 : 0;
  utter.rate = Math.max(0.6, Math.min(1.8, (ttsConfig.rate || 1.0) + moodRate));
  utter.pitch = block.type === "speech" ? 1.08 : block.type === "thought" ? 0.92 : 1.0;
  utter.onend = () => advanceToNextBlock(sessionId);
  utter.onerror = () => {
    if (sessionId === playSessionId) stopTts();
  };
  window.speechSynthesis.speak(utter);
}

function startPlaybackFrom(blockIndex) {
  if (!currentBlocks.length) return;
  playSessionId++;
  const sessionId = playSessionId;
  isPlaying = true;
  playToggleBtn.textContent = "⏸ 정지";
  primeAudioForIOS();
  playBlockAt(blockIndex, sessionId);
}

ttsAudio.addEventListener("ended", () => {
  if (isPrimingAudio || !isPlaying) return;
  advanceToNextBlock(playSessionId);
});

// ==========================================
// 5. 화자·감정 수동 편집 & 클로드 호환 AI 1회 배치 분석
// ==========================================
function openBlockEditModal(blockIdx) {
  const block = currentBlocks[blockIdx];
  if (!block) return;
  blockPreviewText.textContent = block.text;
  blockSpeakerInput.value = block.speaker || "";
  blockProfileSelect.value = block.profile || "";
  blockMoodSelect.value = block.mood || "neutral";
  applyToSpeakerCheckbox.checked = true;
  blockModal.classList.remove("hidden");
}

saveBlockEditBtn.addEventListener("click", async () => {
  const block = currentBlocks[activeBlockIndex];
  if (!block || !currentBook) return;

  const newSpeaker = blockSpeakerInput.value.trim();
  const newProfile = blockProfileSelect.value;
  const newMood = blockMoodSelect.value;

  block.speaker = newSpeaker;
  block.profile = newProfile;
  block.mood = newMood;
  chapterAnnotations[block.index] = { speaker: newSpeaker, profile: newProfile, mood: newMood };
  updateBlockVisual(block);
  invalidateBlockAudio(block.index);

  if (newSpeaker && newProfile && applyToSpeakerCheckbox.checked) {
    const map = getBookSpeakerMap(currentBook.id);
    map[newSpeaker] = newProfile;
    saveSpeakerVoiceMaps();

    currentBlocks.forEach((b) => {
      if (b.speaker === newSpeaker) {
        b.profile = newProfile;
        chapterAnnotations[b.index] = { speaker: b.speaker, profile: newProfile, mood: b.mood };
        updateBlockVisual(b);
        invalidateBlockAudio(b.index);
      }
    });
  }

  await saveAnnotationsToDB(currentBook.id, currentIndex, chapterAnnotations);
  blockModal.classList.add("hidden");
});

runAiAnalyzeBtn.addEventListener("click", async () => {
  if (!currentBook || !currentBlocks.length) return;
  if (!ttsConfig.endpoint) {
    alert("설정 → TTS·AI 탭에서 서버 엔드포인트 주소를 먼저 입력해 주세요.");
    return;
  }

  const analyzeUrl = ttsConfig.endpoint.replace(/\/tts\/?$/, "/analyze");
  runAiAnalyzeBtn.disabled = true;
  runAiAnalyzeBtn.textContent = "분석 중... (최대 10~30초)";

  try {
    const headers = { "Content-Type": "application/json" };
    if (ttsConfig.apiKey) headers["Authorization"] = `Bearer ${ttsConfig.apiKey}`;

    const res = await fetch(analyzeUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        blocks: currentBlocks.map((b) => ({ index: b.index, type: b.type, text: b.text })),
        known_speakers: getBookSpeakerMap(currentBook.id),
        ai_base_url: ttsConfig.aiBaseUrl || undefined,
        ai_api_key: ttsConfig.aiApiKey || undefined,
        ai_model: ttsConfig.aiModel || undefined,
      }),
    });

    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`분석 실패 (${res.status}): ${msg.slice(0, 160)}`);
    }

    const data = await res.json();
    const items = data.items || [];
    const bookMap = getBookSpeakerMap(currentBook.id);

    items.forEach((item) => {
      const target = currentBlocks[item.index];
      if (!target) return;
      target.speaker = item.speaker || target.speaker;
      target.profile = item.profile || target.profile;
      target.mood = item.mood || target.mood;

      if (target.speaker && target.profile && !bookMap[target.speaker]) {
        bookMap[target.speaker] = target.profile;
      }
      chapterAnnotations[target.index] = {
        speaker: target.speaker,
        profile: target.profile,
        mood: target.mood,
      };
      updateBlockVisual(target);
      invalidateBlockAudio(target.index);
    });

    saveSpeakerVoiceMaps();
    await saveAnnotationsToDB(currentBook.id, currentIndex, chapterAnnotations);
    alert(`완료! ${items.length}개 대사·생각 블록의 화자와 감정을 저장했습니다.`);
    blockModal.classList.add("hidden");
  } catch (err) {
    alert(err.message);
  } finally {
    runAiAnalyzeBtn.disabled = false;
    runAiAnalyzeBtn.textContent = "✨ 현재 챕터 AI 화자·감정 분석";
  }
});

// ==========================================
// 6. 설정 모달, 서재, 발음 사전 UI
// ==========================================
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function syncSettingsUI() {
  ttsModeSelect.value = ttsConfig.mode;
  ttsEndpointInput.value = ttsConfig.endpoint;
  ttsApiKeyInput.value = ttsConfig.apiKey;
  defaultNarrationProfile.value = ttsConfig.defaultProfiles.narration;
  defaultSpeechProfile.value = ttsConfig.defaultProfiles.speech;
  defaultThoughtProfile.value = ttsConfig.defaultProfiles.thought;
  aiBaseUrlInput.value = ttsConfig.aiBaseUrl;
  aiApiKeyInput.value = ttsConfig.aiApiKey;
  aiModelInput.value = ttsConfig.aiModel;
  ttsRateInput.value = ttsConfig.rate;
  rateValue.textContent = Number(ttsConfig.rate).toFixed(2);
  emotionStrengthInput.value = ttsConfig.emotionStrength;
  emotionValue.textContent = Number(ttsConfig.emotionStrength).toFixed(2);
  apiConfigBox.style.display = ttsConfig.mode === "api" ? "block" : "none";
}

function renderDictList() {
  const entries = Object.entries(pronDict);
  if (!entries.length) {
    dictList.innerHTML = "등록된 발음 규칙이 없습니다.";
    return;
  }
  dictList.innerHTML = "";
  entries.forEach(([src, dst]) => {
    const row = document.createElement("div");
    row.className = "dict-item";
    row.innerHTML = `<div class="dict-pair"><strong>${escapeHtml(src)}</strong><span class="dict-arrow">→</span>${escapeHtml(dst)}</div>`;

    const delBtn = document.createElement("button");
    delBtn.className = "btn danger-btn";
    delBtn.textContent = "삭제";
    delBtn.addEventListener("click", () => {
      delete pronDict[src];
      savePronDict();
      renderDictList();
    });

    row.appendChild(delBtn);
    dictList.appendChild(row);
  });
}

async function renderSavedBooks() {
  const books = await getAllBooksFromDB();
  if (!books.length) {
    savedBookList.innerHTML = "저장된 소설이 없습니다.";
    return;
  }
  savedBookList.innerHTML = "";
  books.forEach((book) => {
    const item = document.createElement("div");
    item.className = "book-item";

    const info = document.createElement("div");
    info.className = "book-item-info";
    info.innerHTML = `
      <div class="book-item-title">${escapeHtml(book.title)}</div>
      <div class="book-item-meta">${(book.lastChapterIndex || 0) + 1} / ${book.chapterCount}화</div>
    `;
    info.addEventListener("click", async () => {
      settingsModal.classList.add("hidden");
      await openSavedBook(book);
    });

    const delBtn = document.createElement("button");
    delBtn.className = "btn danger-btn";
    delBtn.textContent = "삭제";
    delBtn.addEventListener("click", async () => {
      await deleteBookFromDB(book.id);
      if (currentBook?.id === book.id) {
        stopTts();
        currentBook = null;
        localStorage.removeItem("lastBookId");
        reader.innerHTML = `<p class="empty-guide">소설이 삭제되었습니다. 새 파일을 열어주세요.</p>`;
        chapterSelect.innerHTML = "<option>파일을 열어주세요</option>";
        chapterSelect.disabled = true;
        playToggleBtn.disabled = true;
        editBlockBtn.disabled = true;
      }
      renderSavedBooks();
    });

    item.appendChild(info);
    item.appendChild(delBtn);
    savedBookList.appendChild(item);
  });
}

// ==========================================
// 7. 이벤트 연결 및 앱 초기화
// ==========================================
fileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  stopTts();
  reader.innerHTML = `<p class="empty-guide">파일 분석 및 IndexedDB 저장 중...</p>`;

  try {
    const parsedChapters = file.name.toLowerCase().endsWith(".epub")
      ? await parseEpub(file)
      : await parseTxt(file);

    if (!parsedChapters.length) throw new Error("읽을 수 있는 본문을 찾지 못했습니다.");

    const bookId = `${file.name}_${file.size}`;
    const existing = await getBookFromDB(bookId);
    const bookMeta = {
      id: bookId,
      title: file.name.replace(/\.(epub|txt)$/i, ""),
      chapterTitles: parsedChapters.map((c) => c.title),
      chapterCount: parsedChapters.length,
      lastChapterIndex: existing?.lastChapterIndex || 0,
      lastBlockIndex: existing?.lastBlockIndex || 0,
      updatedAt: Date.now(),
    };

    await saveBookToDB(bookMeta, parsedChapters);
    await openSavedBook(bookMeta);
  } catch (err) {
    reader.innerHTML = `<p class="empty-guide">오류: ${err.message}</p>`;
  } finally {
    fileInput.value = "";
  }
});

chapterSelect.addEventListener("change", (e) => renderChapter(Number(e.target.value), 0));
prevBtn.addEventListener("click", () => { if (currentIndex > 0) renderChapter(currentIndex - 1, 0); });
nextBtn.addEventListener("click", () => {
  if (currentBook && currentIndex < currentBook.chapterCount - 1) renderChapter(currentIndex + 1, 0);
});

playToggleBtn.addEventListener("click", () => {
  if (isPlaying) stopTts();
  else startPlaybackFrom(activeBlockIndex);
});

editBlockBtn.addEventListener("click", () => openBlockEditModal(activeBlockIndex));
closeBlockModalBtn.addEventListener("click", () => blockModal.classList.add("hidden"));

settingsBtn.addEventListener("click", async () => {
  syncSettingsUI();
  renderDictList();
  await renderSavedBooks();
  settingsModal.classList.remove("hidden");
});
closeModalBtn.addEventListener("click", () => settingsModal.classList.add("hidden"));

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    document.getElementById(`tab-${btn.dataset.tab}`)?.classList.remove("hidden");
  });
});

ttsModeSelect.addEventListener("change", () => {
  apiConfigBox.style.display = ttsModeSelect.value === "api" ? "block" : "none";
});
ttsRateInput.addEventListener("input", () => {
  rateValue.textContent = Number(ttsRateInput.value).toFixed(2);
});
emotionStrengthInput.addEventListener("input", () => {
  emotionValue.textContent = Number(emotionStrengthInput.value).toFixed(2);
});

saveSettingsBtn.addEventListener("click", () => {
  ttsConfig = {
    mode: ttsModeSelect.value,
    endpoint: ttsEndpointInput.value.trim(),
    apiKey: ttsApiKeyInput.value.trim(),
    aiBaseUrl: aiBaseUrlInput.value.trim() || "https://api.anthropic.com",
    aiApiKey: aiApiKeyInput.value.trim(),
    aiModel: aiModelInput.value.trim() || "claude-3-5-haiku-latest",
    defaultProfiles: {
      narration: defaultNarrationProfile.value,
      speech: defaultSpeechProfile.value,
      thought: defaultThoughtProfile.value,
    },
    rate: Number(ttsRateInput.value) || 1.0,
    emotionStrength: Number(emotionStrengthInput.value),
  };
  localStorage.setItem("ttsConfig", JSON.stringify(ttsConfig));
  clearAudioCache();
  settingsModal.classList.add("hidden");
});

addDictBtn.addEventListener("click", () => {
  const src = dictSrcInput.value.trim();
  const dst = dictDstInput.value.trim();
  if (!src || !dst) return;
  pronDict[src] = dst;
  savePronDict();
  dictSrcInput.value = "";
  dictDstInput.value = "";
  renderDictList();
});

exportBackupBtn.addEventListener("click", () => {
  const payload = JSON.stringify({ pronDict, speakerVoiceMaps }, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "novel_viewer_backup.json";
  a.click();
  URL.revokeObjectURL(url);
});

importBackupInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed.pronDict) {
      pronDict = { ...pronDict, ...parsed.pronDict };
      savePronDict();
    }
    if (parsed.speakerVoiceMaps) {
      speakerVoiceMaps = { ...speakerVoiceMaps, ...parsed.speakerVoiceMaps };
      saveSpeakerVoiceMaps();
    }
    renderDictList();
    alert("발음 사전과 화자 프로필을 복원했습니다.");
  } catch {
    alert("백업 JSON 파일 형식이 올바르지 않습니다.");
  } finally {
    importBackupInput.value = "";
  }
});

(async function initApp() {
  try {
    db = await openDatabase();
    syncSettingsUI();
    const lastBookId = localStorage.getItem("lastBookId");
    if (lastBookId) {
      const saved = await getBookFromDB(lastBookId);
      if (saved) await openSavedBook(saved);
    }
  } catch (err) {
    console.error("초기화 오류:", err);
  }
})();
