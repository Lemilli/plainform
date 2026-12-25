import { Download } from "lucide-react";
import qrcode from "qrcode-generator";
import { useMemo } from "react";

const QUIET = 4; // the empty border that scanners need, in modules

function readModules(text: string): boolean[][] {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => code.isDark(row, col)));
}

export function QrCode({ url, fileName }: { url: string; fileName: string }) {
  const modules = useMemo(() => readModules(url), [url]);
  const size = modules.length + 2 * QUIET;

  const download = () => {
    const scale = Math.ceil(1024 / size); // sharp enough to print
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size * scale;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000000";
    modules.forEach((cells, row) =>
      cells.forEach(
        (dark, col) => dark && context.fillRect((col + QUIET) * scale, (row + QUIET) * scale, scale, scale),
      ),
    );
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${fileName.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Form"} QR code.png`;
    link.click();
  };

  return (
    <div className="qr">
      <svg className="qr__code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code with the form link">
        <rect width={size} height={size} fill="#ffffff" />
        <path
          fill="#000000"
          shapeRendering="crispEdges"
          d={modules
            .flatMap((cells, row) => cells.map((dark, col) => (dark ? `M${col + QUIET} ${row + QUIET}h1v1h-1z` : "")))
            .join("")}
        />
      </svg>
      <div>
        <p className="dialog__row-title">QR code</p>
        <p className="hint">For posters, tables and slides. People scan it with their phone camera.</p>
        <button type="button" className="btn" onClick={download}>
          <Download className="icon" aria-hidden />
          Download
        </button>
      </div>
    </div>
  );
}
