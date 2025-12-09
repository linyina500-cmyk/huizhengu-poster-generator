
export interface Poster {
  id: string;
  stockName: string;
  content: string;
  status: 'idle' | 'generating' | 'ready' | 'error';
  canvasHeight: number;
  error?: string;
  sentiment?: 'positive' | 'negative' | 'neutral' | null;
}

export interface GlobalAssets {
  logoImg: HTMLImageElement | null;
  qrImg: HTMLImageElement | null;
  processedQrImg: HTMLImageElement | null;
}

export interface FooterConfig {
  sloganMain: string;
  sloganSub: string;
  ctaText: string;
  searchText: string;
  avatarLabel: string;
  showAvatarAtBottom: boolean;
}

export interface Segment {
  text: string;
  bold: boolean;
  color: string;
  isBulletLine: boolean;
}

export interface TextLine extends Array<Segment> {
  isBulletHead?: boolean;
  isBulletBody?: boolean;
}
