import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './styles/app.css';
import { Shell } from './features/communicator/Shell';
import { pwaPromptSignal } from './state/appStore';

const updateSW = registerSW({
  onNeedRefresh() {
    pwaPromptSignal.value = {
      offlineReady: false,
      needRefresh: true,
      applyUpdate: () => {
        void updateSW(true);
      },
    };
  },
  onOfflineReady() {
    pwaPromptSignal.value = {
      offlineReady: true,
      needRefresh: false,
    };
  },
});

const root = document.getElementById('app');
if (root) {
  render(<Shell />, root);
}
