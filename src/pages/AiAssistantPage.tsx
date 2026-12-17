import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Bot, Send, Trash2, Sparkles, KeyRound, Wrench, User } from 'lucide-react';
import { apiFetch, streamAiChat } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: string[];
  created_at?: string;
}

const SUGGESTED_QUESTIONS = [
  'How much profit did I make this month?',
  'Which products should I restock urgently?',
  'Who owes me the most Udhar money?',
  'Which expenses are unnecessarily high?',
  'Give me a complete business performance report.',
  'आज मेरी दुकान की कुल बिक्री और मुनाफा कितना हुआ?',
  'कौन सा सामान सबसे तेज़ी से बिक रहा है और क्या मँगवाना चाहिए?',
];

export function AiAssistantPage() {
  const { integrations, user } = useAuth();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [activeTools, setActiveTools] = useState<string[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [aiKeyError, setAiKeyError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const [statusRes, histRes] = await Promise.all([
        apiFetch('/api/ai/status'),
        apiFetch('/api/ai/history'),
      ]);
      if (!statusRes.geminiConfigured) {
        setAiKeyError('GEMINI_API_KEY is not configured on the backend server.');
      } else {
        setAiKeyError(null);
      }
      setMessages(histRes.messages || []);
    } catch (err: any) {
      showToast(err?.message || 'Could not load AI chat history', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, activeTools]);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    setInput('');
    setSending(true);
    setActiveTools([]);
    setStreamingText('');

    const optimisticUserMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    let accumulated = '';
    let toolsUsed: string[] = [];

    try {
      await streamAiChat(text, (ev) => {
        if (ev.type === 'tool_call') {
          setActiveTools((prev) => Array.from(new Set([...prev, ev.data.name])));
        } else if (ev.type === 'chunk') {
          accumulated += ev.data;
          setStreamingText(accumulated);
        } else if (ev.type === 'done') {
          toolsUsed = ev.data.toolsUsed || [];
          setMessages((prev) => [
            ...prev,
            {
              id: ev.data.id || `ai-${Date.now()}`,
              role: 'assistant',
              content: ev.data.content || accumulated,
              toolCalls: toolsUsed,
            },
          ]);
          setStreamingText('');
          setActiveTools([]);
        } else if (ev.type === 'error') {
          if (ev.data?.code === 'GEMINI_API_KEY_MISSING' || ev.data?.code === 'GEMINI_API_KEY_INVALID') {
            setAiKeyError(ev.data?.error || 'Gemini API key error.');
          }
          showToast(ev.data?.error || 'AI error', 'error');
        }
      });
    } catch (err: any) {
      if (err?.code === 'GEMINI_API_KEY_MISSING' || err?.code === 'GEMINI_API_KEY_INVALID' || err?.status === 503) {
        setAiKeyError(err?.message || 'Gemini API key is missing or invalid.');
      }
      showToast(err?.message || 'Failed to get AI response', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    try {
      await apiFetch('/api/ai/history', { method: 'DELETE' });
      setMessages([]);
      showToast('Chat history cleared', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to clear chat', 'error');
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] max-h-[860px] gap-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7047E8] to-[#54D6D0] flex items-center justify-center shadow-glow text-white">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#20202A]">AI Business Assistant</h1>
            <p className="text-xs text-slate-500">
              Ask anything in English or Hindi • Connected via live Gemini tool calling to your shop database
            </p>
          </div>
        </div>

        <button
          onClick={handleClearChat}
          disabled={messages.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-600 text-xs font-bold text-slate-600 disabled:opacity-40 self-start sm:self-auto"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear Chat
        </button>
      </div>

      {/* Missing / Invalid API Key Setup Screen */}
      {(aiKeyError || integrations?.geminiConfigured === false) && (
        <div className="rounded-2xl bg-gradient-to-br from-[#37216B] to-[#111118] text-white p-6 border border-[#7047E8]/40 shadow-soft">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#54D6D0]/20 text-[#54D6D0] flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div className="space-y-2.5 flex-1">
              <h2 className="text-lg font-bold">Gemini API Key Configuration Issue</h2>
              <p className="text-sm text-purple-100/90 leading-relaxed">
                {aiKeyError || 'GEMINI_API_KEY is not configured on the backend server.'} VyaparMantra never simulates AI answers with hardcoded replies.
              </p>
              <div className="rounded-xl bg-black/40 border border-white/10 p-3.5 font-mono text-xs space-y-1">
                <p className="text-[#54D6D0]"># Add to .env in your project root and restart the server:</p>
                <p>GEMINI_API_KEY=your_google_gemini_api_key_here</p>
                <p>GEMINI_MODEL=gemini-3.5-flash-lite</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chat Container */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-100 shadow-card flex flex-col overflow-hidden">
        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.length === 0 && !sending && (
            <div className="max-w-2xl mx-auto text-center py-6 space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#7047E8]/10 text-[#7047E8] flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#20202A]">
                  Namaste {user?.fullName?.split(' ')[0] || 'Shopkeeper'}! How can I help your business today?
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  I query your real sales, expenses, inventory, Udhar balances, and invoices before answering.
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSend(q)}
                    className="text-left px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-[#7047E8]/10 hover:border-[#7047E8]/30 text-xs font-semibold text-[#20202A] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  msg.role === 'user'
                    ? 'bg-[#37216B] text-white'
                    : 'bg-gradient-to-br from-[#7047E8] to-[#54D6D0] text-white'
                }`}
              >
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div className={`max-w-[82%] space-y-1.5 ${msg.role === 'user' ? 'items-end flex flex-col' : ''}`}>
                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.toolCalls.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#7047E8]/10 text-[#7047E8] text-[10px] font-bold"
                      >
                        <Wrench className="w-2.5 h-2.5" /> {t}
                      </span>
                    ))}
                  </div>
                )}
                <div
                  className={`rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#7047E8] text-white rounded-tr-sm'
                      : 'bg-[#F6F7FB] text-[#20202A] border border-slate-100 rounded-tl-sm'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            </div>
          ))}

          {/* Live Tool Calling & Streaming Indicator */}
          {sending && (
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7047E8] to-[#54D6D0] text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 animate-pulse" />
              </div>
              <div className="max-w-[82%] space-y-2">
                {activeTools.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeTools.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#54D6D0]/15 text-[#0F9690] text-[11px] font-bold"
                      >
                        <Wrench className="w-3 h-3 animate-spin" /> Fetching {t}...
                      </span>
                    ))}
                  </div>
                )}
                <div className="rounded-2xl rounded-tl-sm px-4 py-3 text-sm bg-[#F6F7FB] border border-slate-100 text-[#20202A] whitespace-pre-wrap">
                  {streamingText || (
                    <span className="inline-flex items-center gap-1.5 text-slate-400">
                      <span className="w-2 h-2 rounded-full bg-[#7047E8] animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-[#7047E8] animate-bounce [animation-delay:0.15s]" />
                      <span className="w-2 h-2 rounded-full bg-[#7047E8] animate-bounce [animation-delay:0.3s]" />
                      Analyzing your shop records...
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/70 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask in English or Hindi (e.g., How much profit did I make today?)"
            disabled={sending}
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 bg-white focus:border-[#7047E8] focus:ring-4 focus:ring-[#7047E8]/10 outline-none text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#7047E8] to-[#5B35D5] text-white text-sm font-bold shadow-glow inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
