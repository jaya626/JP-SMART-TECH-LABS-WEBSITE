import { useState } from "react";
import { Box, FileText, FileUp, Film, Image as ImageIcon, X } from "lucide-react";

import { MAX_QUOTE_FILE_BYTES, QUOTE_FILE_EXTENSIONS } from "../../services/quoteService";
import { isTotalTooLarge, TOTAL_UPLOAD_MESSAGE } from "../../utils/uploadLimits";

const MAX_FILES = 10; // in one request

const ICONS = [
  [/\.(mp4|mov|webm)$/i, Film],
  [/\.(jpe?g|png|webp)$/i, ImageIcon],
  [/\.pdf$/i, FileText],
  [/./, Box],
];

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Photos, videos and design files to send along.
 *
 * files, onChange: the chosen Files
 * others:          Files already in the same request (they count to the limits)
 */
export default function ReferenceFiles({ files, onChange, others = [], disabled = false, label = "Add photos, a video or design files" }) {
  const [problem, setProblem] = useState("");
  const [dragging, setDragging] = useState(false);

  const add = (list) => {
    const next = [...files];
    const problems = [];
    for (const file of list) {
      const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      if (!QUOTE_FILE_EXTENSIONS.includes(extension)) problems.push(`${file.name}: this kind of file can't be sent.`);
      else if (file.size > MAX_QUOTE_FILE_BYTES) problems.push(`${file.name} is larger than 20 MB.`);
      else if (others.length + next.length >= MAX_FILES) problems.push(`${file.name}: up to ${MAX_FILES} files in one request.`);
      else if (isTotalTooLarge([...others, ...next, file])) problems.push(`${file.name}: not added. ${TOTAL_UPLOAD_MESSAGE}`);
      else next.push(file);
    }
    setProblem(problems.join(" "));
    onChange(next);
  };

  return (
    <div className="quote-references">
      <label
        className={`quote-drop${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) add(event.dataTransfer.files);
        }}
      >
        <FileUp size={22} aria-hidden="true" />
        <span>
          <strong>{label}</strong>
          <small>Images, MP4, MOV or WebM video, STL, OBJ, 3MF, STEP, G-code, PDF or ZIP. Up to {MAX_FILES} files, 20 MB each.</small>
        </span>
        <input
          type="file"
          multiple
          accept={QUOTE_FILE_EXTENSIONS.join(",")}
          disabled={disabled}
          onChange={(event) => {
            const chosen = [...event.target.files];
            event.target.value = "";
            add(chosen);
          }}
        />
      </label>

      {files.length > 0 && (
        <ul className="quote-chosen">
          {files.map((file, index) => {
            const Icon = ICONS.find(([pattern]) => pattern.test(file.name))[1];
            return (
              <li key={`${file.name}-${index}`}>
                <Icon size={17} aria-hidden="true" />
                <strong>{file.name}</strong>
                <span>{formatSize(file.size)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setProblem("");
                    onChange(files.filter((_, i) => i !== index));
                  }}
                  disabled={disabled}
                  aria-label={`Remove ${file.name}`}
                >
                  <X size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {problem && <small className="quote-error" role="alert">{problem}</small>}
    </div>
  );
}
