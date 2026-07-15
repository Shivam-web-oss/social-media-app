'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { usePathname, useRouter } from 'next/navigation';
import { useUI } from './UIProvider';
import { apiGet } from '@/lib/backend-client';

interface GlobalSocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const GlobalSocketContext = createContext<GlobalSocketContextType>({
  socket: null,
  isConnected: false,
});

export const GlobalSocketProvider = ({ children }: { children: ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useUI();

  useEffect(() => {
    let globalSocket: Socket | null = null;

    const connectSocket = async () => {
      try {
        const res = await fetch('/api/me?simple=true');
        const data = await res.json();
        
        if (!data.success || !data.token) return;

        const socketUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';
        
        globalSocket = io(socketUrl, {
          auth: { token: data.token },
          reconnection: true,
          reconnectionAttempts: 5,
          reconnectionDelay: 1000,
        });

        globalSocket.on('connect', () => setIsConnected(true));
        globalSocket.on('disconnect', () => setIsConnected(false));

        globalSocket.on('message:receive', async (msg: any) => {
          // If we are currently on this chat page, do not show notification
          const isCurrentChat = pathname === `/chat/${msg.conversationId}`;
          if (!isCurrentChat) {
            try {
              // Fetch matches to find the sender's name
              const matchesJson = await apiGet('/api/matches/all');
              if (matchesJson.success) {
                const match = matchesJson.data.find((m: any) => m.conversationId === msg.conversationId);
                const senderName = match?.companion?.name || 'someone';
                
                showToast(`New message from ${senderName}`, {
                  label: 'Open',
                  onClick: () => {
                    // Use window.location.href to guarantee hard navigation
                    window.location.href = `/chat/${msg.conversationId}`;
                  },
                });
              }
            } catch (error) {
              console.error('Error fetching matches for notification:', error);
            }
          }
        });

        setSocket(globalSocket);
      } catch (err) {
        console.error('Global socket connection error:', err);
      }
    };

    connectSocket();

    return () => {
      if (globalSocket) {
        globalSocket.disconnect();
      }
    };
  }, [pathname, router, showToast]);

  return (
    <GlobalSocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </GlobalSocketContext.Provider>
  );
};

export const useGlobalSocket = () => useContext(GlobalSocketContext);
