
import React, { useState, useEffect, useRef, ChangeEvent, ReactNode } from 'react';
import { Download, Upload, Loader2, Layout, ShieldCheck, FileSpreadsheet, Type as TypeIcon, AlignLeft, Sparkles, Smartphone, Settings, Image as ImageIcon, QrCode, Search, BadgeCheck } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PosterCard } from './components/PosterCard';
import { Poster, GlobalAssets, FooterConfig } from './types';
import { CONFIG } from './constants';
import { calculatePosterHeight, drawPosterOnCanvas } from './lib/canvasUtils';
import { useGemini } from './hooks/useGemini';

// Since this is a single-file component structure, declare window properties here
declare global {
    interface Window {
        XLSX: any;
        JSZip: any;
    }
}

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
};

const AppContent: React.FC = () => {
  const [posters, setPosters] = useState<Poster[]>([]);
  const [selectedPosterId, setSelectedPosterId] = useState<string | null>(null);
  const [editorText, setEditorText] = useState('');
  const [assets, setAssets] = useState<GlobalAssets>({ logoImg: null, qrImg: null, processedQrImg: null });
  const [isZipping, setIsZipping] = useState(false);
  const { polishText, isAiProcessing } = useGemini();

  const [footerConfig, setFooterConfig] = useState<FooterConfig>({
    sloganMain: CONFIG.defaultSloganMain,
    sloganSub: CONFIG.defaultSloganSub,
    ctaText: CONFIG.defaultCtaText,
    searchText: CONFIG.defaultSearchText,
    avatarLabel: CONFIG.defaultAvatarLabel,
    showAvatarAtBottom: false
  });

  const selectedPoster = posters.find(p => p.id === selectedPosterId);

  useEffect(() => {
    setEditorText(selectedPoster?.content || '');
  }, [selectedPoster]);

  useEffect(() => {
    if (!selectedPosterId || !selectedPoster || editorText === selectedPoster.content) return;

    const handler = setTimeout(() => {
      setPosters(prevPosters =>
        prevPosters.map(p => {
          if (p.id === selectedPosterId) {
            const updatedPosterData = { ...p, content: editorText };
            const newHeight = calculatePosterHeight(updatedPosterData);
            return { ...updatedPosterData, canvasHeight: newHeight };
          }
          return p;
        })
      );
    }, 500);

    return () => clearTimeout(handler);
  }, [editorText, selectedPosterId, posters]);

  useEffect(() => {
    if (assets.qrImg) {
      processQRCode(assets.qrImg).then(pImg => {
        setAssets(prev => ({ ...prev, processedQrImg: pImg }));
      });
    } else {
      setAssets(prev => ({ ...prev, processedQrImg: null }));
    }
  }, [assets.qrImg]);

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>, type: 'logo' | 'qr') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          setAssets(prev => ({ ...prev, [`${type}Img`]: img }));
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const processQRCode = (img: HTMLImageElement): Promise<HTMLImageElement> => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r > 230 && g > 230 && b > 230) data[i + 3] = 0;
      }
      ctx.putImageData(imageData, 0, 0);
      const newImg = new Image();
      newImg.onload = () => resolve(newImg);
      newImg.src = canvas.toDataURL();
    });
  };

  const handleExcelUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (!window.XLSX) {
      alert("核心组件 (XLSX) 尚未加载，请检查网络或刷新页面重试。");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) throw new Error("文件内容为空");
        const workBook = window.XLSX.read(new Uint8Array(data as ArrayBuffer), { type: 'array' });
        const sheetName = workBook.SheetNames[0];
        const sheet = workBook.Sheets[sheetName];
        const jsonData = window.XLSX.utils.sheet_to_json(sheet, { header: 1 }) as string[][];

        if (!jsonData || jsonData.length === 0) throw new Error("未读取到数据");

        const newPosters: Poster[] = jsonData
          .filter(row => row && row.length > 0 && row[0] && String(row[0]).trim())
          .map((row, index) => {
            const title = String(row[0] || "无标题");
            const body = String(row[1] || "");
            const posterData = {
              id: `${Date.now()}-${index}`,
              stockName: title,
              content: `【${title}】\n\n${body}`,
              status: 'ready' as 'ready',
            };
            const height = calculatePosterHeight(posterData);
            return { ...posterData, canvasHeight: height };
          });

        if (newPosters.length > 0) {
          setPosters(newPosters);
          setSelectedPosterId(newPosters[0].id);
        } else {
          alert("Excel 内容为空或格式不正确（请确保第一列是标题）。");
        }
      } catch (err: any) {
        console.error("Excel解析错误:", err);
        alert(`解析文件失败: ${err.message || "未知错误"}。请检查文件是否为标准 Excel 格式。`);
      }
    };
    reader.onerror = () => alert("文件读取失败");
    reader.readAsArrayBuffer(file);
  };

  const handleAutoFormat = () => {
    if (!editorText) return;
    let cleaned = editorText.replace(/[\u3000\u00A0\u200B\t]/g, ' ');
    let lines = cleaned.split('\n').map(l => l.trim());
    let mergedLines: string[] = [];
    
    for (let i = 0; i < lines.length; i++) {
        let current = lines[i];
        if (!current) {
            if (mergedLines.length > 0 && mergedLines[mergedLines.length-1] !== '') mergedLines.push('');
            continue;
        }
        if (mergedLines.length > 0) {
            let prev = mergedLines[mergedLines.length - 1];
            const isPrevHeader = /^([一二三四五六七八九十]+、|[0-9]+\.|【)/.test(prev);
            const isPrevList = /^[*+-]/.test(prev);
            const endsWithPunctuation = /[。！？：；…!?.:]$/.test(prev);
            const isCurrHeader = /^([一二三四五六七八九十]+、|[0-9]+\.|【)/.test(current);
            const isCurrList = /^[*+-]/.test(current);
            if (prev !== '' && !isPrevHeader && !isPrevList && !endsWithPunctuation && !isCurrHeader && !isCurrList) {
                mergedLines[mergedLines.length - 1] = prev + current;
                continue;
            }
        }
        mergedLines.push(current);
    }

   const finalLines: string[] = [];
   mergedLines.forEach((line, index) => {
    let currentLine = line;
    const plainLine = currentLine.replace(/\*\*|__|`/g, '');
    const sectionHeaderRegex = /^([一二三四五六七八九十]+、|[0-9]+\.|[0-9]+、|（[一二三四五六七八九十]+）)/;
    const isSectionHeader = sectionHeaderRegex.test(plainLine);
    const isBigTitle = index === 0 || currentLine.startsWith('【');
    if (index > 0 && (isSectionHeader || isBigTitle)) {
         if (finalLines.length > 0 && finalLines[finalLines.length - 1] !== '') finalLines.push(''); 
    }
    if (/^[*+-][^\s]/.test(currentLine)) currentLine = currentLine.replace(/^([*+-])/, '$1 ');
    if (index === 0 && !currentLine.startsWith('【')) currentLine = `【${currentLine}】`;
    finalLines.push(currentLine);
    if (isSectionHeader) finalLines.push('');
   });
    setEditorText(finalLines.join('\n'));
  };

  const handleAiPolish = async () => {
    if (!editorText) {
      alert("请先在编辑器中输入文案");
      return;
    }
    const systemPrompt = `你是一个专业的财经新闻编辑。请将用户提供的财经文本改写为适合手机海报展示的“精简研报”。
    
    **最高准则（真实性校验）**：
    1. **严禁捏造**：所有内容必须严格基于提供的原文。绝对不允许编造数据、事实或观点。
    2. **数据精确**：原文中的财务数据（如金额、百分比）必须原样保留，不得修改或四舍五入。
    3. **客观中立**：如果原文没有提到的信息，不要补充，保持客观。

    核心要求：
    1. **标题优化**：第一行输出一个吸引人的主标题（20字以内），不要加【】符号。
    2. **结构清晰**：正文必须分为2-3个小节，使用“一、”、“二、”作为小标题（例如：一、核心逻辑；二、关键数据）。
    3. **内容提炼**：去除冗余废话，保留核心事实、财务数据和机构观点。
    4. **排版优化**：
       - 关键数据和重点词汇使用 **加粗** 标注（例如：**同比增长50%**）。
       - 列表内容使用 "- " 开头。
       - 段落之间保留空行。
    5. **合规处理**：移除原文中的免责声明。
    
    输出风格：专业、客观、紧凑（类似于财联社电报风格）。`;
    
    const result = await polishText(`请优化以下财经文案，严格基于原文，使其排版更舒适、重点更突出：\n\n${editorText}`, systemPrompt);
    if (result) setEditorText(result.trim());
  };

  const handleBatchDownload = async () => {
    if (posters.length === 0) {
      alert("请先上传 Excel 文件以生成海报。");
      return;
    }
    if (!window.JSZip) {
        alert("打包工具 (JSZip) 加载中，请稍后再试...");
        return;
    }
    setIsZipping(true);

    try {
        const zip = new window.JSZip();
        const offscreenCanvas = document.createElement('canvas');

        for (const poster of posters) {
            drawPosterOnCanvas(offscreenCanvas, poster, assets, footerConfig);
            const blob = await new Promise<Blob | null>(resolve => offscreenCanvas.toBlob(resolve, 'image/png'));
            if (blob) {
                const title = (poster.content.split('\n')[0] || '研报').replace(/【|】/g, '').trim().substring(0, 50);
                const sanitizedTitle = title.replace(/[\\/:*?"<>|]/g, '_');
                zip.file(`${sanitizedTitle}_${poster.id}.png`, blob);
            }
        }

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(zipBlob);
        link.download = `汇诊股_批量导出_${new Date().getTime()}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);

    } catch (error) {
        console.error("批量导出失败:", error);
        alert("批量导出失败，请查看控制台获取更多信息。");
    } finally {
        setIsZipping(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8 font-sans text-slate-800">
      <header className="max-w-screen-2xl mx-auto mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-br from-red-600 to-red-800 p-2.5 rounded-lg text-white shadow-md"><Layout size={24} /></div>
          <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">汇诊股海报 (V10.14 Fix)</h1><p className="text-xs text-gray-500 font-medium">集成 Google Gemini 深度分析</p></div>
        </div>
      </header>
      <main className="max-w-screen-2xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        <div className="lg:col-span-4 space-y-4">
          {/* Control Panels */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2"><ShieldCheck size={16} className="text-red-600" /> 1. 全局素材</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="relative group cursor-pointer border-2 border-dashed rounded-lg p-3 text-center hover:border-gray-400">
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'logo')} className="absolute inset-0 opacity-0 z-10 cursor-pointer" aria-label="Upload logo" />
                {assets.logoImg ? <img src={assets.logoImg.src} alt="已上传头像" className="h-8 mx-auto object-contain rounded-full" /> : <div className="text-xs text-gray-400 py-2">上传头像</div>}
              </div>
              <div className="relative group cursor-pointer border-2 border-dashed rounded-lg p-3 text-center hover:border-gray-400">
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'qr')} className="absolute inset-0 opacity-0 z-10 cursor-pointer" aria-label="Upload QR code" />
                {assets.qrImg ? <img src={assets.qrImg.src} alt="已上传二维码" className="h-8 mx-auto object-contain" /> : <div className="text-xs text-gray-400 py-2">上传二维码</div>}
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2"><FileSpreadsheet size={16} className="text-red-600" /> 2. 批量操作</h2>
            <label className="relative cursor-pointer flex items-center justify-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600 bg-slate-100 p-4 rounded-lg border-2 border-dashed">
              <TypeIcon size={16} /> <span>上传包含多行内容的 Excel</span>
              <input type="file" accept=".xlsx, .xls, .csv" onChange={handleExcelUpload} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" title="点击上传 Excel" />
            </label>
            <button onClick={handleBatchDownload} className="mt-4 w-full flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white px-6 py-3 rounded-lg font-bold shadow-lg shadow-red-600/30 transition-all transform hover:-translate-y-0.5 active:scale-95 border border-red-500 disabled:opacity-50 disabled:cursor-not-allowed" disabled={posters.length === 0 || isZipping}>
              {isZipping ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
              {isZipping ? '正在打包...' : `批量导出全部 (${posters.length})`}
            </button>
          </div>

           <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2"><TypeIcon size={16} className="text-red-600" /> 3. 智能内容编辑器</h2>
            <div className="flex flex-wrap gap-2 mb-3 p-2 bg-slate-50 rounded-lg border border-slate-100">
                <button onClick={handleAutoFormat} disabled={!selectedPosterId} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-3 rounded-md text-sm font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-800 transition-colors disabled:opacity-50 shadow-sm"><AlignLeft size={16} /> 本地排版</button>
                <button onClick={handleAiPolish} disabled={!selectedPosterId || isAiProcessing} className={`flex-[2] flex items-center justify-center gap-2 px-3 py-3 rounded-md text-sm font-bold border transition-all disabled:opacity-50 shadow-sm ${isAiProcessing ? 'bg-indigo-50 border-indigo-200 text-indigo-400' : 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-transparent hover:shadow-indigo-500/30'}`}>
                  {isAiProcessing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                  {isAiProcessing ? 'AI 正在思考...' : 'AI 深度润色'}
                </button>
            </div>
            <textarea value={editorText} onChange={e => setEditorText(e.target.value)} disabled={!selectedPosterId} placeholder={selectedPosterId ? "在此编辑文案..." : "请先上传 Excel 并选择一张海报"} className="w-full h-64 p-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none resize-none font-mono text-xs leading-relaxed text-gray-600 disabled:bg-slate-100 disabled:cursor-not-allowed" />
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2"><Settings size={16} className="text-red-600" /> 4. 底部排版设置</h2>
            <div className="space-y-4">
                <div className="flex items-center justify-between bg-slate-50 p-2 rounded-lg border border-slate-100">
                    <span className="text-xs font-semibold text-slate-600">底部右侧展示</span>
                    <div className="flex gap-1">
                        <button onClick={() => setFooterConfig(prev => ({...prev, showAvatarAtBottom: false}))} className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium transition-colors ${!footerConfig.showAvatarAtBottom ? 'bg-white text-blue-600 shadow-sm border border-blue-100' : 'text-slate-400 hover:text-slate-600'}`}>
                            <QrCode size={14} /> 二维码
                        </button>
                        <button onClick={() => setFooterConfig(prev => ({...prev, showAvatarAtBottom: true}))} className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium transition-colors ${footerConfig.showAvatarAtBottom ? 'bg-white text-blue-600 shadow-sm border border-blue-100' : 'text-slate-400 hover:text-slate-600'}`}>
                            <ImageIcon size={14} /> 头像
                        </button>
                    </div>
                </div>
                <div className="space-y-3">
                    <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">主标语</label>
                        <input type="text" value={footerConfig.sloganMain} onChange={(e) => setFooterConfig(prev => ({...prev, sloganMain: e.target.value}))} className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded focus:ring-1 focus:ring-red-500 focus:border-red-500 outline-none" />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">副标语</label>
                        <input type="text" value={footerConfig.sloganSub} onChange={(e) => setFooterConfig(prev => ({...prev, sloganSub: e.target.value}))} className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded focus:ring-1 focus:ring-red-500 focus:border-red-500 outline-none" />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">搜索引导文案</label>
                        <div className="relative">
                          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                          <input type="text" value={footerConfig.searchText} onChange={(e) => setFooterConfig(prev => ({...prev, searchText: e.target.value}))} className="w-full pl-8 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded focus:ring-1 focus:ring-red-500 focus:border-red-500 outline-none" />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">按钮文案</label>
                        <input type="text" value={footerConfig.ctaText} onChange={(e) => setFooterConfig(prev => ({...prev, ctaText: e.target.value}))} className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded focus:ring-1 focus:ring-red-500 focus:border-red-500 outline-none" />
                    </div>
                     <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1 flex items-center gap-1">
                            金标认证文案 <BadgeCheck size={12} className="text-yellow-600"/>
                        </label>
                        <input type="text" value={footerConfig.avatarLabel} onChange={(e) => setFooterConfig(prev => ({...prev, avatarLabel: e.target.value}))} className="w-full px-3 py-2 text-sm bg-yellow-50 border border-yellow-200 rounded focus:ring-1 focus:ring-yellow-500 focus:border-yellow-500 outline-none text-yellow-800 placeholder-yellow-400" placeholder="如：汇诊股 · 官方" />
                    </div>
                </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 bg-slate-200/50 rounded-2xl p-4 md:p-8 border border-slate-200/60">
          {posters.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-8 items-start">
              {posters.map(poster => (
                <PosterCard key={poster.id} poster={poster} assets={assets} isSelected={poster.id === selectedPosterId} onSelect={setSelectedPosterId} footerConfig={footerConfig} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full rounded-lg border-2 border-dashed border-slate-300 min-h-[60vh]">
                <Smartphone size={48} className="text-slate-400 mb-4" />
                <h3 className="text-lg font-bold text-slate-600">海报预览画廊</h3>
                <p className="text-sm text-slate-500">请先上传 Excel 文件以生成预览</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
