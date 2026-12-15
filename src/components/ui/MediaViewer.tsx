import React, { useState, createContext, useContext, ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, ExternalLink, X, ZoomIn, ZoomOut, RotateCw, ChevronLeft, ChevronRight } from "lucide-react";
import { resolveStorageUrl } from "@/lib/storage-urls";

interface MediaViewerContextType {
  openMedia: (url: string, title?: string, allUrls?: string[]) => void;
  closeMedia: () => void;
}

const MediaViewerContext = createContext<MediaViewerContextType | undefined>(undefined);

export const useMediaViewer = () => {
  const context = useContext(MediaViewerContext);
  if (!context) {
    throw new Error("useMediaViewer must be used within a MediaViewerProvider");
  }
  return context;
};

interface MediaViewerProviderProps {
  children: ReactNode;
}

export const MediaViewerProvider: React.FC<MediaViewerProviderProps> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [mediaUrl, setMediaUrl] = useState("");
  const [allMediaUrls, setAllMediaUrls] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [title, setTitle] = useState("Visualização de Arquivo");
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isResolving, setIsResolving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const openMedia = async (url: string, mediaTitle?: string, allUrls?: string[]) => {
    if (mediaTitle) setTitle(mediaTitle);
    setZoom(1);
    setRotation(0);
    setLoadError("");
    setIsResolving(true);
    setIsOpen(true);
    setMediaUrl("");
    
    if (allUrls && allUrls.length > 0) {
      setAllMediaUrls(allUrls);
      setCurrentIndex(allUrls.indexOf(url) !== -1 ? allUrls.indexOf(url) : 0);
    } else {
      setAllMediaUrls([url]);
      setCurrentIndex(0);
    }

    try {
      const resolved = await resolveStorageUrl(url);
      setMediaUrl(resolved || url);
    } catch (err) {
      console.error("Failed to resolve storage URL:", err);
      setLoadError("Não foi possível carregar este arquivo.");
      setMediaUrl(url);
    } finally {
      setIsResolving(false);
    }
  };

  const navigateMedia = async (index: number) => {
    if (index < 0 || index >= allMediaUrls.length) return;
    
    const nextUrl = allMediaUrls[index];
    setCurrentIndex(index);
    setZoom(1);
    setRotation(0);
    setLoadError("");
    setIsResolving(true);
    setMediaUrl("");

    try {
      const resolved = await resolveStorageUrl(nextUrl);
      setMediaUrl(resolved || nextUrl);
    } catch (err) {
      console.error("Failed to resolve storage URL:", err);
      setLoadError("Não foi possível carregar este arquivo.");
      setMediaUrl(nextUrl);
    } finally {
      setIsResolving(false);
    }
  };

  const closeMedia = () => {
    setIsOpen(false);
  };

  const isImage = /\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(mediaUrl);
  const isPdf = /\.(pdf)(\?|$)/i.test(mediaUrl);

  const handleZoomIn = () => setZoom(prev => Math.min(prev + 0.2, 3));
  const handleZoomOut = () => setZoom(prev => Math.max(prev - 0.2, 0.5));
  const handleRotate = () => setRotation(prev => (prev + 90) % 360);

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = mediaUrl;
    link.download = title || "arquivo";
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenExternal = () => {
    window.open(mediaUrl, "_blank");
  };

  return (
    <MediaViewerContext.Provider value={{ openMedia, closeMedia }}>
      {children}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-[95vw] w-full max-h-[95vh] h-full p-0 overflow-hidden flex flex-col bg-zinc-950/95 border-zinc-800 [&>button]:hidden">
          <DialogHeader className="p-4 border-b border-zinc-800 flex flex-row items-center justify-between shrink-0 space-y-0">
            <DialogTitle className="text-zinc-100 truncate pr-8">{title}</DialogTitle>
            <div className="flex items-center gap-1">
              {isImage && (
                <>
                  <Button variant="ghost" size="icon" onClick={handleZoomOut} className="text-zinc-400 hover:text-white">
                    <ZoomOut className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={handleZoomIn} className="text-zinc-400 hover:text-white">
                    <ZoomIn className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={handleRotate} className="text-zinc-400 hover:text-white">
                    <RotateCw className="h-4 w-4" />
                  </Button>
                </>
              )}
              <Button variant="ghost" size="icon" onClick={handleDownload} className="text-zinc-400 hover:text-white">
                <Download className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={handleOpenExternal} className="text-zinc-400 hover:text-white">
                <ExternalLink className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={closeMedia}
                aria-label="Fechar"
                className="text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </DialogHeader>
          
          <div className="flex-1 overflow-auto flex items-center justify-center p-4 relative bg-black/40 group">
            {allMediaUrls.length > 1 && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateMedia(currentIndex - 1)}
                  disabled={currentIndex === 0 || isResolving}
                  className="absolute left-4 z-10 h-12 w-12 rounded-full bg-black/20 hover:bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-0"
                >
                  <ChevronLeft className="h-8 w-8" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateMedia(currentIndex + 1)}
                  disabled={currentIndex === allMediaUrls.length - 1 || isResolving}
                  className="absolute right-4 z-10 h-12 w-12 rounded-full bg-black/20 hover:bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-0"
                >
                  <ChevronRight className="h-8 w-8" />
                </Button>
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 bg-black/50 px-3 py-1 rounded-full text-xs text-white">
                  {currentIndex + 1} / {allMediaUrls.length}
                </div>
              </>
            )}
            {isResolving ? (
              <div className="flex flex-col items-center gap-3 text-zinc-400">
                <div className="h-8 w-8 rounded-full border-2 border-zinc-700 border-t-zinc-200 animate-spin" />
                <p>Carregando arquivo...</p>
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center gap-4 text-zinc-400">
                <div className="p-6 rounded-full bg-zinc-900 border border-zinc-800">
                  <ExternalLink className="h-12 w-12" />
                </div>
                <p>{loadError}</p>
              </div>
            ) : isImage ? (
              <img
                src={mediaUrl}
                alt={title}
                className="max-w-full max-h-full object-contain transition-transform duration-200 shadow-2xl"
                style={{ 
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                }}
              />
            ) : isPdf ? (
              <iframe
                src={`${mediaUrl}#toolbar=0`}
                className="w-full h-full border-none rounded bg-white"
                title={title}
              />
            ) : (
              <div className="flex flex-col items-center gap-4 text-zinc-400">
                <div className="p-6 rounded-full bg-zinc-900 border border-zinc-800">
                  <ExternalLink className="h-12 w-12" />
                </div>
                <p>Este tipo de arquivo não pode ser visualizado diretamente.</p>
                <Button onClick={handleOpenExternal} variant="outline" className="border-zinc-700 text-zinc-300">
                  Abrir em nova aba
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </MediaViewerContext.Provider>
  );
};
