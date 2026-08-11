import { CONFIG } from '../constants';
import { GlobalAssets, Poster, Segment, TextLine, FooterConfig } from '../types';

// ✨ 新增：内容块类型定义
type ContentBlock = 
  | { type: 'text'; content: string } 
  | { type: 'table'; rows: string[] };

const getFont = (isBold: boolean, size: number): string => `${isBold ? 'bold' : 'normal'} ${size}px ${CONFIG.fontFamily}`;

// ✨ 优化：更宽松的表格识别逻辑
const parseContentToBlocks = (text: string): ContentBlock[] => {
  const lines = text.split('\n');
  const blocks: ContentBlock[] = [];
  let currentTable: string[] = [];

  lines.forEach((line) => {
    const trimmedLine = line.trim();
    // 判定逻辑：
    // 1. 以 | 开头 (标准 Markdown 表格)
    // 2. 或者虽然不以 | 开头，但包含 | 且看起来像分隔行 (处理一些非标准格式)
    const isTableLine = trimmedLine.startsWith('|') || (trimmedLine.includes('|') && trimmedLine.includes('---'));

    if (isTableLine) {
      currentTable.push(line);
    } else {
      // 如果之前有正在收集的表格行，先归档
      if (currentTable.length > 0) {
        // 过滤掉可能误判的单行（表格至少要有两行：表头+分隔符，或者数据）
        if (currentTable.length >= 2) {
            blocks.push({ type: 'table', rows: [...currentTable] });
        } else {
            // 如果只有一行看起来像表格，大概率是误判，回退为文本
            blocks.push({ type: 'text', content: currentTable[0] });
        }
        currentTable = [];
      }
      // 添加普通文本行
      blocks.push({ type: 'text', content: line });
    }
  });

  // 处理末尾可能的表格
  if (currentTable.length > 0) {
    blocks.push({ type: 'table', rows: [...currentTable] });
  }

  return blocks;
};

// ✨ 修改 1: 增加 isTable 参数，并修复日期识别
const parseTextToSegments = (rawText: string, isTable: boolean = false): { isBullet: boolean, segments: Segment[] } => {
  let isBullet = false;
  let cleanText = rawText || "";
  if (cleanText.trim().startsWith('* ') || cleanText.trim().startsWith('- ')) {
    isBullet = true;
    cleanText = cleanText.trim().substring(2);
  }
  const parts = cleanText.split(/\*\*([^*]+)\*\*/g);
  let segments: Segment[] = [];
  parts.forEach((part, index) => {
    if (!part) return;
    const isBold = (index % 2 === 1);
    
    // ✨ 正则优化：优先捕获日期，避免被拆解
    // 匹配 YYYY-MM-DD 或 YYYY.MM.DD，或者带符号的数字
    const numParts = part.split(/((?:\d{4}[.-]\d{1,2}[.-]\d{1,2})|[+\-]?[0-9.]+[万亿]?元?%?)/g);
    
    numParts.forEach(subPart => {
      if (!subPart) return;
      
      // 检测是否为日期
      const isDate = /^\d{4}[.-]\d{1,2}[.-]\d{1,2}$/.test(subPart);
      // 检测是否为带符号的数字
      const isNum = /^[+\-]?[0-9.]+[万亿]?元?%?$/.test(subPart);
      
      let segColor = CONFIG.textColor; // 默认为黑色
      
      // ✨ 核心逻辑：只有在表格内 (isTable=true) 且 是数字 且 不是日期 时，才应用红绿涨跌色
      if (isTable && isNum && !isDate) {
          if (subPart.startsWith('-')) {
              segColor = '#16a34a'; // 📉 负数：绿色
          } else {
              segColor = CONFIG.primaryColor; // 📈 正数/无符号：红色
          }
      }

      segments.push({
        text: subPart,
        bold: isBold || (isNum && !isDate), // 数字默认加粗，日期不加粗
        color: segColor,
        isBulletLine: isBullet
      });
    });
  });
  return { isBullet, segments };
};

