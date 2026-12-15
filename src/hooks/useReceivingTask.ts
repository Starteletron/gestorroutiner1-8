import { create } from 'zustand';

interface ReceivingTaskState {
  isProcessing: boolean;
  progress: number;
  purchaseId: string | null;
  purchaseName: string | null;
  status: string | null;
  setProcessing: (isProcessing: boolean) => void;
  setProgress: (progress: number) => void;
  setTaskDetails: (purchaseId: string | null, purchaseName: string | null) => void;
  setStatus: (status: string | null) => void;
}

export const useReceivingTask = create<ReceivingTaskState>((set) => ({
  isProcessing: false,
  progress: 0,
  purchaseId: null,
  purchaseName: null,
  status: null,
  setProcessing: (isProcessing) => set({ isProcessing }),
  setProgress: (progress) => set({ progress }),
  setTaskDetails: (purchaseId, purchaseName) => set({ purchaseId, purchaseName }),
  setStatus: (status) => set({ status }),
}));
