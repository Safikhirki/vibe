import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Image as ImageIcon,
  Link2,
  Heading3,
  Code2,
  Eye,
  RemoveFormatting,
} from "lucide-react";

const ALLOWED_TAGS = new Set([
  "P",
  "BR",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "H1",
  "H2",
  "H3",
  "H4",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "A",
  "IMG",
  "DIV",
  "SPAN",
  "HR",
]);

function isSafeUrl(raw, { allowMailto = true } = {}) {
  const url = String(raw || "").trim();
  if (!url) return false;
  if (/^(https?:\/\/|\/uploads\/)/i.test(url)) return true;
  if (allowMailto && /^mailto:/i.test(url)) return true;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url)) return true;
  return false;
}

export function sanitizeHtml(html) {
  const input = String(html || "");
  if (!input || typeof window === "undefined" || typeof DOMParser === "undefined") {
    return input;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(input, "text/html");

  const cleanNode = (node) => {
    const children = [...node.childNodes];
    for (const child of children) {
      if (child.nodeType === 8) {
        child.remove();
        continue;
      }
      if (child.nodeType === 1) {
        const tag = child.tagName.toUpperCase();
        if (!ALLOWED_TAGS.has(tag)) {
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "IFRAME" || tag === "OBJECT") {
            child.remove();
            continue;
          }
          cleanNode(child);
          child.replaceWith(...child.childNodes);
          continue;
        }

        for (const attr of [...child.attributes]) {
          const name = attr.name.toLowerCase();
          if (name.startsWith("on")) {
            child.removeAttribute(attr.name);
            continue;
          }
          if (name === "style") {
            const alignMatch = String(attr.value || "").match(
              /text-align\s*:\s*(left|center|right|justify)/i
            );
            if (alignMatch) {
              child.setAttribute("style", `text-align: ${alignMatch[1].toLowerCase()};`);
            } else {
              child.removeAttribute("style");
            }
            continue;
          }
          if (tag === "A" && (name === "href" || name === "target" || name === "rel")) {
            if (name === "href" && !isSafeUrl(attr.value)) {
              child.removeAttribute("href");
            }
            continue;
          }
          if (tag === "IMG" && (name === "src" || name === "alt" || name === "class")) {
            if (name === "src" && !isSafeUrl(attr.value, { allowMailto: false })) {
              child.removeAttribute("src");
            }
            continue;
          }
          if (name === "align" && ["left", "center", "right", "justify"].includes(attr.value.toLowerCase())) {
            continue;
          }
          child.removeAttribute(attr.name);
        }

        if (tag === "A" && child.hasAttribute("href")) {
          child.setAttribute("target", "_blank");
          child.setAttribute("rel", "noopener noreferrer");
        }
        if (tag === "IMG") {
          child.setAttribute("class", "my-3 max-w-full rounded-xl object-contain");
        }
        cleanNode(child);
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

function ToolButton({ onClick, title, children, active = false }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={title}
      aria-label={title}
      className={`grid h-7 w-7 place-items-center rounded-md text-xs transition ${
        active
          ? "bg-vibe text-white"
          : "text-[#4b4453] hover:bg-[#f3ebff] hover:text-vibe"
      }`}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({ value = "", onChange }) {
  const [mode, setMode] = useState("visual"); // visual | html
  const editorRef = useRef(null);

  useEffect(() => {
    if (mode !== "visual" || !editorRef.current) return;
    if (editorRef.current.innerHTML !== String(value || "")) {
      editorRef.current.innerHTML = String(value || "");
    }
  }, [value, mode]);

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const exec = (cmd, arg = null) => {
    if (mode !== "visual") return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    emitChange();
  };

  const handleInsertImage = () => {
    if (mode !== "visual") return;
    const url = window.prompt("Enter image URL (https://... or /uploads/...):");
    if (!url || !isSafeUrl(url, { allowMailto: false })) return;
    const alt = window.prompt("Image alt text (optional):") || "Product image";
    exec("insertHTML", `<img src="${url.trim().replace(/"/g, "&quot;")}" alt="${alt.trim().replace(/"/g, "&quot;")}" class="my-3 max-w-full rounded-xl object-contain" />`);
  };

  const handleInsertLink = () => {
    if (mode !== "visual") return;
    const url = window.prompt("Enter link URL (https://...):");
    if (!url || !isSafeUrl(url)) return;
    exec("createLink", url.trim());
  };

  const handleHeading = () => {
    exec("formatBlock", "H3");
  };

  return (
    <div className="overflow-hidden rounded-xl border border-[#e8e1ee] bg-white focus-within:border-vibe">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eee8f3] bg-[#fbf9fd] px-2.5 py-2">
        <div
          className={`flex flex-wrap items-center gap-0.5 ${
            mode === "html" ? "pointer-events-none opacity-40" : ""
          }`}
        >
          <ToolButton onClick={() => exec("bold")} title="Bold">
            <Bold size={14} strokeWidth={2.5} />
          </ToolButton>
          <ToolButton onClick={() => exec("italic")} title="Italic">
            <Italic size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("underline")} title="Underline">
            <Underline size={14} />
          </ToolButton>

          <span className="mx-1 h-4 w-px bg-[#dfd6e8]" />

          <ToolButton onClick={handleHeading} title="Heading">
            <Heading3 size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("insertUnorderedList")} title="Bullet List">
            <List size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("insertOrderedList")} title="Numbered List">
            <ListOrdered size={14} />
          </ToolButton>

          <span className="mx-1 h-4 w-px bg-[#dfd6e8]" />

          <ToolButton onClick={() => exec("justifyLeft")} title="Align Left">
            <AlignLeft size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("justifyCenter")} title="Align Center">
            <AlignCenter size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("justifyRight")} title="Align Right">
            <AlignRight size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("justifyFull")} title="Justify">
            <AlignJustify size={14} />
          </ToolButton>

          <span className="mx-1 h-4 w-px bg-[#dfd6e8]" />

          <ToolButton onClick={handleInsertImage} title="Insert Image">
            <ImageIcon size={14} />
          </ToolButton>
          <ToolButton onClick={handleInsertLink} title="Insert Link">
            <Link2 size={14} />
          </ToolButton>
          <ToolButton onClick={() => exec("removeFormat")} title="Clear Formatting">
            <RemoveFormatting size={14} />
          </ToolButton>
        </div>

        {/* Visual / HTML Mode Switch */}
        <div className="flex items-center gap-0.5 rounded-lg border border-[#e8e1ee] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-extrabold transition ${
              mode === "visual"
                ? "bg-vibe text-white"
                : "text-[#68636e] hover:text-ink"
            }`}
          >
            <Eye size={11} /> Visual
          </button>
          <button
            type="button"
            onClick={() => setMode("html")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-extrabold transition ${
              mode === "html"
                ? "bg-vibe text-white"
                : "text-[#68636e] hover:text-ink"
            }`}
          >
            <Code2 size={11} /> HTML
          </button>
        </div>
      </div>

      {/* Editor Body */}
      {mode === "visual" ? (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={emitChange}
          data-placeholder="Write your product description, add headings, lists, or insert images..."
          className="min-h-[150px] max-h-[320px] overflow-y-auto px-3.5 py-3 text-xs leading-6 text-ink outline-none [&_a]:text-vibe [&_a]:underline [&_h3]:mb-1.5 [&_h3]:font-display [&_h3]:text-sm [&_h3]:font-bold [&_img]:my-2 [&_img]:max-h-56 [&_img]:max-w-full [&_img]:rounded-xl [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5"
        />
      ) : (
        <textarea
          rows={8}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="<p>Write HTML or plain text description here...</p>"
          className="min-h-[150px] w-full resize-y bg-[#14101c] px-3.5 py-3 font-mono text-xs leading-5 text-[#e6dff2] outline-none"
        />
      )}
    </div>
  );
}
