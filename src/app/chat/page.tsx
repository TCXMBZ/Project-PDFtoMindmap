'use client';

import React, { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Send,
  Bot,
  User,
  FileText,
  RefreshCw,
  Copy,
  Check,
  Lightbulb,
  Sparkles,
  Loader2,
  Upload,
  AlertCircle,
  MessageSquareText,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import type { ChatMessage, DocumentItem } from '@/types';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useAuth } from '@/hooks/useAuth';
import {
  getUserDocuments,
  getChatHistoryByDocument,
  saveChatHistory,
  clearChatHistory,
} from '@/lib/firestore';

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function nowTimeThai(): string {
  return (
    new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'
  );
}

function buildWelcomeMessage(doc: DocumentItem | null): ChatMessage {
  if (!doc) {
    return {
      id: 'welcome',
      sender: 'ai',
      text: 'สวัสดีครับ! ขณะนี้แชทอยู่ใน **โหมดอ้างอิงเฉพาะเอกสาร**\n\nกรุณาเลือกเอกสารทางด้านซ้าย (หรืออัปโหลดเอกสารใหม่หากยังไม่มีไฟล์) เพื่อให้ผมตอบคำถามเฉพาะจากเนื้อหาในเอกสารนั้นเท่านั้นครับ',
      timestamp: 'พร้อมสนทนา',
      suggestedActions: [],
    };
  }

  const actions =
    doc.topics && doc.topics.length > 0
      ? [
          'สรุปเนื้อหาทั้งหมดแบบกระชับ',
          `อธิบายเรื่อง ${doc.topics[0]} แบบเข้าใจง่าย`,
          ...(doc.topics[1] ? [`สรุปประเด็นสำคัญของ ${doc.topics[1]}`] : []),
        ]
      : [
          'สรุปเนื้อหาทั้งหมดแบบกระชับ',
          'คำสำคัญและแนวคิดหลักของเอกสารนี้คืออะไร',
          'ช่วยออกคำถามทบทวนจากเอกสารนี้ 3 ข้อ',
        ];

  return {
    id: `welcome-${doc.id}`,
    sender: 'ai',
    text: `สวัสดีครับ! ผมพร้อมตอบคำถามเฉพาะจากเนื้อหาในเอกสาร **${doc.name}** เท่านั้น\n\nหากคำถามอยู่นอกเนื้อหาเอกสาร ผมจะแจ้งให้ทราบโดยไม่เดาหรือแต่งข้อมูลเพิ่มเติมครับ`,
    timestamp: 'พร้อมสนทนา',
    suggestedActions: actions.slice(0, 3),
  };
}

