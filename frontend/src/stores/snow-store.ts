import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SnowState {
  /** Shu qurilmada qor o'chirilgan. Akkauntga yozilmaydi: yiliga bir necha kunlik bezak. */
  off: boolean;
  setOff: (off: boolean) => void;
}

export const useSnowStore = create<SnowState>()(
  persist((set) => ({ off: false, setOff: (off) => set({ off }) }), { name: 'cleanet-snow' }),
);
