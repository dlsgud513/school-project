const fileInput = document.getElementById("fileInput");
const chapterSelect = document.getElementById("chapterSelect");
const reader = document.getElementById("reader");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const statusText = document.getElementById("statusText");

let chapters = []; // [{ title: string, paragraphs: string[] }]
let currentIndex = 0;

const THOUGHT_HINTS = ["생각했다", "떠올렸다", "깨달았다", "속으로", "혼잣말", "중얼거렸다", "판단했다"];
const DOUBLE_QUOTE_RE = /[“"]([^”"]+)[”"]/g;
const SINGLE_QUOTE_RE = /[‘']([^’']+)[’']/g;
const CHAPTER_HEADING_RE = /^(?:제\s*\d+\s*[화장편부권]|\d+\s*[화장편]|chapter\s*\d+|프롤로그|에필로그)/i;

fileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  reader.innerHTML = `<p class="empty-guide">파일을 분석하는 중...</p>`;

  try {
    if (file.name.toLowerCase().endsWith(".epub")) {
      chapters = await parseEpub(file);
    } else {
      chapters = await parseTxt(file);
    }

    if (!chapters.length) {
      throw new Error("읽을 수 있는 본문을 찾지 못했습니다.");
    }

    buildChapterSelect();
    renderChapter(0);
  } catch (err) {
    reader.innerHTML = `<p class="empty-guide">오류: ${err.message}</p>`;
  }
});

// 1. TXT 파싱 및 챕터 분할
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

  // 챕터 구분자가 없는 통파일이면 120문단씩 강제 분할 (iOS 메모리 보호)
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

// 2. EPUB 파싱 (JSZip으로 spine 순서대로 챕터 추출)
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

    if (paragraphs.length > 0) {
      result.push({ title, paragraphs });
    }
  }
  return result;
}

// 3. 대화 / 생각 / 지문 분류기
function classifyParagraph(paragraph) {
  const blocks = [];
  const doubleMatches = [...paragraph.matchAll(DOUBLE_QUOTE_RE)];

  if (doubleMatches.length > 0) {
    let cursor = 0;
    for (const m of doubleMatches) {
      const before = paragraph.slice(cursor, m.index).trim();
      if (before) blocks.push({ type: "narration", text: before });
      const spoken = m[1].trim();
      if (spoken) blocks.push({ type: "speech", text: spoken });
      cursor = m.index + m[0].length;
    }
    const after = paragraph.slice(cursor).trim();
    if (after) blocks.push({ type: "narration", text: after });
    return blocks;
  }

  const hasThoughtHint = THOUGHT_HINTS.some((hint) => paragraph.includes(hint));
  if (hasThoughtHint) {
    const singleMatches = [...paragraph.matchAll(SINGLE_QUOTE_RE)];
    if (singleMatches.length > 0) {
      const longest = singleMatches.reduce((a, b) => (a[1].length >= b[1].length ? a : b));
      blocks.push({ type: "thought", text: longest[1].trim() });
      return blocks;
    }
    blocks.push({ type: "thought", text: paragraph });
    return blocks;
  }

  blocks.push({ type: "narration", text: paragraph });
  return blocks;
}

// 4. 화면 렌더링 및 챕터 이동
function buildChapterSelect() {
  chapterSelect.innerHTML = "";
  chapters.forEach((ch, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = `${idx + 1}. ${ch.title}`;
    chapterSelect.appendChild(opt);
  });
  chapterSelect.disabled = false;
}

function renderChapter(index) {
  currentIndex = index;
  chapterSelect.value = index;
  prevBtn.disabled = index <= 0;
  nextBtn.disabled = index >= chapters.length - 1;
  statusText.textContent = `${index + 1} / ${chapters.length}`;

  const frag = document.createDocumentFragment();
  const chapter = chapters[index];

  chapter.paragraphs.forEach((p) => {
    const blocks = classifyParagraph(p);
    blocks.forEach((b) => {
      const el = document.createElement("div");
      el.className = `block ${
        b.type === "speech" ? "bubble-speech" : b.type === "thought" ? "bubble-thought" : "narration"
      }`;

      if (b.type === "thought") {
        el.innerHTML = `<div class="badge">💭 생각</div><div>${escapeHtml(b.text)}</div>`;
      } else {
        el.textContent = b.text;
      }

      el.addEventListener("click", () => {
        document.querySelectorAll(".block.active").forEach((n) => n.classList.remove("active"));
        el.classList.add("active");
      });

      frag.appendChild(el);
    });
  });

  reader.innerHTML = "";
  reader.appendChild(frag);
  window.scrollTo({ top: 0, behavior: "instant" });
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

chapterSelect.addEventListener("change", (e) => renderChapter(Number(e.target.value)));
prevBtn.addEventListener("click", () => { if (currentIndex > 0) renderChapter(currentIndex - 1); });
nextBtn.addEventListener("click", () => { if (currentIndex < chapters.length - 1) renderChapter(currentIndex + 1); });
