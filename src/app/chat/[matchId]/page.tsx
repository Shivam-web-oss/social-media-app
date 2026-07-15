'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import { io, Socket } from 'socket.io-client';
import { apiGet, apiPost, fetchToken } from '@/lib/backend-client';
import { useUI } from '@/components/providers/UIProvider';
import PremiumLoadingScreen from '@/components/PremiumLoadingScreen';

const FALLBACK_AVATAR_URL = 'https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S';

interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  content: string;
  isRead: boolean;
  createdAt: string;
}

interface Companion {
  id: number;
  name: string;
  anonymousUsername: string;
  realName: string;
  bio: string;
  avatar: string;
  hobbies: string[];
  values: string[];
  traits: string[];
  commStyles: string[];
  isOnline?: boolean;
}

interface MatchData {
  id: number;
  status: string;
  compatibilityScore: number;
  revealRequestFromId: number | null;
  conversationId: number;
  companion: Companion;
  shared: {
    hobbies: string[];
    values: string[];
    traits: string[];
    commStyles: string[];
  };
}

export default function ChatPage() {
  const router = useRouter();
  const params = useParams();
  const matchId = params.matchId ? parseInt(params.matchId as string, 10) : null;
  const { showConfirm, showAlert } = useUI();

  const [loading, setLoading] = useState(true);
  const [showInsights, setShowInsights] = useState(false);
  const [matchData, setMatchData] = useState<MatchData | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [userId, setUserId] = useState<number | null>(null);
  const [isCompanionOnline, setIsCompanionOnline] = useState(false);

  const [sending, setSending] = useState(false);
  const [showRevealBanner, setShowRevealBanner] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const socketRef = useRef<Socket | null>(null);

  // 1. Load active match and current user details
  useEffect(() => {
    async function loadData() {
      try {
        if (!matchId) return;

        const meRes = await fetch('/api/me?simple=true');
        const meJson = await meRes.json();

        if (!meJson.success || !meJson.data) {
          router.push('/login');
          return;
        }

        setUserId(meJson.data.id);

        const matchJson = await apiGet('/api/matches/current');

        if (matchJson.success && matchJson.data) {
          setMatchData(matchJson.data);

          const messagesJson = await apiGet(`/api/messages/conversation/${matchJson.data.conversationId}`);
          if (messagesJson.success) {
            setMessages(messagesJson.data);
          }
        } else {
          router.push('/dashboard');
        }
      } catch (err) {
        console.error('Error loading chat:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router, matchId]);

  useEffect(() => {
    if (matchData?.companion?.isOnline !== undefined) {
      setIsCompanionOnline(matchData.companion.isOnline);
    }
  }, [matchData?.companion?.isOnline]);

  // 2. Setup socket connection for real-time messages
  useEffect(() => {
    if (!matchData?.conversationId) return;

    let cancelled = false;
    (async () => {
      const t = await fetchToken();
      if (!t || cancelled) return;

      const socketUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';
      const socket = io(socketUrl, {
        auth: { token: t },
        transports: ['websocket'],
      });

      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('Connected to socket server');
      });

      socket.on('connect_error', (err) => {
        console.error('Socket connection error:', err);
      });

      // Show pending message immediately (before DB write completes)
      socket.on('message:pending', (data: any) => {
        if (data.conversationId !== matchData.conversationId) return;
        const now = Date.now();
        if (data.clientTimestamp) {
          console.log(
            `[PERF] message:pending | client→server:${data.serverReceivedAt - data.clientTimestamp}ms | server process:${data.serverEmittedAt - data.serverReceivedAt}ms | server→client:${now - data.serverEmittedAt}ms | total:${now - data.clientTimestamp}ms`
          );
        }
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.tempId)) return prev;
          return [...prev, {
            id: data.tempId,
            conversationId: data.conversationId,
            senderId: data.sender.id,
            content: data.content,
            isRead: false,
            createdAt: data.createdAt,
          }];
        });
      });

      // Remove pending message if persistence failed
      socket.on('message:failed', (data: { tempId: number }) => {
        setMessages((prev) => prev.filter((m) => m.id !== data.tempId));
      });

      // Replace pending or optimistic message with confirmed data from DB
      socket.on('message:receive', (data: any) => {
        if (data.conversationId !== matchData.conversationId) return;
        setMessages((prev) => {
          // Replace pending message (receiver side)
          if (data.tempId) {
            const idx = prev.findIndex((m) => m.id === data.tempId);
            if (idx !== -1) {
              const updated = [...prev];
              updated[idx] = { ...updated[idx], id: data.id };
              return updated;
            }
          }

          // Replace optimistic message (sender side)
          const isFromMe = data.sender.id === userId;
          if (isFromMe) {
            const optIndex = prev.findIndex((m) => m.id < 0 && m.content === data.content);
            if (optIndex !== -1) {
              const updated = [...prev];
              updated[optIndex] = {
                id: data.id,
                conversationId: data.conversationId,
                senderId: data.sender.id,
                content: data.content,
                isRead: data.isRead || false,
                createdAt: data.createdAt,
              };
              return updated;
            }
          }

          if (prev.some((m) => m.id === data.id)) return prev;
          return [...prev, {
            id: data.id,
            conversationId: data.conversationId,
            senderId: data.sender.id,
            content: data.content,
            isRead: data.isRead || false,
            createdAt: data.createdAt,
          }];
        });
      });

      socket.on('message:read', (data: { messageId: number, readBy: number }) => {
        setMessages((prev) => {
          return prev.map(m => m.id === data.messageId ? { ...m, isRead: true } : m);
        });
      });

      socket.on('presence:update', (data: { userId: number, online: boolean, lastSeen: string }) => {
        if (matchData?.companion?.id === data.userId) {
          setIsCompanionOnline(data.online);
        }
      });

      // Reveal request received from companion
      socket.on('reveal:request', async (data: { matchId: number }) => {
        if (data.matchId !== matchData?.id) return;
        const matchJson = await apiGet('/api/matches/current');
        if (matchJson.success && matchJson.data) {
          setMatchData((prev) => {
            if (!prev) return matchJson.data;
            return {
              ...prev,
              revealRequestFromId: matchJson.data.revealRequestFromId,
            };
          });
        }
      });

      // Companion accepted the reveal — real identity is now visible
      socket.on('reveal:accepted', async (data: { matchId: number }) => {
        if (data.matchId !== matchData?.id) return;
        const matchJson = await apiGet('/api/matches/current');
        if (matchJson.success && matchJson.data) {
          setMatchData(matchJson.data);
        }
      });

      // Companion declined the reveal request
      socket.on('reveal:declined', async (data: { matchId: number }) => {
        if (data.matchId !== matchData?.id) return;
        const matchJson = await apiGet('/api/matches/current');
        if (matchJson.success && matchJson.data) {
          setMatchData((prev) => {
            if (!prev) return matchJson.data;
            return {
              ...prev,
              revealRequestFromId: matchJson.data.revealRequestFromId,
            };
          });
        }
      });

      // Match ended by the other user
      socket.on('match:ended', () => {
        router.push('/dashboard');
      });
    })();

    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [matchData?.conversationId, matchData?.companion?.id, matchData?.id, userId, router]);

  // Scroll to bottom whenever messages change and mark as read
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
    
    // Mark unread messages from companion as read
    if (socketRef.current && socketRef.current.connected && matchData) {
      messages.forEach(msg => {
        if (!msg.isRead && msg.senderId !== userId && msg.id > 0) {
          socketRef.current?.emit('message:read', {
            messageId: msg.id,
            conversationId: matchData.conversationId
          });
        }
      });
    }
  }, [messages, matchData, userId]);

  // Send message handler
  const handleSendMessage = async () => {
    if (!newMessage.trim() || !matchData?.conversationId || sending) return;

    setSending(true);
    const contentToSend = newMessage;
    setNewMessage(''); // clear input immediately

    // Optimistically insert message for zero latency UI feedback
    const tempId = -Date.now();
    const optimisticMsg: Message = {
      id: tempId,
      conversationId: matchData.conversationId,
      senderId: userId!,
      content: contentToSend,
      isRead: false,
      createdAt: new Date().toISOString()
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    // Try to send via WebSockets first for zero latency
    if (socketRef.current && socketRef.current.connected) {
      try {
        socketRef.current.emit('message:send', {
          conversationId: matchData.conversationId,
          content: contentToSend,
          clientTimestamp: Date.now(),
        });
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      } catch (err) {
        console.error('WebSocket send message error, attempting fallback:', err);
      } finally {
        setSending(false);
      }
      return;
    }

    // Fallback to HTTP POST directly to backend
    try {
      const json = await apiPost('/api/messages/send', {
        conversationId: matchData.conversationId,
        content: contentToSend
      });
      if (json.success) {
        setMessages((prev) => {
          const optIndex = prev.findIndex((m) => m.id === tempId);
          if (optIndex !== -1) {
            const updated = [...prev];
            updated[optIndex] = {
              id: json.data.id,
              conversationId: json.data.conversationId,
              senderId: json.data.senderId,
              content: json.data.content,
              isRead: json.data.isRead || false,
              createdAt: json.data.createdAt,
            };
            return updated;
          }
          if (prev.some((m) => m.id === json.data.id)) {
            return prev;
          }
          return [
            ...prev,
            {
              id: json.data.id,
              conversationId: json.data.conversationId,
              senderId: json.data.senderId,
              content: json.data.content,
              isRead: json.data.isRead || false,
              createdAt: json.data.createdAt,
            },
          ];
        });
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
    } catch (err) {
      console.error('Send message error:', err);
      // Remove optimistic message if sending fails
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    } finally {
      setSending(false);
    }
  };

  // Autogrow textarea
  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewMessage(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  };

  // Handle Request Reveal API call
  const handleRequestReveal = async () => {
    if (!matchData) return;

    try {
      const json = await apiPost('/api/matches/reveal', { matchId: matchData.id });
      if (json.success) {
        if (json.data?.status === 'ACTIVE' && json.data?.revealRequestFromId === userId) {
          await showAlert('Dev Mode', 'Simulating companion accepting reveal!');
          const devJson = await apiPost('/api/matches/reveal', { matchId: matchData.id, simulateCompanion: true });
          if (devJson.success) {
            const reloadJson = await apiGet('/api/matches/current');
            if (reloadJson.success) {
              setMatchData(reloadJson.data);
            }
          }
        } else {
          const reloadJson = await apiGet('/api/matches/current');
          if (reloadJson.success) {
            setMatchData(reloadJson.data);
          }
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Decline Reveal API call (resets reveal request)
  const handleDeclineReveal = async () => {
    if (!matchData) return;

    try {
      const json = await apiPost('/api/matches/reveal', { matchId: matchData.id, action: 'decline' });
      if (json.success) {
        const reloadJson = await apiGet('/api/matches/current');
        if (reloadJson.success) {
          setMatchData(reloadJson.data);
        }
      }
    } catch (err) {
      console.error('Decline Reveal Error:', err);
    }
  };

  // Handle End Conversation API call
  const handleEndConversation = async () => {
    if (!matchData) return;
    try {
      const json = await apiPost('/api/matches/end', { matchId: matchData.id });
      if (json.success) {
        router.push('/dashboard');
      } else {
        await showAlert('Error', 'Error ending conversation: ' + json.error);
      }
    } catch (err) {
      console.error('End Conversation Error:', err);
    }
  };

  // Handle New Match Request (ends current and redirects to discovery queue)
  const handleNewMatchRequest = async () => {
    if (matchData) {
      try {
        await apiPost('/api/matches/end', { matchId: matchData.id });
      } catch (err) {
        console.error('Error ending current match for new request:', err);
      }
    }
    router.push('/discover');
  };

  if (loading) {
    return <PremiumLoadingScreen />;
  }

  if (!matchData) return null;

  const isRevealed = matchData.status === 'REVEALED';
  const hasRequestedReveal = matchData.revealRequestFromId === userId;
  const companionRequested = matchData.revealRequestFromId && matchData.revealRequestFromId !== userId;

  const companionAvatar = matchData.companion.avatar || FALLBACK_AVATAR_URL;

  return (
    <div className="flex h-screen w-full bg-surface-bright text-on-surface font-inter overflow-hidden antialiased">
      <Sidebar 
        displayName={matchData.companion.name}
        avatarUrl={companionAvatar}
        archetypeTitle="Explorer"
        archetypeFilterClass="grayscale-0"
      />

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-screen relative min-h-0 overflow-hidden">
        {/* TopAppBar / Chat Header */}
        <header className="bg-surface-bright/90 backdrop-blur-md top-0 sticky flex justify-between items-center w-full px-4 md:px-8 pl-16 md:pl-8 py-4 z-10 border-b border-surface-variant/50">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white shadow-sm bg-surface-variant flex items-center justify-center">
                {companionAvatar ? (
                  <img
                    alt={`Abstract user avatar representing ${matchData.companion.name}`}
                    className={`w-full h-full object-cover ${isRevealed ? '' : 'blur-md'}`}
                    src={companionAvatar}
                  />
                ) : (
                  <span className="material-symbols-outlined text-[24px]">person</span>
                )}
              </div>
              <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-tertiary-container border-2 border-white rounded-full"></div>
            </div>
            <div>
              <h2 className="font-jakarta text-xl font-bold text-on-surface">
                {matchData.companion.name}
              </h2>
              <p className="font-inter text-xs text-on-surface-variant flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full inline-block ${isCompanionOnline ? 'bg-tertiary-container' : 'bg-surface-variant border border-outline'}`}></span> {isCompanionOnline ? 'Online now' : 'Offline'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Request Reveal Button */}
            <button
              onClick={handleRequestReveal}
              disabled={isRevealed || hasRequestedReveal}
              className={`px-4 py-2 rounded-xl font-inter text-sm font-semibold transition-all flex items-center gap-2 border-[1.5px] cursor-pointer ${
                isRevealed
                  ? 'bg-tertiary-container/10 border-tertiary text-tertiary cursor-default hover:bg-transparent hover:text-tertiary'
                  : hasRequestedReveal
                  ? 'bg-surface-container-high border-outline text-on-surface-variant cursor-default hover:bg-surface-container-high hover:text-on-surface-variant'
                  : 'bg-white border-primary text-primary hover:bg-primary/5'
              }`}
            >
              <span className="material-symbols-outlined">
                {isRevealed ? 'check_circle' : 'visibility'}
              </span>
              {isRevealed
                ? 'Identity Revealed'
                : hasRequestedReveal
                ? 'Reveal Requested'
                : companionRequested
                ? 'Accept Reveal'
                : 'Request Reveal'}
            </button>

            <button
              onClick={async () => {
                const confirmed = await showConfirm(
                  'End Conversation?', 
                  'Are you sure you want to end this conversation? This will delete the match and reset your matching status.'
                );
                if (confirmed) {
                  handleEndConversation();
                }
              }}
              className="w-10 h-10 rounded-xl bg-surface-container-high text-on-surface-variant hover:bg-error-container hover:text-error transition-colors flex items-center justify-center cursor-pointer border-none"
              title="End Conversation"
            >
              <span className="material-symbols-outlined">close</span>
            </button>

            <div className="h-6 w-[1px] bg-outline-variant mx-2"></div>

            {/* Insights Toggle (Mobile) */}
            <button
              onClick={() => setShowInsights(!showInsights)}
              className="lg:hidden w-10 h-10 rounded-full hover:bg-surface-container-low flex items-center justify-center text-primary transition-colors border-none bg-transparent cursor-pointer"
              title="Toggle Insights"
            >
              <span className="material-symbols-outlined">insights</span>
            </button>

            <button className="w-10 h-10 rounded-full hover:bg-surface-container-low flex items-center justify-center text-on-surface-variant transition-colors border-none bg-transparent cursor-pointer">
              <span className="material-symbols-outlined">more_vert</span>
            </button>
          </div>
        </header>

        {/* Reveal Request / Status Banner */}
        {!isRevealed && (hasRequestedReveal || companionRequested) && (
          <div className="mx-6 mt-4 p-4 rounded-2xl glass-panel soft-shadow border border-primary/20 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in z-20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-primary-container/20 flex items-center justify-center text-primary flex-shrink-0">
                <span className="material-symbols-outlined animate-pulse">
                  {companionRequested ? 'handshake' : 'hourglass_empty'}
                </span>
              </div>
              <div>
                <h4 className="font-jakarta text-sm font-bold text-on-surface">
                  {companionRequested 
                    ? `${matchData.companion.name} wants to reveal identities!` 
                    : 'Reveal request pending'}
                </h4>
                <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                  {companionRequested 
                    ? 'Both of you must consent to unblur profiles and reveal your real names.' 
                    : `Waiting for ${matchData.companion.name} to accept your request. You can cancel at any time.`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end md:self-auto">
              {companionRequested ? (
                <>
                  <button
                    onClick={handleDeclineReveal}
                    className="px-4 py-2 rounded-xl font-inter text-xs font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer border border-outline bg-transparent"
                  >
                    Not Ready Yet
                  </button>
                  <button
                    onClick={handleRequestReveal}
                    className="px-4 py-2 rounded-xl font-inter text-xs font-semibold text-white brand-gradient hover:scale-105 active:scale-95 transition-transform cursor-pointer border-none shadow-sm animate-pulse"
                  >
                    Accept & Reveal
                  </button>
                </>
              ) : (
                <button
                  onClick={handleDeclineReveal}
                  className="px-4 py-2 rounded-xl font-inter text-xs font-semibold text-error hover:bg-error-container/20 transition-colors cursor-pointer border border-error/30 bg-transparent"
                >
                  Cancel Request
                </button>
              )}
            </div>
          </div>
        )}

        {isRevealed && showRevealBanner && (
          <div className="mx-6 mt-4 p-4 rounded-2xl bg-gradient-to-r from-tertiary-container/20 to-primary-container/20 glass-panel soft-shadow border border-tertiary/20 flex items-center justify-between gap-4 animate-fade-in z-20 relative pr-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-tertiary to-primary flex items-center justify-center text-white flex-shrink-0 text-lg">
                🎉
              </div>
              <div>
                <h4 className="font-jakarta text-sm font-bold text-on-surface">
                  Identities Revealed!
                </h4>
                <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                  You are now chatting with <span className="font-semibold text-primary">{matchData.companion.realName}</span>. Enjoy your deeper connection!
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowRevealBanner(false)}
              className="absolute top-2 right-2 p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 rounded-full transition-colors cursor-pointer border-none bg-transparent"
              aria-label="Close"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        )}

        {/* Chat Messages Area */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col min-h-0 bg-transparent" ref={messagesContainerRef}>
          {messages.length === 0 ? (
            /* Empty State: Bento-style Icebreaker Cards */
            <div className="flex flex-col items-center justify-center flex-1 max-w-2xl mx-auto w-full">
              <div className="w-24 h-24 mb-6 rounded-full bg-primary-container/20 flex items-center justify-center">
                <span className="material-symbols-outlined text-[48px] text-primary">forum</span>
              </div>
              <h3 className="font-jakarta text-[32px] leading-[40px] font-bold text-on-surface mb-2 text-center">
                Your conversation starts here
              </h3>
              <p className="font-inter text-lg text-on-surface-variant text-center mb-10 max-w-md">
                Break the ice with {matchData.companion.name}. We've selected a few prompts based on your high compatibility score.
              </p>

              {/* Bento grid of prompts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                <button
                  onClick={() => {
                    setNewMessage("What's something you're currently excited about?");
                    textareaRef.current?.focus();
                  }}
                  className="glass-panel p-5 rounded-[28px] soft-shadow hover:-translate-y-1 hover:shadow-lg transition-all text-left group cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-secondary-container flex items-center justify-center mb-3">
                    <span className="material-symbols-outlined text-on-secondary-container text-[18px]">celebration</span>
                  </div>
                  <p className="font-inter text-base font-normal text-on-surface group-hover:text-primary transition-colors">
                    "What's something you're currently excited about?"
                  </p>
                </button>

                <button
                  onClick={() => {
                    setNewMessage("If money didn't matter, what would you spend your time doing?");
                    textareaRef.current?.focus();
                  }}
                  className="glass-panel p-5 rounded-[28px] soft-shadow hover:-translate-y-1 hover:shadow-lg transition-all text-left group cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-tertiary-container/20 flex items-center justify-center mb-3">
                    <span className="material-symbols-outlined text-tertiary text-[18px]">payments</span>
                  </div>
                  <p className="font-inter text-base font-normal text-on-surface group-hover:text-primary transition-colors">
                    "If money didn't matter, what would you spend your time doing?"
                  </p>
                </button>

                <button
                  onClick={() => {
                    setNewMessage("What's a goal you're working toward right now?");
                    textareaRef.current?.focus();
                  }}
                  className="glass-panel p-5 rounded-[28px] soft-shadow hover:-translate-y-1 hover:shadow-lg transition-all text-left group md:col-span-2 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-primary-container/20 flex items-center justify-center mb-3">
                    <span className="material-symbols-outlined text-primary text-[18px]">rocket_launch</span>
                  </div>
                  <p className="font-inter text-base font-normal text-on-surface group-hover:text-primary transition-colors">
                    "What's a goal you're working toward right now?"
                  </p>
                </button>
              </div>
            </div>
          ) : (
            /* Render Messages List */
            <div className="max-w-4xl w-full mx-auto space-y-4 mt-auto">
              {messages.map((msg) => {
                const isSentByMe = msg.senderId === userId;
                return (
                  <div key={msg.id} className={`flex flex-col ${isSentByMe ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[70%] p-4 rounded-[20px] shadow-[0px_4px_16px_rgba(0,0,0,0.04)] text-sm leading-relaxed ${
                        isSentByMe
                          ? 'brand-gradient text-white rounded-br-none font-semibold'
                          : 'bg-white text-on-surface rounded-bl-none border border-outline-variant/30'
                      }`}
                    >
                      {msg.content}
                    </div>
                    {isSentByMe && msg.isRead && (
                      <span className="text-[10px] text-on-surface-variant/70 font-semibold mt-1 mr-1">Seen</span>
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Sticky Composer */}
        <div className="p-6 bg-surface-bright/90 backdrop-blur-md border-t border-surface-variant/50 sticky bottom-0 z-10">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="max-w-4xl mx-auto flex items-end gap-3 bg-surface-variant/50 p-2 rounded-[28px] border-[1.5px] border-transparent focus-within:border-primary focus-within:bg-white transition-all shadow-sm"
          >
            <button
              type="button"
              className="p-3 text-on-surface-variant hover:text-primary rounded-full hover:bg-surface-container-low transition-colors flex-shrink-0 cursor-pointer border-none bg-transparent"
            >
              <span className="material-symbols-outlined">add_circle</span>
            </button>
            <textarea
              ref={textareaRef}
              value={newMessage}
              onChange={handleTextareaInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              className="w-full bg-transparent border-none focus:ring-0 resize-none py-3 px-2 font-inter text-base font-normal text-on-surface placeholder:text-on-surface-variant/60 min-h-[48px] max-h-[120px] outline-none"
              placeholder="Say something meaningful..."
              rows={1}
            />
            <button
              type="button"
              className="p-3 text-on-surface-variant hover:text-primary rounded-full hover:bg-surface-container-low transition-colors flex-shrink-0 cursor-pointer border-none bg-transparent"
            >
              <span className="material-symbols-outlined">mood</span>
            </button>
            <button
              type="submit"
              disabled={!newMessage.trim() || sending}
              className="w-12 h-12 rounded-full brand-gradient text-white flex items-center justify-center shadow-md flex-shrink-0 hover:scale-105 active:scale-95 transition-transform cursor-pointer border-none disabled:opacity-50"
            >
              <span className="material-symbols-outlined">send</span>
            </button>
          </form>
        </div>
      </main>

      {/* Right Compatibility Panel (Responsive Drawer) */}
      {/* Mobile Overlay */}
      {showInsights && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setShowInsights(false)}
        />
      )}
      <aside className={`
        fixed lg:static right-0 inset-y-0 z-50
        w-80 h-screen border-l border-surface-variant/50 bg-surface-container-lowest/80 backdrop-blur-md flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar
        transform transition-transform duration-300 ease-in-out
        ${showInsights ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-jakarta text-xl font-bold text-on-surface flex items-center gap-2 m-0">
              <span className="material-symbols-outlined text-primary">insights</span>
              Compatibility Insights
            </h3>
            <button onClick={() => setShowInsights(false)} className="lg:hidden text-on-surface-variant">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          {/* Match Score Hero */}
          <div className="bg-gradient-to-br from-surface-container to-surface-container-low rounded-[28px] p-6 mb-8 text-center relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-primary-container rounded-full opacity-20 blur-xl"></div>
            <div className="w-24 h-24 mx-auto rounded-full border-4 border-white shadow-sm flex items-center justify-center bg-surface mb-3 relative z-10">
              <span className="text-3xl brand-gradient-text font-black font-jakarta">
                {matchData.compatibilityScore || 94}%
              </span>
            </div>
            <p className="font-inter text-xs font-semibold text-on-surface-variant uppercase tracking-widest relative z-10">
              Synergy Score
            </p>
          </div>

          {/* Progress Bars */}
          <div className="space-y-5 mb-8">
            {/* Interests */}
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="font-inter text-sm font-semibold text-on-surface">Interests</span>
                <span className="font-inter text-xs font-medium text-on-surface-variant">{matchData.compatibilityScore || 82}%</span>
              </div>
              <div className="h-2 w-full bg-surface-variant rounded-full overflow-hidden">
                <div className="h-full bg-secondary-container rounded-full" style={{ width: `${matchData.compatibilityScore || 82}%` }}></div>
              </div>
            </div>

            {/* Personality */}
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="font-inter text-sm font-semibold text-on-surface">Personality</span>
                <span className="font-inter text-xs font-medium text-on-surface-variant">75%</span>
              </div>
              <div className="h-2 w-full bg-surface-variant rounded-full overflow-hidden">
                <div className="h-full bg-primary-fixed-dim rounded-full" style={{ width: '75%' }}></div>
              </div>
            </div>

            {/* Values */}
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="font-inter text-sm font-semibold text-on-surface">Values</span>
                <span className="font-inter text-xs font-medium text-on-surface-variant">90%</span>
              </div>
              <div className="h-2 w-full bg-surface-variant rounded-full overflow-hidden">
                <div className="h-full bg-tertiary-container rounded-full" style={{ width: '90%' }}></div>
              </div>
            </div>

            {/* Lifestyle */}
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="font-inter text-sm font-semibold text-on-surface">Lifestyle</span>
                <span className="font-inter text-xs font-medium text-on-surface-variant">72%</span>
              </div>
              <div className="h-2 w-full bg-surface-variant rounded-full overflow-hidden">
                <div className="h-full bg-primary-container rounded-full" style={{ width: '72%' }}></div>
              </div>
            </div>

            {/* Communication */}
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="font-inter text-sm font-semibold text-on-surface">Communication</span>
                <span className="font-inter text-xs font-medium text-on-surface-variant">88%</span>
              </div>
              <div className="h-2 w-full bg-surface-variant rounded-full overflow-hidden">
                <div className="h-full bg-tertiary-fixed-dim rounded-full" style={{ width: '88%' }}></div>
              </div>
            </div>
          </div>

          <div className="h-[1px] w-full bg-surface-variant mb-8"></div>

          {/* Shared Interests */}
          <div className="mb-8">
            <h4 className="font-inter text-sm font-semibold text-on-surface mb-4">Shared Interests</h4>
            <div className="flex flex-wrap gap-2">
              {matchData.shared.hobbies.length > 0 ? (
                matchData.shared.hobbies.map((hobby) => (
                  <span key={hobby} className="px-3 py-1 bg-secondary-fixed text-on-secondary-fixed-variant rounded-full font-inter text-xs font-semibold">
                    {hobby}
                  </span>
                ))
              ) : (
                ['Photography', 'Indie Music', 'Bouldering', 'Sci-Fi Lit'].map((hobby) => (
                  <span key={hobby} className="px-3 py-1 bg-secondary-fixed text-on-secondary-fixed-variant rounded-full font-inter text-xs font-semibold">
                    {hobby}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Conversation Insight */}
          <div className="bg-surface-variant/50 rounded-2xl p-4 border border-outline-variant/30">
            <div className="flex gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5">lightbulb</span>
              <div>
                <h5 className="font-inter text-sm font-semibold text-on-surface mb-1">Conversation Prompt</h5>
                <p className="font-inter text-xs text-on-surface-variant leading-relaxed">
                  You both enjoy discussing ambitious goals. Ask about their next big project.
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