// ✨ 修改 2: 增加 isTable 参数传递
const measureAndWrap = (ctx: CanvasRenderingContext2D, textLine: string, maxWidth: number, baseFontSize: number, isTitle: boolean = false, isTable: boolean = false): TextLine[] => {
  if (isTitle) {
    ctx.font = getFont(true, 42);
    const words = (textLine || "").split('');
    const lines: TextLine[] = [];
    let currentLineStr = "";
    
    words.forEach(char => {
      if (ctx.measureText(currentLineStr + char).width > maxWidth - 0.5) {
        lines.push([{ text: currentLineStr, bold: true, color: '#000000', isBulletLine: false }]);
        currentLineStr = char;
      } else {
        currentLineStr += char;
      }
    });
    if (currentLineStr) {
        lines.push([{ text: currentLineStr, bold: true, color: '#000000', isBulletLine: false }]);
    }
    return lines;
  }

  // 传递 isTable 给解析函数
  const { segments } = parseTextToSegments(textLine, isTable);
  const lines: TextLine[] = [];
  let currentLine: Segment[] = [];
  let currentWidth = 0;
  const indent = (segments.length > 0 && segments[0].isBulletLine) ? 30 : 0;
  const effectiveWidth = maxWidth - indent - 0.5;

  segments.forEach((seg: Segment) => {
    ctx.font = getFont(seg.bold, baseFontSize);
    let remainingText = seg.text;
    while (remainingText.length > 0) {
      const segWidth = ctx.measureText(remainingText).width;
      if (currentWidth + segWidth <= effectiveWidth) {
        currentLine.push({ ...seg, text: remainingText });
        currentWidth += segWidth;
        remainingText = "";
      } else {
        let fitCharCount = 0;
        for (let i = 1; i <= remainingText.length; i++) {
          const subStr = remainingText.substring(0, i);
          if (ctx.measureText(subStr).width > effectiveWidth - currentWidth) break;
          fitCharCount = i;
        }
        if (fitCharCount === 0 && currentLine.length === 0) fitCharCount = 1;

        if (fitCharCount > 0) {
          currentLine.push({ ...seg, text: remainingText.substring(0, fitCharCount) });
          remainingText = remainingText.substring(fitCharCount);
        }
        lines.push([...currentLine] as TextLine);
        currentLine = [];
        currentWidth = 0;
      }
    }
  });

  if (currentLine.length > 0) {
      lines.push([...currentLine] as TextLine);
  }
  
  if (segments.length > 0 && segments[0].isBulletLine && lines.length > 0) {
    lines[0].isBulletHead = true;
    for (let i = 1; i < lines.length; i++) lines[i].isBulletBody = true;
  }
  return lines;
};

