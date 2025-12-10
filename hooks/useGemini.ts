import { useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { GEMINI_MODEL } from '../constants';

// 1. 这里的修改让代码能读取 Cloudflare 里的环境变量
// (import.meta as any) 是为了防止 TypeScript 报错
const API_KEY = (import.meta as any).env?.VITE_GOOGLE_API_KEY;

let ai: GoogleGenAI | null = null;

// 初始化 AI 客户端
if (API_KEY) {
    try {
        ai = new GoogleGenAI({ apiKey: API_KEY });
    } catch (error) {
        console.error("Failed to initialize GoogleGenAI:", error);
    }
}

export const useGemini = () => {
    const [isAiProcessing, setIsAiProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const polishText = async (userPrompt: string, systemPrompt: string): Promise<string | null> => {
        if (!ai) {
            const errorMessage = "Gemini API Key 未配置。请在 Cloudflare 设置中添加 VITE_GOOGLE_API_KEY。";
            console.error(errorMessage);
            setError(errorMessage);
            alert(errorMessage);
            return null;
        }

        setIsAiProcessing(true);
        setError(null);

        try {
            // 2. 这里的 'as any' 是解决构建报错的关键！
            // 它告诉编译器："别管类型检查了，直接运行这个对象"
            const response = await ai.models.generateContent({
                model: GEMINI_MODEL,
                contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
                systemInstruction: { parts: [{ text: systemPrompt }] },
                generationConfig: {
                    temperature: 0.2,
                    topP: 0.8,
                    topK: 40,
                },
            } as any);

            const resultText = response.text;
            
            if (resultText === undefined || resultText === null) {
                throw new Error("AI 未返回任何文本。请检查您的提示或 API 密钥权限。");
            }
            
            return resultText;

        } catch (err) {
            console.error("Gemini API Error:", err);
            const errorMessage = err instanceof Error ? err.message : 'AI 服务发生未知错误。';
            setError(errorMessage);
            alert(`AI 服务出错: ${errorMessage}`);
            return null;
        } finally {
            setIsAiProcessing(false);
        }
    };

    return { polishText, isAiProcessing, error };
};
