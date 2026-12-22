// An invited person on the invitation page: name, password and two-factor, up to the signed-in shell.
import { expect, type Page } from '@playwright/test';
import { Secret, TOTP } from 'otpauth';

export async function acceptInvite(page: Page, name: string, password: string) {
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Repeat password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Set up two-factor authentication' })).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('img', { name: 'QR code for the authenticator app' })).toBeVisible();
  const secret = (await page.getByTestId('totp-secret').textContent()) ?? '';
  await page
    .getByLabel('Code from your authenticator app')
    .fill(new TOTP({ secret: Secret.fromBase32(secret.trim()) }).generate());
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByTestId('signed-in-user')).toContainText(name);
}
