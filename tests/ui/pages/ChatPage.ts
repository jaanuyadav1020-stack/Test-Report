import { expect, type Locator, type Page } from '@playwright/test';

/** Page Object for the chat panel. Tests never touch raw selectors. */
export class ChatPage {
  readonly input: Locator;
  readonly sendButton: Locator;
  readonly error: Locator;
  readonly sources: Locator;
  readonly assistantMessages: Locator;
  readonly userMessages: Locator;

  constructor(private readonly page: Page) {
    this.input = page.getByTestId('chat-input');
    this.sendButton = page.getByTestId('chat-send');
    this.error = page.getByTestId('error');
    this.sources = page.getByTestId('sources').locator('li');
    this.assistantMessages = page.getByTestId('msg-assistant');
    this.userMessages = page.getByTestId('msg-user');
  }

  async goto() {
    await this.page.goto('/');
    await expect(this.page.getByTestId('app-ready')).toBeVisible();
  }

  async ask(question: string) {
    const before = await this.assistantMessages.count();
    await this.input.fill(question);
    await this.sendButton.click();
    await expect(this.assistantMessages).toHaveCount(before + 1);
  }

  async lastAnswer(): Promise<string> {
    return (await this.assistantMessages.last().textContent()) ?? '';
  }
}