function ChatContent() {
  const searchParams = useSearchParams();
  const initialDocParam = searchParams.get('docId');
  const { user, loading: authLoading } = useAuth();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [isLoadingChat, setIsLoadingChat] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clearChatOpen, setClearChatOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedDocIdRef = useRef(selectedDocId);
  const nextMsgIdRef = useRef(1);

  useEffect(() => {
    selectedDocIdRef.current = selectedDocId;
  }, [selectedDocId]);

  const currentDoc = selectedDocId
    ? documents.find((d) => d.id === selectedDocId) || null
    : null;

  // 1. Load user's real documents from Firestore
  useEffect(() => {
    let active = true;
    async function loadDocuments() {
      if (authLoading) return;
      if (!user) {
        if (active) {
          setDocuments([]);
          setSelectedDocId('');
          setIsLoadingDocs(false);
        }
        return;
      }

      setIsLoadingDocs(true);
      try {
        const docs = await getUserDocuments(user.uid);
        if (!active) return;
        setDocuments(docs);

        if (initialDocParam && docs.some((d) => d.id === initialDocParam)) {
          setSelectedDocId(initialDocParam);
        } else if (docs.length > 0) {
          setSelectedDocId(docs[0].id);
        } else {
          setSelectedDocId('');
        }
      } catch (err) {
        console.error('[ChatPage] Failed to load documents:', err);
        if (active) {
          setErrorMsg('ไม่สามารถโหลดรายการเอกสารจาก Firestore ได้ กรุณาลองใหม่อีกครั้ง');
        }
      } finally {
        if (active) setIsLoadingDocs(false);
      }
    }
    loadDocuments();
    return () => {
      active = false;
    };
  }, [user, authLoading, initialDocParam]);

  // 2. Load chat history for the selected document from Firestore
  useEffect(() => {
    let active = true;
    async function loadHistory() {
      if (isLoadingDocs || authLoading) return;
      const docObj = selectedDocId
        ? documents.find((d) => d.id === selectedDocId) || null
        : null;

      if (!user) {
        if (active) {
          setCurrentChatId(null);
          setMessages([buildWelcomeMessage(docObj)]);
        }
        return;
      }

      setIsLoadingChat(true);
      setErrorMsg('');
      try {
        const entry = await getChatHistoryByDocument(user.uid, selectedDocId || null);
        if (!active) return;
        if (entry && entry.messages.length > 0) {
          setCurrentChatId(entry.id);
          setMessages(entry.messages);
        } else {
          setCurrentChatId(entry?.id ?? null);
          setMessages([buildWelcomeMessage(docObj)]);
        }
      } catch (err) {
        console.error('[ChatPage] Failed to load chat history:', err);
        if (active) {
          setCurrentChatId(null);
          setMessages([buildWelcomeMessage(docObj)]);
        }
      } finally {
        if (active) setIsLoadingChat(false);
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [user, authLoading, isLoadingDocs, selectedDocId, documents]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping, scrollToBottom]);

  const quickChips = currentDoc
    ? [
        'สรุปเนื้อหาทั้งหมดแบบกระชับ',
        'คำสำคัญและประเด็นหลักคืออะไร',
        'ออกคำถามทบทวน 3 ข้อ',
      ]
    : [];

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || isTyping) return;

    if (!currentDoc) {
      setErrorMsg('กรุณาเลือกหรืออัปโหลดเอกสารอ้างอิงก่อนส่งคำถาม (โหมดอ้างอิงเฉพาะเอกสาร)');
      return;
    }

    setErrorMsg('');
    const targetDocId = selectedDocId;
    const targetDoc = currentDoc;

    const userMsgId = `user-${nextMsgIdRef.current++}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text,
      timestamp: nowTimeThai(),
    };

    const historyForApi = messages
      .filter((m) => !m.id.startsWith('welcome'))
      .slice(-10)
      .map((m) => ({ sender: m.sender, text: m.text }));

    const nextMessagesWithUser = [...messages, userMsg];
    setMessages(nextMessagesWithUser);
    setInputText('');
    setIsTyping(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          documentContext: targetDoc
            ? {
                name: targetDoc.name,
                overview: targetDoc.overview,
                topics: targetDoc.topics,
                keywords: targetDoc.keywords,
                summary: targetDoc.summary,
                extractedText: targetDoc.extractedText,
              }
            : null,
          history: historyForApi,
        }),
      });

      const rawText = await response.text();
      let data: Record<string, unknown> | null = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          const preview = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
          throw new Error(
            response.ok
              ? 'เซิร์ฟเวอร์ตอบกลับรูปแบบข้อมูลไม่ถูกต้อง'
              : `เซิร์ฟเวอร์เกิดข้อผิดพลาด (${response.status})${preview ? `: ${preview}` : ''}`
          );
        }
      }

      if (!response.ok || !data || typeof data.reply !== 'string') {
        throw new Error(
          (typeof data?.error === 'string' && data.error) ||
            'ไม่สามารถติดต่อ Gemini AI ได้ กรุณาลองใหม่อีกครั้ง'
        );
      }

      const suggestedActions = Array.isArray(data.suggestedActions)
        ? data.suggestedActions.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
        : undefined;

      const aiMsgId = `ai-${nextMsgIdRef.current++}`;
      const aiMsg: ChatMessage = {
        id: aiMsgId,
        sender: 'ai',
        text: data.reply,
        timestamp: nowTimeThai(),
        ...(suggestedActions && suggestedActions.length > 0 ? { suggestedActions } : {}),
      };

      const finalMessages = [...nextMessagesWithUser, aiMsg];
      if (selectedDocIdRef.current === targetDocId) {
        setMessages(finalMessages);
      }

      if (user) {
        try {
          const savedId = await saveChatHistory(
            user.uid,
            targetDocId || null,
            targetDoc ? targetDoc.name : 'AI Study Chat (ทั่วไป)',
            finalMessages,
            selectedDocIdRef.current === targetDocId ? currentChatId : null
          );
          if (selectedDocIdRef.current === targetDocId) {
            setCurrentChatId(savedId);
          }
        } catch (saveErr) {
          console.warn('[ChatPage] Failed to persist chat history:', saveErr);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งข้อความ กรุณาลองใหม่อีกครั้ง';
      setErrorMsg(msg);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleClearChat = () => {
    setClearChatOpen(true);
  };

  const confirmClearChat = async () => {
    const idToDelete = currentChatId;
    setClearChatOpen(false);
    setMessages([buildWelcomeMessage(currentDoc)]);
    setCurrentChatId(null);
    setErrorMsg('');

    if (idToDelete) {
      try {
        await clearChatHistory(idToDelete);
      } catch (err) {
        console.error('[ChatPage] Failed to clear chat history:', err);
        setErrorMsg('ไม่สามารถล้างประวัติแชทบน Firestore ได้ กรุณาลองใหม่อีกครั้ง');
      }
    }
  };

  return (
    <AppLayout noPadding>
      <div className="flex-1 min-h-0 flex gap-4 p-3 sm:p-5">
        {/* Document Selector Sidebar (Desktop) */}
        <aside className="hidden lg:flex w-72 shrink-0 flex-col gw-panel gw-reveal rounded-2xl overflow-hidden">
          <div className="p-4 border-b gw-divider flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl gw-badge flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs font-bold text-[var(--gw-text)]">เอกสารอ้างอิง</h2>
                <p className="text-[11px] text-[var(--gw-text-muted)]">
                  {isLoadingDocs ? 'กำลังโหลด...' : `${documents.length} ไฟล์พร้อมสนทนา`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {/* Strict document grounding notice */}
            <div className="p-3 rounded-xl border border-[var(--gw-border)] bg-[var(--gw-accent-soft)]/50 space-y-1">
              <div className="flex items-center gap-1.5">
                <MessageSquareText className="w-3.5 h-3.5 text-[var(--gw-accent)] shrink-0" />
                <span className="text-[11px] font-bold text-[var(--gw-accent)]">
                  โหมดอ้างอิงเฉพาะเอกสาร
                </span>
              </div>
              <p className="text-[11px] text-[var(--gw-text-muted)] leading-relaxed">
                AI จะตอบคำถามจากเนื้อหาในเอกสารที่คุณเลือกเท่านั้น ไม่เดาหรือดึงความรู้ภายนอกมาเสริม
              </p>
            </div>

            {isLoadingDocs ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[var(--gw-text-muted)]">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--gw-accent)]" />
                <span>กำลังโหลดเอกสารของคุณ...</span>
              </div>
            ) : documents.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[var(--gw-border-strong)] text-center space-y-2.5 mt-2">
                <p className="text-xs font-semibold text-[var(--gw-text)]">ยังไม่มีเอกสารในคลัง</p>
                <p className="text-[11px] text-[var(--gw-text-muted)] leading-relaxed">
                  อัปโหลดไฟล์ PDF, DOCX หรือ TXT เพื่อถาม-ตอบจากเอกสารจริง
                </p>
                <Link
                  href="/documents/upload"
                  className="gw-button-primary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  อัปโหลดเอกสาร
                </Link>
              </div>
            ) : (
              documents.map((doc) => {
                const isSelected = doc.id === selectedDocId;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--gw-accent-soft)] border-[var(--gw-accent)] text-[var(--gw-text)]'
                        : 'border-transparent hover:border-[var(--gw-border)] hover:bg-[var(--gw-accent-soft)]/30 text-[var(--gw-text-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--gw-accent-soft)] text-[var(--gw-accent)]">
                        {doc.fileType}
                      </span>
                      <span className="text-[10px] text-[var(--gw-text-subtle)]">
                        {doc.pageCount} หน้า
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[var(--gw-text)] line-clamp-1">
                      {doc.name}
                    </p>
                    {doc.overview && (
                      <p className="text-[11px] text-[var(--gw-text-muted)] line-clamp-2 mt-0.5 leading-relaxed">
                        {doc.overview}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="p-3.5 border-t gw-divider text-[11px] text-[var(--gw-text-muted)] flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[var(--gw-accent)] shrink-0" />
            <span>ขับเคลื่อนด้วย Gemini AI และบันทึกประวัติบน Firestore</span>
          </div>
        </aside>

        {/* Main Chat Container */}
        <div className="flex-1 flex flex-col gw-panel gw-reveal rounded-2xl overflow-hidden min-w-0">
          {/* Chat Header */}
          <div
            className="min-h-[64px] py-2.5 border-b gw-divider px-3.5 sm:px-6 flex items-center justify-between gap-2 shrink-0"
            style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl gw-badge flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-[var(--gw-text)] truncate">
                    AI Study Assistant
                  </span>
                  <span className="gw-positive text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--gw-positive)] animate-pulse" />
                    Gemini AI
                  </span>
                  <span className="gw-badge text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0">
                    <FileText className="w-3 h-3" />
                    โหมดอ้างอิงเฉพาะเอกสาร
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[var(--gw-text-muted)] min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[var(--gw-accent)] shrink-0" />
                  <span className="hidden sm:inline shrink-0">กำลังอ้างอิง:</span>
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    aria-label="เลือกเอกสารอ้างอิง"
                    className="w-full max-w-[180px] sm:max-w-xs font-semibold text-[var(--gw-text)] bg-transparent hover:text-[var(--gw-accent)] cursor-pointer focus:outline-none truncate"
                  >
                    <option value="" className="bg-[var(--gw-bg)] text-[var(--gw-text)]">
                      -- กรุณาเลือกเอกสารอ้างอิง --
                    </option>
                    {documents.map((doc) => (
                      <option
                        key={doc.id}
                        value={doc.id}
                        className="bg-[var(--gw-bg)] text-[var(--gw-text)]"
                      >
                        {doc.name} ({doc.pageCount} หน้า)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearChat}
              className="gw-button px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
              title="ล้างข้อความ"
              aria-label="ล้างข้อความแชท"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ล้างแชท</span>
            </button>
          </div>

          {/* Message Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {isLoadingChat ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[var(--gw-text-muted)] py-12">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--gw-accent)]" />
                <span>กำลังโหลดประวัติการสนทนา...</span>
              </div>
            ) : (
              messages.map((msg) => {
                const isAi = msg.sender === 'ai';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 sm:gap-4 ${
                      isAi ? 'items-start' : 'items-start flex-row-reverse'
                    }`}
                  >
                    {/* Avatar */}
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs ${
                        isAi ? 'bg-[var(--gw-accent)]' : 'bg-slate-700'
                      }`}
                    >
                      {isAi ? <Bot className="w-5 h-5" /> : <User className="w-5 h-5" />}
                    </div>

                    {/* Bubble Container */}
                    <div
                      className={`max-w-[85%] sm:max-w-[78%] space-y-1.5 ${
                        isAi ? '' : 'text-right'
                      }`}
                    >
                      <div
                        className={`p-4 sm:p-5 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-line text-left ${
                          isAi
                            ? 'gw-glass text-[var(--gw-text)]'
                            : 'bg-[var(--gw-accent)] text-white shadow-sm'
                        }`}
                      >
                        {renderFormattedText(msg.text)}
                      </div>

                      {/* Timestamp & copy */}
                      <div
                        className={`flex items-center gap-2 text-[10px] text-[var(--gw-text-muted)] px-1 ${
                          isAi ? 'justify-start' : 'justify-end'
                        }`}
                      >
                        <span>{msg.timestamp}</span>
                        {isAi && (
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="hover:text-[var(--gw-accent)] flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-[var(--gw-positive)]" />
                                <span>คัดลอกแล้ว</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>คัดลอก</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Suggested action buttons */}
                      {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                        <div className="mt-3 pt-2 flex flex-wrap gap-1.5 text-left">
                          {msg.suggestedActions.map((action, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleSend(action)}
                              disabled={isTyping}
                              className="gw-badge px-3 py-1.5 rounded-xl hover:bg-[var(--gw-accent)] hover:text-white text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                              <span>{action}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Typing Indicator */}
            {isTyping && (
              <div className="flex gap-3 sm:gap-4 items-start">
                <div className="w-9 h-9 rounded-xl bg-[var(--gw-accent)] flex items-center justify-center shrink-0 text-white shadow-xs">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="gw-glass p-4 rounded-2xl flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[var(--gw-accent)] animate-bounce" />
                  <span className="w-2 h-2 rounded-full bg-[var(--gw-accent)] animate-bounce [animation-delay:0.2s]" />
                  <span className="w-2 h-2 rounded-full bg-[var(--gw-accent)] animate-bounce [animation-delay:0.4s]" />
                  <span className="text-xs text-[var(--gw-text-muted)] ml-1">
                    Gemini AI กำลังคิดคำตอบ...
                  </span>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-500">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick suggested questions chips above input */}
          {messages.length > 1 && quickChips.length > 0 && (
            <div className="px-4 sm:px-6 pb-2">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="text-[11px] font-semibold text-[var(--gw-text-muted)] shrink-0">
                  ถามด่วน:
                </span>
                {quickChips.map((q, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSend(q)}
                    disabled={isTyping}
                    className="gw-button px-3 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input Form */}
          <div
            className="p-4 sm:p-5 border-t gw-divider shrink-0"
            style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
          >
            {!isLoadingDocs && !currentDoc && (
              <div className="mb-3 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--gw-text)]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    {documents.length === 0
                      ? 'คุณยังไม่มีเอกสารในคลัง กรุณาอัปโหลดเอกสารก่อนเริ่มถาม-ตอบในโหมดอ้างอิงเฉพาะเอกสาร'
                      : 'กรุณาเลือกเอกสารอ้างอิงด้านซ้ายหรือจากเมนูด้านบนก่อนส่งคำถาม'}
                  </span>
                </div>
                {documents.length === 0 && (
                  <Link
                    href="/documents/upload"
                    className="gw-button-primary inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    อัปโหลดเอกสาร
                  </Link>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <div className="gw-search relative flex-1 rounded-2xl">
                <input
                  ref={inputRef}
                  type="text"
                  placeholder={
                    currentDoc
                      ? `ถามคำถามเฉพาะเนื้อหาใน "${currentDoc.name}"...`
                      : 'กรุณาเลือกหรืออัปโหลดเอกสารอ้างอิงก่อนส่งคำถาม...'
                  }
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={isTyping || !currentDoc}
                  className="w-full h-12 pl-4 pr-4 text-xs sm:text-sm bg-transparent focus:outline-none text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] disabled:opacity-60"
                />
              </div>

              <button
                type="submit"
                disabled={!inputText.trim() || isTyping || !currentDoc}
                className={`h-12 px-5 rounded-2xl font-semibold text-xs sm:text-sm transition flex items-center gap-1.5 ${
                  inputText.trim() && !isTyping && currentDoc
                    ? 'gw-button-primary shadow-sm cursor-pointer'
                    : 'gw-button opacity-45 cursor-not-allowed'
                }`}
              >
                <span>ส่ง</span>
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={clearChatOpen}
        onClose={() => setClearChatOpen(false)}
        onConfirm={confirmClearChat}
        mode="confirm"
        variant="danger"
        title="ยืนยันการล้างประวัติการสนทนา"
        message="คุณต้องการลบประวัติการสนทนาทั้งหมดของห้องนี้จาก Cloud Firestore ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้"
        confirmText="ล้างประวัติแชท"
      />
    </AppLayout>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs text-[var(--gw-text-muted)]">
          กำลังโหลดหน้า AI Chat...
        </div>
      }
    >
      <ChatContent />
    </Suspense>
  );
}
