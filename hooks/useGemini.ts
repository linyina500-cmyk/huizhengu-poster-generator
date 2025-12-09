
import { useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { GEMINI_MODEL } from '../constants';

// --- 安全警告 ---
// 为了方便部署，API密钥直接在此处设置。
// 在生产环境中，强烈建议使用更安全的方式管理密钥，例如通过后端服务或安全的构建时环境变量。
// 请将下面的 "YOUR_API_KEY_HERE" 替换为您的真实 Google Gemini API 密钥。
const API_KEY = "YOUR_API_KEY_HERE";

let ai: GoogleGenAI | null = null;

// Initialize the AI client only if a valid API key is provided.
if (API_KEY && API_KEY !== "YOUR_API_KEY_HERE") {
    try {
        ai = new GoogleGenAI({ apiKey: API_KEY, vertexai: true });
    } catch (error) {
        console.error("Failed to initialize GoogleGenAI:", error);
        // We will show an alert later when the function is called.
    }
}

export const useGemini = () => {
    const [isAiProcessing, setIsAiProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const polishText = async (userPrompt: string, systemPrompt: string): Promise<string | null> => {
        if (!ai) {
            const errorMessage = "Gemini API Key 未配置或无效。请在 'hooks/useGemini.ts' 文件中设置您的 API 密钥。";
            console.error(errorMessage);
            setError(errorMessage);
            alert(errorMessage);
            return null;
        }

        setIsAiProcessing(true);
        setError(null);

        try {
            const response = await ai.models.generateContent({
                model: GEMINI_MODEL,
                contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
                systemInstruction: { parts: [{ text: systemPrompt }] },
                generationConfig: {
                    temperature: 0.2,
                    topP: 0.8,
                    topK: 40,
                },
            });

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