// ✨ 优化：重写绘制表格函数，支持 Markdown 解析和更智能的布局
const drawTable = (ctx: CanvasRenderingContext2D, rows: string[], startY: number, maxWidth: number): number => {
  if (rows.length === 0) return 0;

  // 1. 解析表格数据，更智能地过滤分隔行和处理单元格
  const tableData = rows
    .filter(row => !/^[|\s]*[-:]+[|\s-:]*$/.test(row)) // 使用正则过滤 |---| 分隔行
    .map(row => {
      // 按 | 分割
      const cells = row.split('|');
      // 如果行首是 |，第一个元素是空字符串，移除
      if (row.trim().startsWith('|')) cells.shift();
      // 如果行尾是 |，最后一个元素是空字符串，移除
      if (row.trim().endsWith('|')) cells.pop();
      return cells.map(c => c.trim());
    });

  if (tableData.length === 0 || tableData[0].length === 0) return 0;

  const colCount = tableData[0].length;
  const cellPadding = 16; // 增加一点内边距让表格不那么拥挤
  const fontSize = 26;    // 表格字体稍微加大
  const lineHeight = 40;
  const colWidth = maxWidth / colCount;
  
  let currentY = startY;

  // 保存 Context 状态，防止 TextBaseline 污染外部
  ctx.save();

  // 2. 绘制每一行
  tableData.forEach((row, rowIndex) => {
    const isHeader = rowIndex === 0;
    
    // ✨ 修改 3：调用 measureAndWrap 时传入 isTable = true
    const rowLayouts = row.map(cellText => {
        const text = cellText || ""; 
        // 最后一个参数 true 表示这是表格内容，需要开启红绿变色
        return measureAndWrap(ctx, text, colWidth - (cellPadding * 2), fontSize, false, true);
    });
    
    // 计算当前行的高度：基于内容最多的单元格
    const maxLinesInRow = Math.max(1, ...rowLayouts.map(l => l.length));
    const rowHeight = (maxLinesInRow * lineHeight) + (cellPadding * 2);

    // 3. 绘制背景
    if (isHeader) {
      ctx.fillStyle = 'rgba(208, 47, 47, 0.08)'; // 表头淡红背景
      ctx.fillRect(CONFIG.padding, currentY, maxWidth, rowHeight);
    } else if (rowIndex % 2 === 0) {
       ctx.fillStyle = 'rgba(0, 0, 0, 0.02)'; // 偶数行极淡灰背景
       ctx.fillRect(CONFIG.padding, currentY, maxWidth, rowHeight);
    }

    // 4. 绘制边框
    ctx.strokeStyle = '#E0E0E0';
    ctx.lineWidth = 1;
    ctx.strokeRect(CONFIG.padding, currentY, maxWidth, rowHeight); // 外框
    // 竖线
    for (let i = 1; i < colCount; i++) {
        ctx.beginPath();
        ctx.moveTo(CONFIG.padding + (i * colWidth), currentY);
        ctx.lineTo(CONFIG.padding + (i * colWidth), currentY + rowHeight);
        ctx.stroke();
    }

    // 5. 绘制文字 (渲染 measureAndWrap 返回的 Segments)
    rowLayouts.forEach((cellLines, colIndex) => {
      const cellX = CONFIG.padding + (colIndex * colWidth) + cellPadding;
      let cellY = currentY + cellPadding; // 初始文字Y坐标
      
      // 垂直居中优化：如果当前单元格行数少于最大行数
      if (cellLines.length < maxLinesInRow) {
          const contentHeight = cellLines.length * lineHeight;
          const totalContentHeight = maxLinesInRow * lineHeight;
          cellY += (totalContentHeight - contentHeight) / 2;
      }

      cellLines.forEach((line) => {
        let lineX = cellX;
        // 如果是表头，文字居中
        if (isHeader) {
            const lineWidth = line.reduce((acc, seg) => acc + ctx.measureText(seg.text).width, 0);
            lineX = CONFIG.padding + (colIndex * colWidth) + (colWidth - lineWidth) / 2;
        }

        line.forEach(seg => {
            ctx.font = getFont(isHeader || seg.bold, fontSize);
            // 表头强制使用主色，普通行使用 seg.color (红/绿/黑)
            ctx.fillStyle = isHeader ? CONFIG.primaryColor : (seg.color || '#333333');
            ctx.textBaseline = 'top';
            ctx.fillText(seg.text, lineX, cellY);
            lineX += ctx.measureText(seg.text).width;
        });
        cellY += lineHeight;
      });
    });

    currentY += rowHeight;
  });

  ctx.restore(); // 恢复 Context

  return currentY - startY; 
};

const drawRoundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) => {
  ctx.beginPath(); ctx.moveTo(x + radius, y); ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius); ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height); ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius); ctx.lineTo(x, y + radius); ctx.quadraticCurveTo(x, y, x + radius, y); ctx.closePath();
};

