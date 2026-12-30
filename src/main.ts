import { AppController } from './ui/AppController';

function bootstrap(): void {
  const app = new AppController();
  window.addEventListener('beforeunload', () => {
    app.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
