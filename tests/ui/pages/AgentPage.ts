import { expect, type Locator, type Page } from '@playwright/test';

export class AgentPage {
  readonly customer: Locator;
  readonly task: Locator;
  readonly run: Locator;
  readonly status: Locator;
  readonly answer: Locator;
  readonly steps: Locator;

  constructor(private readonly page: Page) {
    this.customer = page.getByTestId('agent-customer');
    this.task = page.getByTestId('agent-task');
    this.run = page.getByTestId('agent-run');
    this.status = page.getByTestId('agent-status');
    this.answer = page.getByTestId('agent-answer');
    this.steps = page.getByTestId('agent-steps').locator('li');
  }

  async execute(customer: string, task: string, expectedStatus: string) {
    await this.customer.selectOption(customer);
    await this.task.fill(task);
    await this.run.click();
    await expect(this.status).toHaveText(expectedStatus);
  }
}
