"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { usePdfFile } from "@/features/viewer/hooks";
import { OpenOriginal, PanelHead, ReaderSkeleton, ViewerError } from "@/features/viewer/components/panel-parts";
import { fileNameOf, hostOf } from "@/lib/links";

/* A PDF, inside Araknet: the bytes come through our own origin and are shown
   by the browser's PDF viewer. Where the device has none (most phones), we
   say so and offer the download and the original instead. */
export function PdfView({ url, title }: { url: string; title?: string }) {
  const q = usePdfFile(url);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!q.data) return;
    const u = URL.createObjectURL(q.data.blob);
    setObjectUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setObjectUrl(null);
    };
  }, [q.data]);

  const name = q.data?.name || fileNameOf(url);
  const shown = title && !/^[^\s]+\.pdf$/i.test(title) ? title : name;
  const inline = typeof navigator === "undefined" || navigator.pdfViewerEnabled !== false;

  const download = objectUrl ? (
    <a className="vw-act" href={objectUrl} download={name}>
      <Download /> Download
    </a>
  ) : (
    <span className="vw-act" aria-disabled="true">
      <Download /> Download
    </span>
  );

  return (
    <>
      <PanelHead
        kicker={
          <>
            <span className="vw-tag">PDF</span>
            <span className="vw-host">{hostOf(url)}</span>
          </>
        }
        title={shown}
        tools={
          <>
            <OpenOriginal url={url} />
            {download}
          </>
        }
      />
      <div className="vw-body">
        {q.isPending ? (
          <ReaderSkeleton />
        ) : q.isError ? (
          <ViewerError error={q.error} url={url} what="document" onRetry={() => void q.refetch()} />
        ) : !inline ? (
          <div className="vw-error">
            <p className="vw-error-line">This device can&rsquo;t show PDFs inside a page.</p>
            <p className="vw-error-sub">Download it, or open the original in a new tab.</p>
            <div className="vw-error-acts">
              {objectUrl && (
                <a className="btn" href={objectUrl} download={name}>
                  <Download size={15} /> Download PDF
                </a>
              )}
            </div>
          </div>
        ) : objectUrl ? (
          <iframe className="vw-frame pdf" title={`${shown} (PDF)`} src={objectUrl} />
        ) : (
          <ReaderSkeleton />
        )}
      </div>
    </>
  );
}
