import { test as base, expect } from '@playwright/test';
import { ChatPage } from './pages/ChatPage';
import { AgentPage } from './pages/AgentPage';

type Fixtures = { chatPage: ChatPage; agentPage: AgentPage; dialogs: string[] };

/** Custom fixtures: pages are opened and ready; `dialogs` records any alert()/confirm() (XSS canary). */
export const test = base.extend<Fixtures>({
  dialogs: async ({ page }, use) => {
    const seen: string[] = [];
    page.on('dialog', async (d) => { seen.push(d.message()); await d.dismiss(); });
    await use(seen);
  },
  chatPage: async ({ page, dialogs }, use) => {
    void dialogs;
    const p = new ChatPage(page);
    await p.goto();
    await use(p);
  },
  agentPage: async ({ page }, use) => {
    await page.goto('/');
    await use(new AgentPage(page));
  },
});
export { expect };