const drawHeader = (ctx: CanvasRenderingContext2D, assets: GlobalAssets, sentiment?: string | null) => {
  const h = 160;
  ctx.fillStyle = CONFIG.primaryColor;
  ctx.fillRect(0, 0, CONFIG.canvasWidth, h);
  ctx.fillStyle = CONFIG.accentColor;
  ctx.fillRect(0, h, CONFIG.canvasWidth, 6);

  const logoX = CONFIG.padding, logoY = 40;
  
  const capsuleText = "数据来自公·众·号：天天精选股";
  ctx.font = getFont(false, 20);
  const textMetrics = ctx.measureText(capsuleText);
  const textWidth = textMetrics.width;
  const capPadX = 16;
  const capH = 36;
  const capW = textWidth + (capPadX * 2);
  const capX = CONFIG.canvasWidth - CONFIG.padding - capW;
  const capY = 20;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  drawRoundedRect(ctx, capX, capY, capW, capH, capH / 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(capsuleText, capX + capPadX, capY + (capH / 2) + 2);
  ctx.textBaseline = 'alphabetic';

  if (assets.logoImg) {
    ctx.save(); ctx.beginPath();
    ctx.arc(logoX + 40, logoY + 40, 40, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
    ctx.drawImage(assets.logoImg, logoX, logoY, 80, 80); ctx.restore();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(logoX + 40, logoY + 40, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center';
    ctx.font = getFont(false, 14); ctx.fillText("上传头像", logoX + 40, logoY + 45);
  }

  ctx.font = getFont(true, 56); ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left';
  ctx.fillText(CONFIG.appName, logoX + 100, logoY + 60);
  
  if (sentiment) {
      let sentimentText = "";
      let sentimentColor = "";
      if (sentiment === 'positive') { sentimentText = "📈 市场情绪：看多 (Bullish)"; sentimentColor = "#FFEB3B"; }
      else if (sentiment === 'negative') { sentimentText = "📉 市场情绪：看空 (Bearish)"; sentimentColor = "#81D4FA"; }
      else { sentimentText = "⚖️ 市场情绪：中性 (Neutral)"; sentimentColor = "#E0E0E0"; }

      ctx.font = getFont(true, 24);
      ctx.fillStyle = sentimentColor;
      ctx.fillText(sentimentText, logoX + 104, logoY + 95);
  } else {
      ctx.font = getFont(false, 24); ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText("AI DRIVEN FINANCIAL REPORT", logoX + 104, logoY + 95);
  }

  const d = new Date();
  ctx.textAlign = 'right';
  ctx.font = getFont(true, 60);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillText(`${d.getMonth() + 1}/${d.getDate()}`, 710, 110);
  ctx.font = getFont(false, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(`${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}  星期${"日一二三四五六".charAt(d.getDay())}`, 710, 140);
};

const drawFooter = (ctx: CanvasRenderingContext2D, startY: number, assets: GlobalAssets, footerConfig: FooterConfig) => {
  const h = CONFIG.footerHeight;
  
  const bgGrad = ctx.createLinearGradient(0, startY, 0, startY + h);
  bgGrad.addColorStop(0, CONFIG.primaryColor);
  bgGrad.addColorStop(1, CONFIG.secondaryColor);
  
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, startY, CONFIG.canvasWidth, h);

  ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';
  ctx.fillRect(0, startY, CONFIG.canvasWidth, 1);
  const lineGrad = ctx.createLinearGradient(0, startY, CONFIG.canvasWidth, startY);
  lineGrad.addColorStop(0, CONFIG.primaryColor);
  lineGrad.addColorStop(0.5, '#FFE082');
  lineGrad.addColorStop(1, CONFIG.primaryColor);
  ctx.fillStyle = lineGrad;
  ctx.fillRect(0, startY, CONFIG.canvasWidth, 2);

  const leftX = CONFIG.padding;
  ctx.textAlign = 'left';
  
  ctx.font = getFont(true, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.2)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;
  ctx.fillText(footerConfig.sloganMain, leftX, startY + 60);
  ctx.shadowColor = 'transparent';

  ctx.font = getFont(false, 26);
  ctx.fillStyle = '#FFECB3';
  ctx.fillText(footerConfig.sloganSub, leftX, startY + 105);

  const searchBoxY = startY + 135;
  const searchBoxH = 60;
  const searchBoxW = 380;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  drawRoundedRect(ctx, leftX, searchBoxY, searchBoxW, searchBoxH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = getFont(false, 24);
  ctx.textBaseline = 'middle';
  const searchIcon = "🔍";
  ctx.fillText(searchIcon, leftX + 20, searchBoxY + searchBoxH/2 + 2);
  ctx.font = getFont(true, 24);
  ctx.fillText(footerConfig.searchText, leftX + 60, searchBoxY + searchBoxH/2 + 2);
  ctx.textBaseline = 'alphabetic';

  const btnY = searchBoxY + searchBoxH + 25;
  const btnH = 56;
  const btnW = 380;
  
  const btnGrad = ctx.createLinearGradient(leftX, btnY, leftX + btnW, btnY);
  btnGrad.addColorStop(0, '#FFFFFF');
  btnGrad.addColorStop(0.5, '#FFF8E1');
  btnGrad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = btnGrad;
  drawRoundedRect(ctx, leftX, btnY, btnW, btnH, 28);
  ctx.fill();

  ctx.fillStyle = CONFIG.primaryColor;
  ctx.font = getFont(true, 22);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const btnCenterX = leftX + btnW / 2;
  const btnCenterY = btnY + btnH / 2;
  ctx.fillText(footerConfig.ctaText + " 👉", btnCenterX, btnCenterY);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const imgSize = 160;
  const imgX = CONFIG.canvasWidth - imgSize - 40;
  const imgY = startY + (h - imgSize) / 2 - 20;
  const imgCenterX = imgX + imgSize / 2;

  if (footerConfig.showAvatarAtBottom) {
    ctx.save();
    const glowGrad = ctx.createRadialGradient(imgCenterX, imgY + imgSize/2, imgSize/2 * 0.8, imgCenterX, imgY + imgSize/2, imgSize/2 * 1.5);
    glowGrad.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
    glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(imgX - 40, imgY - 40, imgSize + 80, imgSize + 80);
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  if (footerConfig.showAvatarAtBottom) {
    ctx.arc(imgCenterX, imgY + imgSize/2, imgSize/2, 0, Math.PI * 2);
  } else {
    ctx.rect(imgX, imgY, imgSize, imgSize);
  }
  ctx.clip();
  if (footerConfig.showAvatarAtBottom && assets.logoImg) {
      ctx.drawImage(assets.logoImg, imgX, imgY, imgSize, imgSize);
  } else if (!footerConfig.showAvatarAtBottom && (assets.processedQrImg || assets.qrImg)) {
       ctx.fillStyle = '#FFFFFF'; ctx.fillRect(imgX, imgY, imgSize, imgSize);
       const qr = assets.processedQrImg || assets.qrImg;
       if (qr) {
         const qrPadding = 8;
         const sourceWidth = qr.naturalWidth || qr.width || 1;
         const sourceHeight = qr.naturalHeight || qr.height || 1;
         const maxQrSize = imgSize - (qrPadding * 2);
         const scale = Math.min(maxQrSize / sourceWidth, maxQrSize / sourceHeight);
         const drawWidth = sourceWidth * scale;
         const drawHeight = sourceHeight * scale;
         const drawX = imgX + (imgSize - drawWidth) / 2;
         const drawY = imgY + (imgSize - drawHeight) / 2;
         ctx.drawImage(qr, drawX, drawY, drawWidth, drawHeight);
       }
  } else {
      ctx.fillStyle = '#F0F0F0';
      ctx.fillRect(imgX, imgY, imgSize, imgSize);
      ctx.fillStyle = '#999';
      ctx.textAlign = 'center';
      ctx.font = getFont(false, 20);
      ctx.fillText(footerConfig.showAvatarAtBottom ? "无头像" : "无二维码", imgCenterX, imgY + imgSize/2);
  }
  ctx.restore();

  ctx.beginPath();
  if (footerConfig.showAvatarAtBottom) {
    ctx.arc(imgCenterX, imgY + imgSize/2, imgSize/2, 0, Math.PI * 2);
  } else {
    ctx.rect(imgX, imgY, imgSize, imgSize);
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  const badgeText = footerConfig.avatarLabel;
  ctx.font = getFont(true, 20);
  const badgeTextWidth = ctx.measureText(badgeText).width;
  const badgePaddingX = 16;
  const badgeIconSize = 14;
  const badgeIconGap = 6;
  const badgeH = 34;
  const badgeW = badgeTextWidth + (badgePaddingX * 2) + badgeIconSize + badgeIconGap;
  const badgeX = imgCenterX - badgeW / 2;
  const badgeY = imgY + imgSize + 15;

  const badgeGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + badgeH);
  badgeGrad.addColorStop(0, '#FFF3E0');
  badgeGrad.addColorStop(1, '#FFD54F');
  ctx.fillStyle = badgeGrad;
  
  ctx.beginPath();
  const r = badgeH / 2;
  ctx.moveTo(badgeX + r, badgeY);
  ctx.lineTo(badgeX + badgeW - r, badgeY);
  ctx.arcTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + r, r);
  ctx.arcTo(badgeX + badgeW, badgeY + badgeH, badgeX + badgeW - r, badgeY + badgeH, r);
  ctx.lineTo(badgeX + r, badgeY + badgeH);
  ctx.arcTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - r, r);
  ctx.arcTo(badgeX, badgeY, badgeX + r, badgeY, r);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 1;
  ctx.strokeStyle = '#FFC107';
  ctx.stroke();

  const iconX = badgeX + badgePaddingX;
  const iconY = badgeY + badgeH / 2;
  
  ctx.fillStyle = '#B71C1C';
  ctx.beginPath();
  ctx.arc(iconX + badgeIconSize/2, iconY, badgeIconSize/2, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(iconX + 3, iconY);
  ctx.lineTo(iconX + 6, iconY + 3);
  ctx.lineTo(iconX + 11, iconY - 2);
  ctx.stroke();

  ctx.fillStyle = '#B71C1C';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = getFont(true, 18);
  ctx.fillText(badgeText, iconX + badgeIconSize + badgeIconGap, iconY + 1);
  
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
};

export const drawPosterOnCanvas = (canvas: HTMLCanvasElement, poster: Poster, assets: GlobalAssets, footerConfig: FooterConfig) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = CONFIG.canvasWidth;
  canvas.height = poster.canvasHeight || 1200;

  ctx.fillStyle = CONFIG.backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawHeader(ctx, assets, poster.sentiment);

  let y = CONFIG.headerHeight + 40;
  ctx.textAlign = 'left';
  const contentW = CONFIG.canvasWidth - (CONFIG.padding * 2);

  const cleanText = (poster.content || "").replace(/【?免责声明.*$/s, '').trim();
  
  const blocks = parseContentToBlocks(cleanText);
  let titleFound = false;

  blocks.forEach(block => {
    if (block.type === 'table') {
        const tableHeight = drawTable(ctx, block.rows, y, contentW);
        y += tableHeight + 40;
        return;
    }

    const para = block.content;
    if (!para.trim()) {
      y += 20;
      return;
    }

    let isBigTitle = false;
    if (!titleFound) { isBigTitle = true; titleFound = true; }
    else { isBigTitle = para.startsWith('【'); }

    const plainPara = para.replace(/\*\*|__|`/g, '');
    const isMarkdownHeader = /^#{1,6}\s/.test(para);
    const isHeader = !isBigTitle && (
      /^([一二三四五六七八九十]+、|[0-9]+\.|[0-9]+、|（[一二三四五六七八九十]+）)/.test(plainPara) ||
      isMarkdownHeader
    );

    if (isBigTitle) {
      const cleanTitle = para.replace(/【|】/g, '').replace(/\*\*/g, '');
      const lines = measureAndWrap(ctx, cleanTitle, contentW - 20, 42, true);
      const startY = y + 10;
      const barHeight = lines.length * 52 - 10;
      ctx.fillStyle = CONFIG.primaryColor;
      ctx.fillRect(CONFIG.padding, startY, 8, barHeight);

      lines.forEach((line: TextLine) => {
        let x = CONFIG.padding + 25;
        line.forEach((seg: Segment) => {
          ctx.font = getFont(true, 42);
          ctx.fillStyle = '#000000';
          ctx.fillText(seg.text, x, y + 48);
          x += ctx.measureText(seg.text).width;
        });
        y += 52;
      });
      y += 40;
    } else if (isHeader) {
      y += 30;
      ctx.fillStyle = CONFIG.primaryColor;
      ctx.fillRect(CONFIG.padding, y + 6, 6, 26);
      
      let headerText = para;
      if (isMarkdownHeader) {
        headerText = para.replace(/^#{1,6}\s+/, '').trim();
      }

      const headerLines = measureAndWrap(ctx, headerText, contentW, 34);
      headerLines.forEach((line: TextLine) => {
        let x = CONFIG.padding + 16;
        line.forEach((seg: Segment) => {
          ctx.font = getFont(true, 34);
          ctx.fillStyle = '#111111';
          ctx.fillText(seg.text, x, y + 30);
          x += ctx.measureText(seg.text).width;
        });
      });
      y += 40;
    } else {
      const bodyLines = measureAndWrap(ctx, para, contentW, 30);
      bodyLines.forEach((line: TextLine) => {
        let x = CONFIG.padding;
        // ✨ 修复标注歪行：将圆点 Y 坐标从 y+18 调整为 y+12，使其视觉居中
        if (line.isBulletHead) {
          ctx.fillStyle = CONFIG.primaryColor;
          ctx.beginPath(); ctx.arc(x + 10, y + 12, 4, 0, Math.PI * 2); ctx.fill();
          x += 30;
        } else if (line.isBulletBody) x += 30;

        line.forEach((seg: Segment) => {
          ctx.font = getFont(seg.bold, 30);
          ctx.fillStyle = seg.color || CONFIG.textColor;
          ctx.textBaseline = 'alphabetic'; // 确保基线正确
          ctx.fillText(seg.text, x, y + 20);
          x += ctx.measureText(seg.text).width;
        });
        y += CONFIG.lineHeight;
      });
    }
  });

  y += 20;
  ctx.font = getFont(false, 22);
  ctx.fillStyle = '#AAAAAA';
  const disclaimerLines = measureAndWrap(ctx, CONFIG.disclaimerText, contentW, 22);
  disclaimerLines.forEach((line: TextLine) => {
    let x = CONFIG.padding;
    line.forEach((seg: Segment) => {
      ctx.fillText(seg.text, x, y);
      x += ctx.measureText(seg.text).width;
    });
    y += 32;
  });

  drawFooter(ctx, canvas.height - CONFIG.footerHeight, assets, footerConfig);
};

export const calculatePosterHeight = (poster: Omit<Poster, 'canvasHeight' | 'id' | 'status'>): number => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return 1400;

    const contentW = CONFIG.canvasWidth - (CONFIG.padding * 2);
    const cleanText = (poster.content || "").replace(/【?免责声明.*$/s, '').trim();
    
    const blocks = parseContentToBlocks(cleanText);
    let contentTotalH = 0;
    let titleFound = false;

    blocks.forEach(block => {
        if (block.type === 'table') {
            const tableH = drawTable(ctx, block.rows, 0, contentW);
            contentTotalH += tableH + 40;
            return;
        }

        const para = block.content;
        if (!para.trim()) {
            contentTotalH += 20;
            return;
        }

        let isBigTitle = false;
        if (!titleFound) { isBigTitle = true; titleFound = true; }
        else { isBigTitle = para.startsWith('【'); }

        const plainPara = para.replace(/\*\*|__|`/g, '');
        const isMarkdownHeader = /^#{1,6}\s/.test(para);
        const isHeader = !isBigTitle && (
            /^([一二三四五六七八九十]+、|[0-9]+\.|[0-9]+、|（[一二三四五六七八九十]+）)/.test(plainPara) ||
            isMarkdownHeader
        );

        if (isBigTitle) {
            const cleanTitle = para.replace(/【|】/g, '').replace(/\*\*/g, '');
            const lines = measureAndWrap(ctx, cleanTitle, contentW - 20, 42, true);
            contentTotalH += (lines.length * 52) + 40;
        } else if (isHeader) {
            contentTotalH += 70;
        } else {
            const bodyLines = measureAndWrap(ctx, para, contentW, 30);
            contentTotalH += bodyLines.length * CONFIG.lineHeight;
        }
    });

    const disclaimerLines = measureAndWrap(ctx, CONFIG.disclaimerText, contentW, 22);
    const disclaimerSectionHeight = 20 + (disclaimerLines.length * 32) + 30;

    const totalHeight = CONFIG.headerHeight + 40 + contentTotalH + disclaimerSectionHeight + CONFIG.footerHeight;

    return Math.ceil(totalHeight);
};
