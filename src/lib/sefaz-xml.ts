import { supabase } from "@/integrations/supabase/client";

/** Baixa o XML guardado de uma nota capturada na SEFAZ sem sair da tela. */
export async function downloadSefazXml(xmlPath: string, fileName: string) {
  const path = xmlPath.replace(/^\/+/, "").replace(/^sefaz-xmls\//, "");
  const { data, error } = await supabase.storage.from("sefaz-xmls").createSignedUrl(path, 60);
  if (error || !data?.signedUrl) throw new Error(error?.message || "Arquivo não encontrado");
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw new Error("Arquivo não encontrado");
  const url = URL.createObjectURL(new Blob([await res.blob()], { type: "application/xml" }));
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
