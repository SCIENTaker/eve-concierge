"use client";
import { useState, useEffect, useRef } from "react";

interface Knowledge {
  id: string;
  name: string;
  summary: string;
  glossary: string;
  date: string;
}

export default function Home() {
  const [view, setView] = useState<"chat" | "knowledge">("chat");
  const [mode, setMode] = useState<"discussion" | "research">("discussion");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([
    { role: "assistant", content: "EVE CORE システム、同期完了。マスター、指示を。" }
  ]);
  const [status, setStatus] = useState("neutral");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [knowledgeList, setKnowledgeList] = useState<Knowledge[]>([]);
  
  // 選択モード用のState
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);

  const [hasMounted, setHasMounted] = useState(false);
  const recognitionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isProcessing]);

  const emotionConfig: any = {
    neutral: { color: "bg-gray-900", glow: "shadow-cyan-500/50", pitch: 1.0, rate: 1.1 },
    happy:   { color: "bg-blue-900", glow: "shadow-blue-400/80", pitch: 1.3, rate: 1.2 },
    calm:    { color: "bg-emerald-900", glow: "shadow-emerald-500/40", pitch: 0.8, rate: 0.9 },
    alert:   { color: "bg-red-950", glow: "shadow-red-600/100", pitch: 1.1, rate: 1.4 }
  };

  const speak = (text: string, emotion: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ja-JP";
    utterance.pitch = emotionConfig[emotion]?.pitch || 1.0;
    utterance.rate = emotionConfig[emotion]?.rate || 1.1;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  // 選択モードの切り替え
  const toggleSelection = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  // ★重要: 選択された知識に基づくクロス・シナプス実行
  const executeSynapse = async () => {
    const targets = knowledgeList.filter(k => selectedIds.includes(k.id));
    if (targets.length < 2) {
      speak("融合には2つ以上のKnowledgeを選択してください。", "alert");
      return;
    }

    setIsProcessing(true);
    setStatus("happy");
    setView("chat"); // チャット画面に戻る

    const knowledgePrompt = targets.map((k, i) => `【知識${i+1}: ${k.name}】\n${k.summary}`).join("\n\n");
    const synapsePrompt = `[CROSS-SYNTHESIS MISSION] 以下の選択された複数の知識を衝突・融合させ、新たな「第3の仮説」を提唱せよ。\n\n${knowledgePrompt}`;

    const userLog = { role: "user", content: `選択した${targets.length}件のKnowledgeからクロス・シナプスを実行。` };
    setMessages(prev => [...prev, userLog]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages.slice(-6), userLog, { role: "user", content: synapsePrompt }] }),
      });
      const data = await response.json();
      setMessages(prev => [...prev, { role: "assistant", content: `[SYNAPSE_CORE_STIMULATED]\n\n${data.text}` }]);
      speak("複数の事象が結合し、新たな特異点を検知しました。", "happy");
      
      // リセット
      setIsSelectionMode(false);
      setSelectedIds([]);
    } catch (error) { console.error(error); }
    finally { setIsProcessing(false); }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;
    const userMsg = { role: "user", content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsProcessing(true);

    try {
      let promptForAI = text;
      if (mode === "research") {
        promptForAI = `あなたは高度自律調査官EVEです。トピック: ${text} について調査し要約してください。`;
      } else if (knowledgeList.length > 0) {
        const searchTerms = text.toLowerCase().split(/\s+/);
        const topKnowledge = knowledgeList
          .map(k => ({ ...k, score: searchTerms.filter(t => (k.name + k.summary).toLowerCase().includes(t)).length }))
          .filter(k => k.score > 0)
          .sort((a, b) => b.score - a.score).slice(0, 2);

        if (topKnowledge.length > 0) {
          const context = topKnowledge.map(k => `【Knowledge: ${k.name}】\n${k.summary}`).join("\n\n");
          promptForAI = `${context}\n\n質問: ${text}`;
        }
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages.slice(-10), userMsg, { role: "user", content: promptForAI }] }),
      });
      const data = await response.json();

      if (mode === "research") {
        const newEntry: Knowledge = {
          id: Math.random().toString(36).substr(2, 9),
          name: text.substring(0, 15),
          summary: data.text.trim(),
          glossary: "AUTO_RESEARCH",
          date: new Date().toLocaleString()
        };
        setKnowledgeList(prev => [newEntry, ...prev]);
        setMessages(prev => [...prev, { role: "assistant", content: `[DEEP_RESEARCH_COMPLETE]:\n\n${data.text}` }]);
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: data.text }]);
        setStatus(data.emotion);
        speak(data.text, data.emotion);
      }
    } catch (error) { console.error(error); }
    finally { setIsProcessing(false); }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    try {
      let fullText = await file.text();
      const summaryRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: `要約してください:\n\n${fullText.substring(0, 3000)}` }] }),
      });
      const summaryData = await summaryRes.json();
      const newEntry: Knowledge = {
        id: Math.random().toString(36).substr(2, 9),
        name: file.name,
        summary: summaryData.text.trim(),
        glossary: "FILE_ANALYSIS",
        date: new Date().toLocaleString()
      };
      setKnowledgeList(prev => [newEntry, ...prev]);
      setMessages(prev => [...prev, { role: "assistant", content: `[KNOWLEDGE_INTEGRATED]: ${file.name}` }]);
    } catch (err) { console.error(err); } finally { setIsProcessing(false); }
  };

  const toggleListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (isListening) { recognitionRef.current?.stop(); } else {
      if (!recognitionRef.current) {
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.lang = "ja-JP";
        recognitionRef.current.onresult = (e: any) => sendMessage(e.results[0][0].transcript);
        recognitionRef.current.onend = () => setIsListening(false);
      }
      recognitionRef.current.start(); setIsListening(true);
    }
  };

  if (!hasMounted) return <div className="min-h-screen bg-black" />;
  const currentStyle = emotionConfig[status] || emotionConfig.neutral;

  return (
    <main className={`flex h-screen flex-col transition-colors duration-1000 ${currentStyle.color} text-white font-sans overflow-hidden`}>
      <nav className="flex-none flex items-center justify-between px-8 py-6 z-50 bg-black/20 backdrop-blur-md border-b border-white/5">
        <div className="flex gap-4">
          <button onClick={() => {setView("chat"); setIsSelectionMode(false);}} className={`px-8 py-2 rounded-full font-mono text-[10px] transition-all ${view === "chat" ? "bg-cyan-500 text-black font-bold" : "bg-white/5 text-gray-400"}`}>COMM_LINK</button>
          <button onClick={() => setView("knowledge")} className={`px-8 py-2 rounded-full font-mono text-[10px] transition-all ${view === "knowledge" ? "bg-cyan-500 text-black font-bold" : "bg-white/5 text-gray-400"}`}>KNOWLEDGE ({knowledgeList.length})</button>
        </div>
        
        <div className="flex gap-4 items-center">
          {isSelectionMode ? (
            <div className="flex gap-2">
              <button onClick={() => {setIsSelectionMode(false); setSelectedIds([]);}} className="px-6 py-2 rounded-full bg-white/10 text-gray-400 font-mono text-[10px]">CANCEL</button>
              <button onClick={executeSynapse} className="px-6 py-2 rounded-full bg-cyan-500 text-black font-bold font-mono text-[10px] animate-pulse">EXECUTE_SYNAPSE ({selectedIds.length})</button>
            </div>
          ) : (
            view === "chat" && (
              <button onClick={() => {setView("knowledge"); setIsSelectionMode(true);}} className="px-6 py-2 rounded-full border border-cyan-500/50 text-cyan-400 font-mono text-[10px] hover:bg-cyan-500 hover:text-black transition-all">START_SYNAPSE</button>
            )
          )}

          <div className="flex items-center gap-4 bg-black/40 px-4 py-1.5 rounded-full border border-white/10">
            <span className={`font-mono text-[9px] ${mode === "discussion" ? "text-cyan-400" : "text-gray-600"}`}>DISCUSSION</span>
            <button onClick={() => setMode(mode === "discussion" ? "research" : "discussion")} className="w-10 h-5 bg-gray-700 rounded-full relative transition-all">
              <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${mode === "research" ? "left-6 bg-cyan-400 shadow-[0_0_10px_#22d3ee]" : "left-1"}`} />
            </button>
            <span className={`font-mono text-[9px] ${mode === "research" ? "text-cyan-400" : "text-gray-600"}`}>RESEARCH</span>
          </div>
        </div>
      </nav>

      <div className="flex-1 flex flex-col px-4 md:px-8 max-w-[1100px] w-full mx-auto overflow-hidden relative">
        {view === "chat" ? (
          <div className="flex-1 flex flex-col min-h-0 pt-4 pb-4">
            <div className={`flex-1 border border-white/10 rounded-[2.5rem] p-8 overflow-y-auto mb-6 backdrop-blur-md bg-black/40 shadow-2xl ${currentStyle.glow} custom-scrollbar`}>
              {messages.map((m, idx) => (
                <div key={idx} className={`mb-6 ${m.role === "user" ? "text-right" : "text-left"}`}>
                  <div className={`inline-block px-6 py-3 rounded-[1.5rem] max-w-[85%] whitespace-pre-wrap ${m.role === "user" ? "bg-cyan-600 shadow-lg shadow-cyan-900/20" : "bg-white/5 border border-white/10 text-cyan-50"}`}>
                    <p className="text-sm md:text-base leading-relaxed">{m.content}</p>
                  </div>
                </div>
              ))}
              {isProcessing && (
                <div className="flex items-center gap-2 mt-2 ml-4">
                  <div className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-ping"></div>
                  <div className="text-cyan-400 font-mono text-[10px] tracking-widest uppercase">EVE Analyzing...</div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={(e) => {e.preventDefault(); if(input.trim()) sendMessage(input);}} className="flex-none flex items-center gap-3 bg-black/60 p-2 rounded-full border border-white/20 shadow-2xl mb-4">
              <label className="flex items-center justify-center w-14 h-14 rounded-full hover:bg-white/10 cursor-pointer text-cyan-400"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg><input type="file" className="hidden" onChange={handleFileUpload} accept=".pdf,.txt" /></label>
              <button type="button" onClick={toggleListening} className={`w-14 h-14 rounded-full flex items-center justify-center ${isListening ? "bg-red-500 animate-pulse text-white" : "text-cyan-400 hover:bg-white/5"}`}><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" /></svg></button>
              <input className="flex-1 bg-transparent border-none outline-none text-white px-4 placeholder:text-gray-700 font-medium" value={input} onChange={(e) => setInput(e.target.value)} placeholder={mode === "discussion" ? "対話モード: 質問や相談をどうぞ" : "リサーチモード: 調査・記憶したいトピックを入力"} />
              <button type="submit" className={`px-12 py-4 rounded-full font-bold transition-all ${isSpeaking ? "bg-red-500" : "bg-cyan-500 text-black"}`}>{isSpeaking ? "STOP" : "EXEC"}</button>
            </form>
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 overflow-y-auto py-4 pb-10 custom-scrollbar">
            {knowledgeList.map(k => (
              <div 
                key={k.id} 
                onClick={() => isSelectionMode && toggleSelection(k.id)}
                className={`p-8 rounded-[2rem] backdrop-blur-md transition-all flex flex-col h-[320px] relative border-2 cursor-pointer ${
                  selectedIds.includes(k.id) 
                    ? "border-cyan-400 bg-cyan-500/10 shadow-[0_0_20px_#22d3ee40]" 
                    : "border-white/10 bg-white/5 hover:border-white/30"
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-cyan-400 font-bold leading-tight">{k.name}</h3>
                  {!isSelectionMode && (
                    <button onClick={(e) => {e.stopPropagation(); setKnowledgeList(prev => prev.filter(i => i.id !== k.id));}} className="text-gray-600 hover:text-red-500 transition-colors"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg></button>
                  )}
                  {isSelectionMode && (
                    <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${selectedIds.includes(k.id) ? "bg-cyan-500 border-cyan-500 shadow-[0_0_10px_#22d3ee]" : "border-white/30"}`}>
                      {selectedIds.includes(k.id) && <span className="text-black text-[10px] font-bold">✓</span>}
                    </div>
                  )}
                </div>
                <div className="flex gap-2 mb-4"><span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400">{k.glossary}</span><span className="text-[8px] text-gray-600 font-mono">{k.date}</span></div>
                <p className="text-xs text-gray-300 leading-relaxed overflow-y-auto pr-2 custom-scrollbar">{k.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
      `}</style>
    </main>
  );
}