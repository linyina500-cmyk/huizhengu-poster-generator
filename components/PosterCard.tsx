
import React, { useRef, useEffect } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { Poster, GlobalAssets, FooterConfig } from '../types';
import { drawPosterOnCanvas } from '../lib/canvasUtils';
import { CONFIG } from '../constants';

interface PosterCardProps {
  poster: Poster;
  assets: GlobalAssets;
  onSelect: (id: string) => void;
  isSelected: boolean;
  footerConfig: FooterConfig;
}

export const PosterCard: React.FC<PosterCardProps> = React.memo(({ poster, assets, onSelect, isSelected, footerConfig }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current && poster.status === 'ready') {
      try {
        drawPosterOnCanvas(canvasRef.current, poster, assets, footerConfig);
      } catch (e) {
        console.error("Canvas Drawing Failed:", e);
      }
    }
  }, [poster, assets, footerConfig]); // poster.canvasHeight is part of poster

  const cardWidth = 375;
  const scaleFactor = CONFIG.canvasWidth / cardWidth;

  return (
    <div
      className={`relative w-full max-w-[375px] mx-auto rounded-lg overflow-hidden shadow-lg bg-white ring-2 transition-all duration-200 ease-in-out cursor-pointer transform ${isSelected ? 'ring-red-500 scale-105' : 'ring-transparent hover:ring-red-300 hover:scale-102'}`}
      onClick={() => onSelect(poster.id)}
      role="button"
      aria-pressed={isSelected}
      aria-label={`选择海报: ${poster.stockName}`}
    >
      {poster.status === 'ready' ? (
        <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label={`${poster.stockName} 海报预览`} />
      ) : (
        <div
          className="w-full flex flex-col items-center justify-center bg-slate-100"
          style={{ height: poster.canvasHeight ? `${poster.canvasHeight / scaleFactor}px` : '667px' }}
        >
          {poster.status === 'generating' && (
            <>
              <Loader2 className="w-12 h-12 text-slate-400 animate-spin" />
              <p className="mt-4 text-sm font-medium text-slate-500">正在生成海报...</p>
            </>
          )}
          {poster.status === 'error' && (
            <>
              <AlertTriangle className="w-12 h-12 text-red-400" />
              <p className="mt-4 text-sm font-medium text-red-500">生成失败</p>
              <p className="mt-1 text-xs text-slate-500 px-4 text-center">{poster.error || '未知错误'}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
});
