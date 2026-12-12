import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { LANGUAGES } from '../i18n/languages';
import type {
  Conversation,
  ConversationMessage,
  LanguageCode,
  ModuleId,
  PendingAssistantAction,
} from '../types';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface VoiceAssistantPageProps {
  language: LanguageCode;
  voiceAutoSpeak: boolean;
  voiceRate: number;
  onLanguageChange: (lang: LanguageCode) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataMutated: () => Promise<void>;
  onNavigate: (module: ModuleId) => void;
}

export function VoiceAssistantPage({
  language,
  voiceAutoSpeak,
  voiceRate,
  onLanguageChange,
  onToast,
  onDataMutated,
  onNavigate,
}: VoiceAssistantPageProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [autoDetect, setAutoDetect] = useState(true);
  const [listening, setListening] = useState(false);
  const [sending, setSending] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState<string>('');
  const [lastReply, setLastReply] = useState<{ text: string; lang: LanguageCode } | null>(null);
  const [followups, setFollowups] = useState<string[]>([]);
  const [confirmingMsgId, setConfirmingMsgId] = useState<number | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition);
  const speechSynthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const loadConversations = async () => {
    try {
      const res = await fetch('/api/assistant/conversations');
      if (res.ok) {
        const data = (await res.json()) as { conversations: Conversation[] };
        setConversations(data.conversations || []);
      }
    } catch {
      // ignore transient error
    }
  };

  const loadMessages = async (convId: number) => {
    try {
      const res = await fetch(`/api/assistant/conversations/${convId}/messages`);
      if (res.ok) {
        const data = (await res.json()) as { messages: ConversationMessage[] };
        setMessages(data.messages || []);
      }
    } catch {
      onToast('error', 'Failed to load conversation messages.');
    }
  };

  useEffect(() => {
    loadConversations();
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (speechSynthSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const speakText = (text: string, lang: LanguageCode) => {
    if (!speechSynthSupported || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LANGUAGES[lang]?.speechLocale || 'en-IN';
      utterance.rate = voiceRate || 1.0;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  };

  const stopSpeaking = () => {
    if (speechSynthSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const submitPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;

    setSending(true);
    setMicError(null);
    setLastQuery(clean);
    setInputText('');

    const optimisticUserMsg: ConversationMessage = {
      id: Date.now(),
      conversation_id: activeConvId || 0,
      role: 'user',
      content: clean,
      language,
      detected_module: 'general',
      action_json: null,
      source_label: 'User Voice/Text',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await fetch('/api/assistant/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          language,
          autoDetect,
          conversationId: activeConvId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant request failed.');
      }

      setActiveConvId(data.conversationId);
      await loadMessages(data.conversationId);
      await loadConversations();

      const replyLang = (data.detectedLanguage || language) as LanguageCode;
      setLastReply({ text: data.replyText, lang: replyLang });
      setFollowups(Array.isArray(data.suggestedFollowups) ? data.suggestedFollowups : []);

      if (voiceAutoSpeak) {
        speakText(data.replyText, replyLang);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach LokMitra AI.';
      onToast('error', msg);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          conversation_id: activeConvId || 0,
          role: 'assistant',
          content: `Request could not be completed: ${msg}`,
          language,
          detected_module: 'system',
          action_json: null,
          source_label: 'Error Notice',
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const startListening = () => {
    if (!speechRecSupported) {
      setMicError('Browser speech recognition is unavailable in this browser. Please type your request below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    stopSpeaking();
    setMicError(null);

    try {
      const SpeechCtor =
        (window as unknown as Record<string, new () => SpeechRecognitionInstance>).SpeechRecognition ||
        (window as unknown as Record<string, new () => SpeechRecognitionInstance>).webkitSpeechRecognition;
      const recognition = new SpeechCtor();
      recognition.lang = LANGUAGES[language]?.speechLocale || 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let finalTranscript = '';

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript;
        }
        finalTranscript = combined;
        setInputText(combined);
      };

      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed') {
          setMicError('Microphone permission denied. Please allow mic access or use text input below.');
        } else if (event.error === 'no-speech') {
          setMicError('No speech detected. Press Retry or type your question.');
        } else {
          setMicError(`Speech recognition error (${event.error}). You can retry or type below.`);
        }
      };

      recognition.onend = () => {
        setListening(false);
        if (finalTranscript.trim()) {
          submitPrompt(finalTranscript.trim());
        }
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      setMicError('Unable to start microphone capture. Please use the text input below.');
    }
  };

  const handleConfirmAction = async (msgId: number, action: PendingAssistantAction) => {
    setConfirmingMsgId(msgId);
    try {
      const res = await fetch('/api/assistant/confirm-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConvId,
          messageId: msgId,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save entry.');
      onToast('success', data.message);
      if (activeConvId) {
        await loadMessages(activeConvId);
      }
      await onDataMutated();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setConfirmingMsgId(null);
    }
  };

  const handleDiscardAction = (msgId: number) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, action_json: null } : m))
    );
    onToast('info', 'Pending entry discarded without saving.');
  };

  const handleDeleteConversation = async (id: number) => {
    await fetch(`/api/assistant/conversations/${id}`, { method: 'DELETE' });
    if (activeConvId === id) {
      setActiveConvId(null);
      setMessages([]);
    }
    await loadConversations();
    onToast('info', 'Conversation deleted.');
  };

  const startNewConversation = () => {
    stopSpeaking();
    setActiveConvId(null);
    setMessages([]);
    setFollowups([]);
    setMicError(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      {/* Left Column: Conversation History */}
      <aside className="rounded-xl border border-[#34252B] bg-[#181316] p-4 flex flex-col max-h-[76vh]">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#34252B]">
          <h2 className="text-sm font-semibold text-white">Conversations</h2>
          <button
            type="button"
            onClick={startNewConversation}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto space-y-1.5">
          {conversations.length === 0 ? (
            <p className="text-xs text-neutral-400 py-4 text-center">
              No saved voice threads yet.
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition-colors ${
                  activeConvId === c.id
                    ? 'bg-[#650D20]/40 border border-[#B5122B]/50 text-white'
                    : 'text-neutral-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveConvId(c.id);
                    loadMessages(c.id);
                  }}
                  className="flex-1 text-left truncate flex items-center gap-2"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="truncate">{c.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteConversation(c.id)}
                  aria-label="Delete conversation"
                  className="opacity-60 hover:opacity-100 text-neutral-400 hover:text-[#E11D3F] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Voice Assistant Stage */}
      <section className="lg:col-span-3 rounded-xl border border-[#34252B] bg-[#181316] flex flex-col min-h-[76vh]">
        {/* Assistant Controls Header */}
        <div className="p-4 border-b border-[#34252B] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-white">LokMitra Voice Companion</h1>
            <p className="text-xs text-neutral-400">
              Speak or type in Kannada, Hindi, Tamil, Telugu, English, or mixed languages
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Assistant language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
            >
              {Object.values(LANGUAGES).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setAutoDetect((prev) => !prev)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                autoDetect
                  ? 'border-[#B5122B] bg-[#650D20]/40 text-white'
                  : 'border-[#34252B] bg-[#09090B] text-neutral-400'
              }`}
            >
              Auto-Detect: {autoDetect ? 'On' : 'Off'}
            </button>

            {speaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop Speaking
              </button>
            )}

            {lastReply && !speaking && (
              <button
                type="button"
                onClick={() => speakText(lastReply.text, lastReply.lang)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:bg-white/5 text-neutral-200 transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#E11D3F]" />
                Replay
              </button>
            )}

            {lastQuery && (
              <button
                type="button"
                onClick={() => submitPrompt(lastQuery)}
                disabled={sending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:bg-white/5 text-neutral-200 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
          </div>
        </div>

        {/* Browser Capability / Mic Error Notice */}
        {(micError || !speechRecSupported) && (
          <div className="mx-4 mt-4 rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                {micError ||
                  'Web Speech Recognition is not supported in this browser. Text input fallback is active.'}
              </span>
            </div>
            {speechRecSupported && (
              <button
                type="button"
                onClick={startListening}
                className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium whitespace-nowrap"
              >
                Retry Mic
              </button>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 p-5 overflow-y-auto space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8">
              <button
                type="button"
                onClick={startListening}
                className={`w-24 h-24 rounded-full flex items-center justify-center transition-transform ${
                  listening
                    ? 'bg-[#E11D3F] scale-105 ring-8 ring-[#E11D3F]/25'
                    : 'bg-gradient-to-br from-[#B5122B] to-[#650D20] hover:scale-105'
                }`}
                aria-label={listening ? 'Stop listening' : 'Start voice input'}
              >
                {listening ? (
                  <MicOff className="w-9 h-9 text-white" />
                ) : (
                  <Mic className="w-9 h-9 text-white" />
                )}
              </button>
              <p className="mt-4 text-base font-semibold text-white">
                {listening
                  ? `Listening in ${LANGUAGES[language].nativeName}...`
                  : 'Tap the microphone and speak naturally'}
              </p>
              <p className="mt-1 text-xs text-neutral-400 max-w-md">
                Ask about today’s shop sales, pending udhaar, mandi tomato prices, work earnings, or log new entries with confirmation.
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-2xl">
                {LANGUAGES[language].samplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => submitPrompt(prompt)}
                    className="px-3 py-2 text-xs rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-neutral-200 transition-colors text-left"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              let parsedAction: PendingAssistantAction | null = null;
              if (m.action_json) {
                try {
                  parsedAction = JSON.parse(m.action_json) as PendingAssistantAction;
                } catch {
                  parsedAction = null;
                }
              }

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#650D20]/60 border border-[#B5122B]/50 text-white'
                        : 'bg-[#09090B] border border-[#34252B] text-neutral-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[11px] text-neutral-400 mb-1">
                      <span>
                        {m.role === 'user' ? 'You' : 'LokMitra AI'}
                        {m.detected_module && m.detected_module !== 'general' && (
                          <>
                            <span className="mx-1.5">·</span>
                            <button
                              type="button"
                              onClick={() => {
                                const mod = m.detected_module as ModuleId;
                                if (['dukaansaathi', 'mandimitra', 'kaamsaathi', 'seekhosaathi', 'exploresaathi'].includes(mod)) {
                                  onNavigate(mod);
                                }
                              }}
                              className="capitalize underline decoration-[#34252B] hover:text-white"
                            >
                              {m.detected_module}
                            </button>
                          </>
                        )}
                      </span>
                      <span>{m.source_label}</span>
                    </div>

                    <p className="whitespace-pre-wrap">{m.content}</p>

                    {m.role === 'assistant' && speechSynthSupported && (
                      <div className="mt-2 pt-2 border-t border-[#34252B]/60 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => speakText(m.content, (m.language as LanguageCode) || language)}
                          className="inline-flex items-center gap-1 text-xs text-neutral-300 hover:text-white transition-colors"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-[#E11D3F]" />
                          Listen
                        </button>
                      </div>
                    )}

                    {/* Financial / Work Confirmation Gate */}
                    {parsedAction && (
                      <div className="mt-3 rounded-lg border border-[#B5122B]/70 bg-[#160609] p-3.5">
                        <div className="text-xs font-semibold text-[#E11D3F]">
                          Confirmation Required Before Saving
                        </div>
                        <p className="mt-1 text-xs text-neutral-200">{parsedAction.summary}</p>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-neutral-300 font-mono tabular-nums">
                          <div>Item: {String(parsedAction.payload.title || '—')}</div>
                          <div>Amount: ₹{Number(parsedAction.payload.amount || 0).toLocaleString('en-IN')}</div>
                          {parsedAction.type === 'add_work_order' && (
                            <div>Received: ₹{Number(parsedAction.payload.paid_amount || 0).toLocaleString('en-IN')}</div>
                          )}
                          <div>Party: {String(parsedAction.payload.customer_or_client || '—')}</div>
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={confirmingMsgId === m.id}
                            onClick={() => handleConfirmAction(m.id, parsedAction!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {confirmingMsgId === m.id ? 'Saving...' : 'Confirm & Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDiscardAction(m.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#34252B] text-neutral-300 hover:text-white transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                            Discard
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start">
              <div className="rounded-xl border border-[#34252B] bg-[#09090B] px-4 py-3 text-xs text-neutral-300">
                Processing your request with LokMitra AI...
              </div>
            </div>
          )}

          {followups.length > 0 && !sending && (
            <div className="flex flex-wrap gap-2 pt-2">
              {followups.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitPrompt(q)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-neutral-300 hover:text-white transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Bottom Voice + Text Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt(inputText);
          }}
          className="p-4 border-t border-[#34252B] bg-[#09090B]/80 rounded-b-xl"
        >
          {listening && (
            <div className="mb-2.5 flex items-center justify-between text-xs text-[#E11D3F]">
              <span className="inline-flex items-center gap-2 font-medium">
                <span className="w-2 h-2 rounded-full bg-[#E11D3F] animate-pulse" />
                Live microphone listening ({LANGUAGES[language].nativeName})... Speak now
              </span>
              <button
                type="button"
                onClick={startListening}
                className="underline text-neutral-300 hover:text-white"
              >
                Stop
              </button>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={startListening}
              aria-label={listening ? 'Stop microphone' : 'Start microphone'}
              className={`shrink-0 p-3 rounded-lg border transition-colors ${
                listening
                  ? 'bg-[#E11D3F] border-[#E11D3F] text-white'
                  : 'bg-[#181316] border-[#34252B] hover:border-[#E11D3F] text-white'
              }`}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-[#E11D3F]" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Ask LokMitra in ${LANGUAGES[language].nativeName} or any mixed language...`}
              className="flex-1 rounded-lg border border-[#34252B] bg-[#181316] px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#E11D3F]"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || sending}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white text-sm font-semibold transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
