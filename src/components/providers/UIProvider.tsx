'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { Info, X } from 'lucide-react';

type ModalType = 'alert' | 'confirm';

interface ModalState {
  isOpen: boolean;
  type: ModalType;
  title: string;
  message: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface ToastState {
  id: string;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface UIContextType {
  showAlert: (title: string, message: string) => Promise<void>;
  showConfirm: (title: string, message: string) => Promise<boolean>;
  showToast: (message: string, action?: { label: string; onClick: () => void }) => void;
}

const UIContext = createContext<UIContextType | undefined>(undefined);

export const UIProvider = ({ children }: { children: ReactNode }) => {
  const [modal, setModal] = useState<ModalState>({
    isOpen: false,
    type: 'alert',
    title: '',
    message: '',
  });

  const [toasts, setToasts] = useState<ToastState[]>([]);

  const showAlert = useCallback((title: string, message: string) => {
    return new Promise<void>((resolve) => {
      setModal({
        isOpen: true,
        type: 'alert',
        title,
        message,
        onConfirm: () => {
          setModal(prev => ({ ...prev, isOpen: false }));
          resolve();
        },
      });
    });
  }, []);

  const showConfirm = useCallback((title: string, message: string) => {
    return new Promise<boolean>((resolve) => {
      setModal({
        isOpen: true,
        type: 'confirm',
        title,
        message,
        onConfirm: () => {
          setModal(prev => ({ ...prev, isOpen: false }));
          resolve(true);
        },
        onCancel: () => {
          setModal(prev => ({ ...prev, isOpen: false }));
          resolve(false);
        },
      });
    });
  }, []);

  const showToast = useCallback((message: string, action?: { label: string; onClick: () => void }) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, action }]);
    
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 10000);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <UIContext.Provider value={{ showAlert, showConfirm, showToast }}>
      {children}

      {/* Modal */}
      {modal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-bright border border-outline-variant/30 rounded-3xl max-w-sm w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6">
              <h3 className="text-xl font-display font-bold text-on-surface mb-2 font-jakarta">{modal.title}</h3>
              <p className="text-on-surface-variant text-body-md mb-8">{modal.message}</p>
              
              <div className="flex justify-end gap-3">
                {modal.type === 'confirm' && (
                  <button
                    onClick={modal.onCancel}
                    className="px-5 py-2.5 rounded-full font-semibold text-on-surface hover:bg-surface transition-colors border border-outline-variant cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  onClick={modal.onConfirm}
                  className="px-5 py-2.5 rounded-full font-semibold text-white transition-transform active:scale-95 shadow-md cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}
                >
                  {modal.type === 'confirm' ? 'Confirm' : 'Okay'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-3 w-full max-w-sm px-4 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center justify-between gap-4 bg-surface-bright border border-outline-variant/30 shadow-xl rounded-2xl p-4 animate-in slide-in-from-bottom-5 fade-in duration-300"
          >
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <Info size={18} />
              </div>
              <p className="text-sm font-medium text-on-surface truncate">
                {toast.message}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {toast.action && (
                <button
                  onClick={() => {
                    toast.action!.onClick();
                    dismissToast(toast.id);
                  }}
                  className="flex-shrink-0 px-4 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary font-semibold text-sm rounded-full transition-colors cursor-pointer"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                onClick={() => dismissToast(toast.id)}
                className="flex-shrink-0 px-4 py-1.5 text-on-surface-variant font-semibold text-sm hover:text-on-surface hover:bg-surface rounded-full transition-colors cursor-pointer"
              >
                Reject
              </button>
            </div>
          </div>
        ))}
      </div>
    </UIContext.Provider>
  );
};

export const useUI = () => {
  const context = useContext(UIContext);
  if (!context) throw new Error('useUI must be used within a UIProvider');
  return context;
};
