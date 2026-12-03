"use client";
import { useEffect, useState } from "react";

export function useMedia(load: () => Promise<string>, active: boolean) {
  const [result, setResult] = useState<{ url: string; error: boolean }>({ url: "", error: false });
  useEffect(() => {
    if (!active) return;
    let live = true;
    let last = "";
    load().then(url => {
      last = url;
      if (live) setResult({ url, error: !url });
      else if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    }).catch(() => { if (live) setResult({ url: "", error: true }); });
    return () => { live = false; if (last.startsWith("blob:")) URL.revokeObjectURL(last); };
  }, [load, active]);
  return result;
}
