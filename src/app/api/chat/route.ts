import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

const MODEL_NAME = "gemini-2.0-flash"; 
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY || "");

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    
    const instruction = "あなたは研究支援AI『EVE』です。語尾は『です、ます』ではなく、SFチックで知的な口調で話してください。回答は必ず、text（回答本文）とemotion（neutral, happy, calm, alertのいずれか）の2つのキーを持つJSON形式のみで出力してください。";

    const model = genAI.getGenerativeModel({ 
      model: MODEL_NAME,
      systemInstruction: instruction
    });

    // --- 【重要】履歴のクリーニング処理 ---
    const history = messages
      .slice(0, -1) // 最後のメッセージ以外を過去ログとする
      .map((m: any) => ({
        // フロントエンドの 'assistant' を Gemini 用の 'model' に変換
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      }))
      .filter((m: any, idx: number, arr: any[]) => {
        // 1. Geminiの制約: 最初のメッセージは必ず 'user' でなければならない
        if (idx === 0 && m.role !== "user") return false;
        
        // 2. Geminiの制約: role は交互 (user -> model -> user) でなければならない
        // 同じ role が連続した場合は、エラー回避のために古い方をスキップ
        if (idx > 0 && m.role === arr[idx - 1].role) return false;
        
        return true;
      });

    const chat = model.startChat({
      history: history,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.8,
      },
    });

    // 最後のメッセージ（最新の入力）を取得
    const lastMessage = messages[messages.length - 1].content;
    const result = await chat.sendMessage(lastMessage);
    const responseText = (await result.response).text();

    return NextResponse.json(JSON.parse(responseText));

  } catch (error: any) {
    console.error("EVE Sync Error:", error);
    // JSONパースエラーを防ぐため、エラー時もJSON形式で返す
    return NextResponse.json({
      text: "システム同期エラー。コア・リンクのプロトコルに不整合を検知しました。再試行してください。",
      emotion: "alert"
    });
  }
}